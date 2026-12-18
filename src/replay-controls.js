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
