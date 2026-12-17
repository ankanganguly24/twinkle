"""Offline speech worker using the installed faster-whisper runtime."""
import json
import os
import re
import sys
from importlib import import_module
from faster_whisper import WhisperModel
from faster_whisper.audio import decode_audio

model = WhisperModel(os.environ["WHISPER_MODEL_DIR"], device="cpu", compute_type="int8", local_files_only=True)
audio = decode_audio(sys.argv[1], sampling_rate=16000)
length = min(int(sys.argv[2]), round(len(audio) / 16))


def timed_words(segments, origin=0):
    result = []
    for segment in segments:
        for word in segment.words or []:
            start = max(round(word.start * 1000) + origin, result[-1]["endMs"] if result else 0)
            end = min(round(word.end * 1000) + origin, length)
            if end > start and word.word.strip():
                result.append(dict(text=word.word.strip(), startMs=start, endMs=end, confidence=word.probability))
    return result


segments, info = model.transcribe(audio, word_timestamps=True, beam_size=3)
words = timed_words(segments)
result = dict(language=info.language, confidence=info.language_probability, words=words)
if len(sys.argv) > 3 and sys.argv[3] == "editing":
    speech = import_module("speech_audio").speech_regions(audio, 16000)
    # Prompt an independent decoder pass for verbatim hesitations. Only accept
    # aligned filler tokens that overlap detected voice, never the prompt text.
    def verbatim_pass(samples, origin=0):
        decoded, _ = model.transcribe(samples, language=info.language, word_timestamps=True, beam_size=3,
                                      condition_on_previous_text=False,
                                      initial_prompt="Um, uh, ah, er, erm, hmm. Preserve every hesitation.")
        return timed_words(decoded, origin)

    candidates = verbatim_pass(audio)
    # Small voiced islands with no credible lexical word are frequently skipped
    # by whole-clip decoding. Recheck a bounded set using their actual samples.
    islands = [
        r for r in speech if 150 <= r["endMs"] - r["startMs"] <= 1400
        and not any(w["confidence"] >= .45 and w["startMs"] < r["endMs"] and w["endMs"] > r["startMs"] for w in words)
    ]
    for region in islands[:6]:
        start = max(0, region["startMs"] - 360)
        end = min(length, region["endMs"] + 360)
        candidates.extend(w for w in verbatim_pass(audio[start * 16:end * 16], start)
                          if w["confidence"] >= .5 and region["startMs"] <= (w["startMs"] + w["endMs"]) / 2 <= region["endMs"])
    fillers = []
    for word in sorted(candidates, key=lambda item: -item["confidence"]):
        token = word["text"].lower().strip(".,!?… \"'“”‘’")
        start, end = word["startMs"], word["endMs"]
        if (re.fullmatch(r"u+m+|u+h+|a+h+|e+r+m*|h+m+m+|e+h+", token)
                and word["confidence"] >= .36
                and any(max(start, r["startMs"]) + 50 <= min(end, r["endMs"]) for r in speech)):
            if not any(start < used["endMs"] and end > used["startMs"] for used in fillers):
                fillers.append(word)
    result.update(speechAnalysisVersion=1, speech=speech[:500], fillers=fillers[:200])
print(json.dumps(result))
