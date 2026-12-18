type CaptionRevision = {
  etag: string;
  edit: { clips: Array<{ assetId: string; startMs: number; endMs: number }> };
};

type SaveGeneratedCaptionsOptions<Track> = {
  assetId: string;
  durationMs: number;
  readRevision: () => Promise<CaptionRevision>;
  saveTrack: (etag: string, track: Track) => Promise<unknown>;
  track: Track;
};

function isRevisionConflict(reason: unknown) {
  return reason instanceof Error && "status" in reason && reason.status === 412;
}

export async function saveGeneratedCaptions<Track>({
  assetId,
  durationMs,
  readRevision,
  saveTrack,
  track,
}: SaveGeneratedCaptionsOptions<Track>) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const latest = await readRevision();
    const clips = latest.edit.clips;
    if (clips.length !== 1 || clips[0]?.assetId !== assetId ||
        clips[0]?.startMs !== 0 || clips[0]?.endMs !== durationMs) {
      throw new Error("The timeline changed while captions were generating. Restore this full clip and try again.");
    }
    try {
      await saveTrack(latest.etag, track);
      return;
    } catch (reason) {
      if (!isRevisionConflict(reason)) throw reason;
    }
  }
  throw new Error("The timeline kept changing while captions were saving. Refresh the editor and try again.");
}
