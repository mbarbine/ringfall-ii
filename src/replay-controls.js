// Viewer preference only: no authority, tape, camera choice or share URL writes.
export const REPLAY_FX_KEY="ringfall2.ringside.replay-fx";
export function readReplayFX(storage) {
  try { return storage.getItem(REPLAY_FX_KEY)!=="0"; } catch { return true; }
}
export function writeReplayFX(storage,enabled) {
  try { storage.setItem(REPLAY_FX_KEY,enabled?"1":"0"); } catch {}
}

export function replayPresentation({clip,enabled,reduced,angle,inspect,ar,speed}) {
  const manual=inspect!=null || !!angle && angle!=="Auto";
  const autoView=!!clip && !manual && !ar;
  const cinematic=autoView && enabled && !reduced;
  // A still-wide marker keeps the renderer from directing ordinary live
  // shots while an explicit clip is waiting for its chosen contact edit.
  return {cinematic,retime:cinematic && speed===1,wide:autoView};
}

export function replayFXLabel(enabled) {
  return enabled ? "Replay FX · On" : "Replay FX · Off";
}

const AFTERMATH_LEAD = 13;

/** Tick targets exist only in the original, immutable recorded clip. */
export function replayChapters(clip, recordedThrough) {
  if (!clip || ![clip.start, clip.tick, clip.end, recordedThrough].every(Number.isSafeInteger) ||
      clip.start < 0 || clip.start > clip.tick || clip.tick > clip.end ||
      clip.start >= clip.end || clip.end > recordedThrough) return null;
  return {
    setup: clip.start < clip.tick ? clip.start : null,
    contact: clip.tick,
    aftermath: clip.tick < clip.end ? Math.min(clip.tick + AFTERMATH_LEAD, clip.end) : null,
  };
}

export function replayChapterAt(chapters, tick) {
  // A missing playhead or a seek before the first anchor has no active chapter.
  if (!chapters || !Number.isSafeInteger(tick) || tick < (chapters.setup ?? chapters.contact)) return null;
  if (chapters.aftermath != null && tick >= chapters.aftermath) return "aftermath";
  return tick >= chapters.contact ? "contact" : chapters.setup == null ? null : "setup";
}
