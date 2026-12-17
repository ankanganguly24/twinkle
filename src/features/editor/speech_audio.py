"""Bounded offline voice activity and tonal interference analysis."""
import numpy as np
from faster_whisper.vad import VadOptions, get_speech_timestamps


def speech_regions(audio, rate):
    if rate == 48000:
        audio = audio[::3]
    segments = get_speech_timestamps(audio, VadOptions(
        threshold=0.48, min_speech_duration_ms=90, min_silence_duration_ms=180, speech_pad_ms=40
    ))
    return [{"startMs": round(s["start"] / 16), "endMs": round(s["end"] / 16)} for s in segments]


def suppress_interference(audio, rate, speech):
    size, hop = 4096, 1024
    if len(audio) < size:
        return audio.copy()
    window = np.hanning(size).astype(np.float32)
    padded = np.pad(audio, (size, size))
    starts = np.arange(0, len(padded) - size + 1, hop)
    frames = np.lib.stride_tricks.sliding_window_view(padded, size)[::hop]
    times = (starts - size / 2) * 1000 / rate
    speaking = np.zeros(len(times), dtype=bool)
    for region in speech:
        speaking |= (times >= region["startMs"] - 65) & (times <= region["endMs"] + 85)

    bins = np.arange(size // 2 + 1) * rate / size
    peaks = np.zeros((len(frames), len(bins)), dtype=bool)
    batch = 128
    for i in range(0, len(frames), batch):
        power = np.abs(np.fft.rfft(frames[i:i + batch] * window, axis=1))
        local = (np.roll(power, 4, axis=1) + np.roll(power, -4, axis=1) +
                 np.roll(power, 7, axis=1) + np.roll(power, -7, axis=1)) / 4
        peaks[i:i + batch] = (
            (power > np.maximum(local * 5, 0.015))
            & (power > np.max(power, axis=1)[:, None] * .09)
            & (power >= np.roll(power, 1, axis=1))
            & (power >= np.roll(power, -1, axis=1))
            & (bins[None, :] >= 320) & (bins[None, :] <= 5500)
        )
    # Learn narrow tones only from runs outside speech, then track those same bins
    # through overlapped speech. Clamp attenuation there to preserve the voice.
    quiet_peaks = peaks & ~speaking[:, None]
    runs = quiet_peaks[:-2] & quiet_peaks[1:-1] & quiet_peaks[2:]
    candidates = np.flatnonzero(np.count_nonzero(runs, axis=0) >= 4)
    scores = np.count_nonzero(runs[:, candidates], axis=0)
    candidates = candidates[np.argsort(scores)[-12:]]
    floor = np.where(speaking, 1.0, .32)
    filters = []
    for index in candidates:
        present = np.any(peaks[:, index - 1:index + 2], axis=1)
        present = np.convolve(present.astype(np.float32), np.ones(7) / 7, mode="same")
        filters.append((index, np.where(speaking, 1 - .74 * present, 1 - .94 * present)))
    output = np.zeros_like(padded)
    weights = np.zeros_like(padded)
    for i in range(0, len(frames), batch):
        frame_slice = slice(i, i + batch)
        spectra = np.fft.rfft(frames[frame_slice] * window, axis=1)
        gain = np.broadcast_to(floor[frame_slice, None], spectra.shape).copy()
        for index, attenuation in filters:
            for neighbor, scale in ((-2, .35), (-1, .8), (0, 1), (1, .8), (2, .35)):
                gain[:, index + neighbor] = np.minimum(gain[:, index + neighbor], 1 - (1 - attenuation[frame_slice]) * scale)
        recovered = np.fft.irfft(spectra * gain, n=size, axis=1) * window
        for position, frame in zip(starts[frame_slice], recovered):
            output[position:position + size] += frame
            weights[position:position + size] += window * window
    return (output / np.maximum(weights, .0001))[size:size + len(audio)]
