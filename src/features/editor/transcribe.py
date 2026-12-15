"""Offline worker. Install faster-whisper 1.2.1 in a dedicated environment."""
import json
import os
import sys
from faster_whisper import WhisperModel

model = WhisperModel(os.environ["WHISPER_MODEL_DIR"], device="cpu", compute_type="int8", local_files_only=True)
segments, info = model.transcribe(sys.argv[1], word_timestamps=True, beam_size=3)
words = []
for segment in segments:
    for word in segment.words or []:
        start = max(round(word.start * 1000), words[-1]["endMs"] if words else 0)
        end = min(round(word.end * 1000), int(sys.argv[2]))
        if end > start and word.word.strip():
            words.append(dict(text=word.word.strip(), startMs=start, endMs=end, confidence=word.probability))
print(json.dumps(dict(language=info.language, confidence=info.language_probability, words=words)))
