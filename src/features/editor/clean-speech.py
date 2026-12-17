"""Clean the source at its original timestamps so captions and edits stay aligned."""
import sys
import wave
import numpy as np
from importlib import import_module

audio_tools = import_module("speech_audio")

with wave.open(sys.argv[1], "rb") as source:
    if (source.getnchannels(), source.getframerate(), source.getsampwidth()) != (1, 48000, 2):
        raise ValueError("Expected a mono PCM16 track at 48 kHz")
    if source.getnframes() > 48_000 * 180:
        raise ValueError("Audio exceeds the cleanup limit")
    audio = np.frombuffer(source.readframes(source.getnframes()), dtype="<i2").astype(np.float32) / 32768
speech = audio_tools.speech_regions(audio, 48000)
if speech:
    audio = audio_tools.suppress_interference(audio, 48000, speech)
with wave.open(sys.argv[2], "wb") as output:
    output.setparams((1, 2, 48000, 0, "NONE", "not compressed"))
    output.writeframes((np.clip(audio, -1, 32767 / 32768) * 32768).astype("<i2").tobytes())
