import "server-only";
import { isFillerWord } from "./speech-timing";
import { analysisSchema } from "./first-cut";
import { hostedTranscriptionAvailable, transcribeHosted } from "./hosted-transcription";
import { isDesignedCaption } from "./caption-presets";
import { timedCaptionAss } from "./caption-ass";
import { sumAudioInputs } from "./audio-mix-filter";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { copyFile, mkdtemp, writeFile, rm, stat } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import ffmpeg from "@ffmpeg-installer/ffmpeg";
import { path as ffprobePath } from "@ffprobe-installer/ffprobe";
import {
  provider,
  MAX_BYTES,
  projectRef,
  type MediaRecord,
} from "../media/media-store";
import { projectStore } from "../projects/project-store";
import {
  duration,
  fail,
  word,
  dictionary,
  type Edit,
  type Track,
} from "./schema";
import { subtitles } from "./subtitles";
import type { Options, Processing } from "./jobs";
const execute = promisify(execFile);
type Work = {
  uid: string;
  p: string;
  assetId: string;
  edit: Edit;
  opts: Options | null;
  processInput: Processing | null;
};
const transcript = z.object({
  language: z.string(),
  confidence: z.number().optional(),
  words: z.array(word).max(2000),
});
async function proposals(work: Work, input: Processing) {
  const doc = await projectRef(work.uid, work.p)
    .collection("transcripts")
    .doc(work.assetId)
    .get();
  if (!doc.exists || doc.get("expiresAt") <= Date.now())
    fail("Transcript required.");
  const { language, words } = transcript.parse(doc.data());
  if (input.operation === "suggest_cuts") {
    const cuts = [];
    for (const [i, w] of words.entries()) {
      const prev = words[i - 1],
        plain = w.text.toLowerCase().replace(/[^a-z]/g, "");
      if (prev && w.startMs - prev.endMs >= 500)
        cuts.push({ kind: "pause", startMs: prev.endMs, endMs: w.startMs });
      if (isFillerWord(w.text))
        cuts.push({ kind: "filler", startMs: w.startMs, endMs: w.endMs });
      if (prev && prev.text.toLowerCase() === w.text.toLowerCase())
        cuts.push({
          kind: "stumble",
          startMs: prev.startMs,
          endMs: prev.endMs,
        });
      if (
        i >= 3 &&
        words
          .slice(i - 3, i)
          .map((x) => x.text)
          .join(" ") ===
          words
            .slice(i, i + 3)
            .map((x) => x.text)
            .join(" ")
      )
        cuts.push({
          kind: "repeated_take",
          startMs: words[i - 3].startMs,
          endMs: w.startMs,
        });
      if (i && /^(why|how|stop|never|watch)$/i.test(plain))
        cuts.push({
          kind: "hook",
          startMs: w.startMs,
          endMs: words[Math.min(i + 5, words.length - 1)].endMs,
        });
    }
    return { cuts: cuts.map((c, i) => ({ ...c, id: "cut-" + i })) };
  }
  const cues: Track["cues"] = [];
  for (let i = 0; i < words.length; i += 5) {
    const group = words.slice(i, i + 5);
    const text = group.map((w) => w.text).join(" ");
    cues.push({
      id: "cue-" + i,
      startMs: group[0].startMs,
      endMs: group[group.length - 1].endMs,
      text:
        text +
        (input.options.emoji && /strong|workout/i.test(text) ? " 💪" : ""),
      words: group,
      emphasis: !!input.options.emphasis && text.includes("!"),
    });
  }
  return { track: { language, cues, style: input.options.style ?? {} } };
}
async function download(record: MediaRecord, path: string) {
  if (!record.key) fail();
  const { ufsUrl } = await provider().generateSignedURL(record.key, {
    expiresIn: 60,
  });
  const response = await fetch(ufsUrl, {
    redirect: "error",
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok || !response.body) fail();
  const stream = response.body;
  async function* data() {
    let bytes = 0;
    const reader = stream.getReader();
    try {
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        bytes += part.value.length;
        if (bytes > record.size) fail();
        yield part.value;
      }
      if (bytes !== record.size) fail();
    } finally {
      await reader.cancel();
    }
  }
  await pipeline(data(), createWriteStream(path, { mode: 0o600 }));
}
const sec = (n: number) => n / 1000;
export async function produce(
  work: Work,
  assets: Map<string, MediaRecord>,
  output?: string,
) {
  const { opts: o, processInput: input } = work;
  const d = { ...work.edit, elements: work.edit.elements.filter(effect => effect.enabled !== false) };
  if (input && ["generate_captions", "suggest_cuts"].includes(input.operation))
    return { result: await proposals(work, input) };
  const selectedTrack = d.tracks.find((x) => x.id === o?.trackId) ?? d.tracks.find(track => track.id.startsWith("auto-")) ?? d.tracks[0];
  const t = selectedTrack && {
    ...selectedTrack,
    cues: selectedTrack.cues.map((cue) => ({
      ...cue,
      style: { ...selectedTrack.style, ...cue.style },
    })),
  };
  if (o && output && (o.format === "srt" || o.format === "vtt")) {
    await writeFile(output, subtitles(t, o.format === "vtt"), { mode: 0o600 });
    return {
      format: o.format,
      extension: o.format,
      mime: o.format === "srt" ? "application/x-subrip" : "text/vtt",
      result: {},
    };
  }
  const dir = await mkdtemp(join(tmpdir(), "twinkle-render-"));
  try {
    const ids = [...assets.keys()],
      args = ["-v", "error", "-nostdin", "-filter_complex_threads", "1"];
    const audio = new Set<number>();
    let bytes = 0;
    for (const [i, r] of Array.from(assets.values()).entries()) {
      bytes += r.size;
      if (bytes > 1024 ** 3) fail();
      const path = join(dir, "input" + i);
      await download(r, path);
      const safe = [
        "-protocol_whitelist",
        "file",
        "-format_whitelist",
        "mov,matroska,webm,mp3,wav,image2,png_pipe,jpeg_pipe,gif",
      ];
      const info = await execute(
        process.env.FFPROBE_PATH || ffprobePath,
        [
          "-v",
          "error",
          ...safe,
          "-show_entries",
          "stream=codec_type",
          "-of",
          "csv=p=0",
          path,
        ],
        { timeout: 15000 },
      );
      if (info.stdout.includes("audio")) audio.add(i);
      args.push(...safe, "-i", path);
    }
    const enhanced = new Map<number, number>();
    if (process.env.WHISPER_MODEL_DIR && ((o?.format === "mp4" && d.mix.noiseReduction) || input?.operation === "clean_audio")) {
      const sources = input?.operation === "clean_audio" ? new Set([work.assetId]) : new Set(d.clips.map(clip => clip.assetId));
      for (const asset of sources) {
        const index = ids.indexOf(asset);
        if (!audio.has(index)) continue;
        const raw = join(dir, `voice-${index}.wav`);
        const cleaned = join(dir, `clean-${index}.wav`);
        await execute(process.env.FFMPEG_PATH || ffmpeg.path, [
          "-v", "error", "-nostdin", "-i", join(dir, "input" + index),
          "-vn", "-ar", "48000", "-ac", "1", "-t", "180", "-c:a", "pcm_s16le", raw,
        ], { timeout: 60_000 });
        await execute(process.env.WHISPER_PYTHON || "python3", [
          join(process.cwd(), "src/features/editor/clean-speech.py"), raw, cleaned,
        ], {
          timeout: 90_000,
          env: { PATH: process.env.PATH, NODE_ENV: process.env.NODE_ENV, PYTHONDONTWRITEBYTECODE: "1" },
        });
        enhanced.set(index, ids.length + enhanced.size);
        args.push("-i", cleaned);
      }
    }
    const run = async (extra: string[]) => {
      if (!output) return fail();
      try {
        await execute(
          process.env.FFMPEG_PATH || ffmpeg.path,
          [...args, ...extra, "-fs", String(MAX_BYTES + 1), output],
          { cwd: dir, timeout: 240000, maxBuffer: 1000000 },
        );
      } catch (error) {
        const details = z.object({ stderr: z.string().optional(), killed: z.boolean().optional() }).safeParse(error);
        const reason = details.success ? details.data : {};
        const category = reason.killed ? "timeout" : /Option not found|No such filter|Unrecognized option/i.test(reason.stderr ?? "") ? "unsupported-filter-option" : /No space left/i.test(reason.stderr ?? "") ? "storage-full" : "render-process-failed";
        console.warn("FFmpeg render failed", category);
        throw error;
      }
      const size = (await stat(output)).size;
      if (!size || size > MAX_BYTES) fail();
    };
    if (input?.operation === "transcribe") {
      if (!audio.has(0)) fail();
      const wav = join(dir, "speech.wav");
      const pcm = input.options.speechAnalysis ? join(dir, "speech-48k.wav") : wav;
      await execute(
        process.env.FFMPEG_PATH || ffmpeg.path,
        [...args, "-vn", "-ar", pcm === wav ? "16000" : "48000", "-ac", "1", "-t", "180", pcm],
        { timeout: 60000 },
      );
      if (pcm !== wav) await execute(process.env.FFMPEG_PATH || ffmpeg.path, [
        "-v", "error", "-nostdin", "-i", pcm, "-ar", "16000", wav,
      ], { timeout: 30_000 });
      const hosted = hostedTranscriptionAvailable();
      const result = hosted ? transcript.merge(analysisSchema).parse(await transcribeHosted(work.uid, wav, duration(d), input.options.allowCloudTranscription === true)) : transcript.merge(analysisSchema).parse(JSON.parse((await execute(
        process.env.WHISPER_PYTHON || "python3",
        [
          join(process.cwd(), "src/features/editor/transcribe.py"),
          wav,
          String(duration(d)),
          ...(input.options.speechAnalysis ? ["editing"] : []),
        ],
        {
          timeout: 240000,
          env: {
            PATH: process.env.PATH,
            NODE_ENV: process.env.NODE_ENV,
            WHISPER_MODEL_DIR: process.env.WHISPER_MODEL_DIR,
            HF_HUB_OFFLINE: "1",
            PYTHONDONTWRITEBYTECODE: "1",
          },
        },
      )).stdout));
      const levels = await execute(process.env.FFMPEG_PATH || ffmpeg.path,
        ["-nostdin", "-hide_banner", "-i", wav, "-af", "silencedetect=noise=-36dB:d=0.45", "-f", "null", "-"],
        { timeout: 30000, maxBuffer: 256000 },
      );
      const silences = [];
      let startMs: number | undefined;
      for (const match of levels.stderr.matchAll(/silence_(start|end): ([\d.]+)/g)) {
        const ms = Math.round(Number(match[2]) * 1000);
        if (match[1] === "start") startMs = ms;
        else if (startMs !== undefined && ms > startMs) {
          silences.push({ startMs, endMs: ms });
          startMs = undefined;
        }
      }
      const vocab = await projectStore()
        .collection("accounts")
        .doc(work.uid)
        .collection("editorSettings")
        .doc("dictionary")
        .get();
      if (vocab.exists) {
        const entries = dictionary.parse(vocab.data()).entries;
        for (const w of result.words)
          w.text =
            entries.find((e) => e.term.toLowerCase() === w.text.toLowerCase())
              ?.spelling ?? w.text;
      }
      if (hosted && input.options.speechAnalysis) {
        // Only propose pauses supported by detected silence, using transcript timing as a guard.
        let cursor = 0;
        const speech = [];
        for (const gap of silences) {
          if (gap.startMs > cursor) speech.push({ startMs: cursor, endMs: gap.startMs });
          cursor = gap.endMs;
        }
        if (cursor < duration(d)) speech.push({ startMs: cursor, endMs: duration(d) });
        return { result: { ...result, speechAnalysisVersion: 1, speech: speech.slice(0, 500), silences: silences.slice(0, 500) } };
      }
      return { result: { ...result, silences: silences.slice(0, 500) } };
    }
    if (input?.operation === "clean_audio") {
      await run([
        "-vn",
        "-map",
        `${enhanced.get(0) ?? 0}:a`,
        "-af",
        "afftdn=nr=" +
          (1 + 30 * (input.options.noiseReduction ?? 0.5)) +
          (input.options.normalize === false ? "" : ",loudnorm"),
        "-ar",
        "48000",
        "-f",
        "wav",
      ]);
      return { format: "wav", extension: "wav", mime: "audio/wav", result: {} };
    }
    if (!o) return fail();
    const size = parseInt(o.resolution),
      [a, b] = d.framing.ratio.split(":").map(Number),
      w = Math.round((size * a) / Math.min(a, b) / 2) * 2,
      h = Math.round((size * b) / Math.min(a, b) / 2) * 2;
    const total = sec(duration(d)),
      graph: string[] = [],
      parts: string[] = [];
    const scale =
      d.framing.mode === "fit"
        ? "scale=" +
          w +
          ":" +
          h +
          ":force_original_aspect_ratio=decrease,pad=" +
          w +
          ":" +
          h +
          ":(ow-iw)/2:(oh-ih)/2"
        : "scale=" +
          w +
          ":" +
          h +
          ":force_original_aspect_ratio=increase,crop=" +
          w +
          ":" +
          h;
    const crop = (c: Edit["framing"]["crop"]) =>
      c
        ? "crop=iw*" +
          c.width +
          ":ih*" +
          c.height +
          ":iw*" +
          c.x +
          ":ih*" +
          c.y +
          ","
        : "";
    for (const [i, c] of d.clips.entries()) {
      const n = ids.indexOf(c.assetId),
        range = "start=" + sec(c.startMs) + ":end=" + sec(c.endMs),
        len = sec(c.endMs - c.startMs);
      graph.push(
        "[" +
          n +
          ":v]trim=" +
          range +
          ",setpts=PTS-STARTPTS," +
          crop(c.crop ?? d.framing.crop) +
          scale +
          ",setsar=1,fps=" +
          o.fps +
          ",format=yuv420p[v" +
          i +
          "]",
      );
      graph.push(
        (audio.has(n)
          ? "[" +
            (enhanced.get(n) ?? n) +
            ":a]atrim=" +
            range +
            ",asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,apad"
          : "anullsrc=r=48000:cl=stereo") +
          ",atrim=duration=" +
          len +
          "[a" +
          i +
          "]",
      );
      parts.push("[v" + i + "][a" + i + "]");
    }
    graph.push(
      parts.join("") + "concat=n=" + parts.length + ":v=1:a=1[base][sound]",
    );
    let video = "base",
      count = 0;
    const effect = (filter: string) => {
      const next = "layer" + count++;
      graph.push("[" + video + "]" + filter + "[" + next + "]");
      video = next;
    };
    const mix = d.mix,
      tracks = ["[voice]"];
    graph.push(
      "[sound]volume=" +
        (mix.voice ?? 1) +
        (mix.noiseReduction
          ? ",afftdn=nr=" + (1 + 30 * mix.noiseReduction)
          : "") +
        (mix.normalize ? ",loudnorm,aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo" : "") +
        "[voice]",
    );
    for (const [i, e] of d.elements.entries()) {
      const n = ids.indexOf(e.assetId ?? ""),
        enable =
          ":enable='between(t," + sec(e.startMs) + "," + sec(e.endMs) + ")'";
      if (e.kind === "music" || e.kind === "effects" || e.kind === "voice") {
        if (e.kind === "music" && (o.musicFree || mix.removeMusic)) continue;
        graph.push(
          "[" +
            n +
            ":a]atrim=duration=" +
            sec(e.endMs - e.startMs) +
            ",asetpts=PTS-STARTPTS,aresample=48000,volume=" +
            (mix[e.kind] ?? 1) +
            ",adelay=" +
            e.startMs +
            "|" +
            e.startMs +
            ",apad,atrim=duration=" + total +
            "[track" +
            i +
            "]",
        );
        tracks.push("[track" + i + "]");
        continue;
      }
      if (o.clean) continue;
      if (e.assetId) {
        graph.push(
          "[" +
            n +
            ":v]setpts=PTS-STARTPTS+" +
            sec(e.startMs) +
            "/TB,scale=" +
            Math.max(2, Math.round(w * (e.width ?? 1))) +
            ":-2[visual" +
            i +
            "]",
        );
        const next = "layer" + count++;
        graph.push(
          "[" +
            video +
            "][visual" +
            i +
            "]overlay=x=W*" +
            (e.x ?? 0) +
            ":y=H*" +
            (e.y ?? 0) +
            enable +
            "[" +
            next +
            "]",
        );
        video = next;
      }
      if (e.kind === "transition")
        effect(
          "fade=t=in:st=" + sec(e.startMs) + ":d=" + sec(e.endMs - e.startMs),
        );
      if (e.kind === "zoom") {
        const zoom = Math.max(1, Math.min(1.3, (e.style?.size ?? 120) / 100));
        const envelope = `max(0,min(1,min((t-${sec(e.startMs)})/0.25,(${sec(e.endMs)}-t)/0.25)))`;
        effect(`scale=w='trunc(${w}*(1+${zoom - 1}*${envelope})/2)*2':h=-2:eval=frame,crop=${w}:${h},setsar=1`);
      }

    }
    const fade =
      (mix.fadeInMs ? ",afade=t=in:d=" + sec(mix.fadeInMs) : "") +
      (mix.fadeOutMs
        ? ",afade=t=out:st=" +
          (total - sec(mix.fadeOutMs)) +
          ":d=" +
          sec(mix.fadeOutMs)
        : "");
    if (mix.ducking && tracks.length > 1) {
      graph.push("[voice]asplit[main][key]");
      graph.push(sumAudioInputs(tracks.slice(1), "bed"));
      graph.push("[bed][key]sidechaincompress[duck]");
      tracks.splice(0, tracks.length, "[main]", "[duck]");
    }
    graph.push(sumAudioInputs(tracks, "mixed"));
    graph.push("[mixed]volume=" + (mix.mute ? 0 : 1) + fade + "[outa]");
    if (o.format === "overlay") {
      effect("format=rgba,colorchannelmixer=aa=0");
    }
    if (o.format === "thumbnail" && d.thumbnail?.assetId) {
      graph.push("[" + video + "]nullsink");
      graph.push(
        "[" + ids.indexOf(d.thumbnail.assetId) + ":v]" + scale + "[thumb]",
      );
      video = "thumb";
    }
    if (o.format === "thumbnail" && d.thumbnail?.crop)
      effect(crop(d.thumbnail.crop) + scale);
    const labels: Track["cues"] = [];
    if (!o.clean && t && (o.burnCaptions || o.format === "overlay")) {
      const timed: Track["cues"] = [];
      for (const cue of t.cues) {
        if (cue.visible === false) continue;
        const styled = { ...cue, style: { ...t.style, ...cue.style } };
        if (isDesignedCaption(styled.style.preset) || (styled.words?.length && styled.style.mode && styled.style.mode !== "line")) timed.push(styled);
        else labels.push(styled);
      }
      if (timed.length) {
        await writeFile(join(dir, "timed.ass"), timedCaptionAss(timed, w, h), { mode: 0o600 });
        effect("ass=timed.ass:alpha=" + (o.format === "overlay" ? 1 : 0));
      }
    }
    if (!o.clean && o.format !== "overlay")
      for (const e of d.elements)
        if (e.text && e.enabled !== false) labels.push({ ...e, text: e.text });
    if (o.format === "thumbnail" && d.thumbnail?.title)
      labels.push({
        id: "title",
        text: d.thumbnail.title,
        startMs: 0,
        endMs: duration(d),
      });
    for (const [i, c] of labels.entries()) {
      const file = "label" + i + ".txt";
      const font = (c.style?.font ?? "Inter").toLowerCase();
      const fontName = font + (c.style?.bold ? 700 : 500) + ".ttf";
      await copyFile(
        process.env.EDITOR_FONT_DIR
          ? join(process.env.EDITOR_FONT_DIR, fontName)
          : join(process.cwd(), "src/app/fonts", font + ".woff2"),
        join(dir, fontName),
      );
      const limit = c.style?.lineLength ?? 32;
      const lines: string[] = [];
      for (const line of c.text.split("\n")) {
        let current = "";
        for (const part of line.split(/\s+/)) {
          if (current && current.length + part.length + 1 > limit) {
            lines.push(current);
            current = "";
          }
          current += (current ? " " : "") + part;
        }
        lines.push(current);
      }
      await writeFile(join(dir, file), lines.join("\n"), { mode: 0o600 });
      const pos = c.style?.position,
        element = d.elements.find((e) => e.id === c.id),
        start = sec(c.startMs),
        end = sec(c.endMs);
      const x =
        element?.kind === "motion"
          ? "(w-text_w)*(t-" + start + ")/" + (end - start)
          : element?.x !== undefined
            ? "w*" + element.x
            : "(w-text_w)/2";
      const y =
        element?.y !== undefined
          ? "h*" + element.y
          : pos === "top"
            ? "h*0.1"
            : pos === "center"
              ? "(h-text_h)/2"
              : "h*0.8";
      effect(
        "drawtext=textfile=" +
          file +
          ":expansion=none:fontfile=" +
          fontName +
          ":fontsize=" +
          (c.style?.animation === "pop"
            ? "'" +
              (c.style?.size ?? Math.round(size / 16)) +
              "*(1+0.2*max(0,1-(t-" +
              start +
              ")*6))'"
            : (c.style?.size ?? Math.round(size / 16))) +
          ":fontcolor=" +
          ((c.emphasis ? c.style?.highlight : c.style?.color) ?? "white") +
          ":borderw=2:x=" +
          x +
          ":y=" +
          y +
          ":enable='between(t," +
          start +
          "," +
          end +
          ")'" +
          (c.style?.animation === "fade"
            ? ":alpha='min(1,(t-" + start + ")*5)'"
            : ""),
      );
    }
    const still = o.format === "thumbnail",
      overlay = o.format === "overlay";
    if (still || overlay) graph.push("[outa]anullsink");
    await writeFile(join(dir, "graph.txt"), graph.join(";"), { mode: 0o600 });
    await run([
      "-filter_complex_script",
      "graph.txt",
      "-map",
      "[" + video + "]",
      "-t",
      String(total),
      ...(still
        ? [
            "-ss",
            String(d.thumbnail?.assetId ? 0 : sec(d.thumbnail?.frameMs ?? 0)),
            "-frames:v",
            "1",
            "-c:v",
            "mjpeg",
            "-f",
            "image2",
          ]
        : overlay
          ? ["-c:v", "qtrle", "-pix_fmt", "argb", "-f", "mov"]
          : [
              "-map",
              "[outa]",
              "-c:v",
              "libx264",
              "-threads",
              "2",
              "-preset",
              "veryfast",
              "-crf",
              String({ draft: 28, standard: 22, quality: 18 }[o.preset]),
              "-c:a",
              "aac",
              "-pix_fmt",
              "yuv420p",
              "-movflags",
              "+faststart",
              "-f",
              "mp4",
            ]),
    ]);
    return {
      format: o.format,
      extension: still ? "jpg" : overlay ? "mov" : "mp4",
      mime: still ? "image/jpeg" : overlay ? "video/quicktime" : "video/mp4",
      result: { width: w, height: h, durationMs: duration(d) },
    };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
