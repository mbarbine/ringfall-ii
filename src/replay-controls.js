// Viewer preference only: no authority, tape, camera choice or share URL writes.
import {validPlaybackTrim} from "./highlight-desk.js";

export const REPLAY_FX_KEY="ringfall2.ringside.replay-fx";
export function readReplayFX(storage) {
  try { return storage.getItem(REPLAY_FX_KEY)!=="0"; } catch { return true; }
}
export function writeReplayFX(storage,enabled) {
  try { storage.setItem(REPLAY_FX_KEY,enabled?"1":"0"); } catch {}
}

export function replayPresentation({clip,enabled,reduced,angle,inspect,ar,speed}) {
  const manual=inspect!=null || !!angle && angle!=="Auto";
  const autoView=validPlaybackTrim(clip) && !manual && !ar;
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
  if (!validPlaybackTrim(clip) || !Number.isSafeInteger(recordedThrough) || clip.end > recordedThrough) return null;
  return {
    setup: clip.start < clip.tick ? clip.start : null,
    contact: clip.tick,
    aftermath: clip.tick < clip.end ? Math.min(clip.tick + AFTERMATH_LEAD, clip.end) : null,
    end: clip.end,
  };
}

export function replayChapterAt(chapters, tick) {
  // The exact terminal frame remains active; seeks outside the trim do not.
  if (!chapters || !Number.isSafeInteger(tick) || tick < (chapters.setup ?? chapters.contact) || tick > chapters.end) return null;
  if (chapters.aftermath != null && tick >= chapters.aftermath) return "aftermath";
  return tick >= chapters.contact ? "contact" : chapters.setup == null ? null : "setup";
}
