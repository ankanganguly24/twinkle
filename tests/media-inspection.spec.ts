import { test, expect } from "@playwright/test";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { samples } from "../src/features/editor/stock";
import { inspectMediaFile } from "../src/features/media/media-inspection";

const execute = promisify(execFile);
test.skip(
  !process.env.FFPROBE_PATH || !process.env.FFMPEG_PATH,
  "Local ffmpeg and ffprobe required",
);

test("real media inspection validates container, streams and duration", async () => {
  const dir = await mkdtemp(join(tmpdir(), "twinkle-inspection-test-"));
  try {
    for (const sample of samples) {
      const path = join(dir, sample.type);
      await writeFile(path, Buffer.from(sample.url.split(",")[1], "base64"));
      const gif = sample.type === "gif";
      const result = await inspectMediaFile(
        path,
        gif ? "image/gif" : "audio/wav",
        gif ? "image" : "audio",
      );
      expect(result.durationMs).toBeGreaterThan(0);
      await execute(
        process.env.FFMPEG_PATH || "ffmpeg",
        ["-v", "error", "-xerror", "-i", path, "-f", "null", "-"],
        { timeout: 10000 },
      );
    }
    const video = join(dir, "sample.mp4");
    const audio = join(dir, "sample.wav");
    const longAudio = join(dir, "long.wav");
    const invalid = join(dir, "invalid.mp4");
    const ffmpeg = process.env.FFMPEG_PATH;
    if (!ffmpeg) throw new Error("FFMPEG_PATH is required.");
    await execute(
      ffmpeg,
      [
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        "color=c=blue:s=160x240:r=10",
        "-t",
        "1",
        "-c:v",
        "mpeg4",
        video,
      ],
      { timeout: 20000 },
    );
    await execute(
      ffmpeg,
      [
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=440:sample_rate=8000",
        "-t",
        "1",
        audio,
      ],
      { timeout: 20000 },
    );
    await execute(
      ffmpeg,
      [
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=440:sample_rate=8000",
        "-t",
        "181",
        longAudio,
      ],
      { timeout: 20000 },
    );
    await writeFile(invalid, "not a media file");
    const result = await inspectMediaFile(video, "video/mp4", "source");
    expect(result).toMatchObject({ durationMs: 1000, width: 160, height: 240 });
    expect(await inspectMediaFile(audio, "audio/wav", "audio")).toMatchObject({
      durationMs: 1000,
    });
    await expect(
      inspectMediaFile(video, "audio/wav", "audio"),
    ).rejects.toThrow();
    await expect(
      inspectMediaFile(audio, "video/mp4", "source"),
    ).rejects.toThrow();
    await expect(
      inspectMediaFile(longAudio, "audio/wav", "audio"),
    ).rejects.toThrow();
    await expect(
      inspectMediaFile(invalid, "video/mp4", "source"),
    ).rejects.toThrow();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
