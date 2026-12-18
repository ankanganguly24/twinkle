import "server-only";
import { readFile } from "node:fs/promises";
import { consumeIdeaProviderRequest } from "../ideas/idea-limits";
import { fail } from "./schema";
import { parseHostedTranscript } from "./hosted-transcription-result";

export function hostedTranscriptionAvailable() {
  return process.env.VERCEL === "1" && !!process.env.OPENROUTER_API_KEY && !process.env.WHISPER_MODEL_DIR;
}

export async function transcribeHosted(uid: string, path: string, durationMs: number, consent: boolean) {
  if (!consent || !hostedTranscriptionAvailable()) fail("Hosted audio transcription requires your permission.", 403);
  const data = await readFile(path);
  if (data.length > 6 * 1024 * 1024) fail("Audio exceeds the transcription limit.", 413);
  for (const model of ["openai/whisper-large-v3", "openai/whisper-1"]) {
    await consumeIdeaProviderRequest(uid, "transcription");
    try {
      const response = await fetch("https://openrouter.ai/api/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, input_audio: { data: data.toString("base64"), format: "wav" }, response_format: "verbose_json", timestamp_granularities: ["word"], provider: { data_collection: "deny" } }),
        signal: AbortSignal.timeout(65_000),
        cache: "no-store",
      });
      if (!response.ok) continue;
      const transcript = parseHostedTranscript(await response.json(), durationMs);
      if (transcript) return transcript;
    } catch {
      // Never log the audio, transcript or provider response.
    }
  }
  return fail("Speech recognition unavailable. Try again.", 503);
}
