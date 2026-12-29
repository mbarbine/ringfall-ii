// src/cinema-evidence.js
// Retain the cue that reached the renderer, without re-running camera selection.
const fields=['current','tick','poseTick','seed','venue','rules','angle','owner','gate','called','applied',
  'authoredName','authoredSlot',
  'kind','focusY','eyeY','dolly','trackX','trackZ','stable','renderBefore','renderFrame'];
const empty={current:false,tick:null,poseTick:null,seed:null,venue:null,rules:null,angle:null,owner:null,gate:null,
  authoredName:null,authoredSlot:null,
  called:false,applied:false,kind:null,focusY:0,eyeY:0,dolly:0,trackX:0,trackZ:0,
  stable:false,renderBefore:null,renderFrame:null};

function copy(target,source) {
  for(let i=0;i<fields.length;i++)target[fields[i]]=source[fields[i]];
}

export function createCinemaEvidence() {
  return {pending:{...empty},visible:{...empty},presented:false,pendingOpen:false};
}

export function clearCinemaEvidence(evidence) {
  if(!evidence)return;
  copy(evidence.pending,empty);
  copy(evidence.visible,empty);
  evidence.presented=false;
  evidence.pendingOpen=false;
}

export function invalidateCinemaEvidence(evidence) {
  if(!evidence)return;
  evidence.visible.current=false;
  evidence.pendingOpen=false;
}

export function beginCinemaEvidence(evidence,frame,angle) {
  if(!evidence)return;
  invalidateCinemaEvidence(evidence);
  const pending=evidence.pending;
  copy(pending,empty);
  pending.tick=frame.tick;
  pending.poseTick=frame.poseTick;
  pending.seed=frame.seed;
  pending.venue=frame.venue;
  pending.rules=frame.rules;
  pending.angle=angle??'Auto';
  evidence.pendingOpen=true;
}

export function stageCinemaCue(evidence,cue,gate=null) {
  if(!evidence?.pendingOpen)return;
  const pending=evidence.pending;
  pending.gate=gate;
  pending.called=gate===null;
  pending.applied=!!cue;
  pending.kind=cue?.kind??null;
  pending.focusY=cue?.focusY??0;
  pending.eyeY=cue?.eyeY??0;
  pending.dolly=cue?.dolly??0;
  pending.trackX=cue?.trackX??0;
  pending.trackZ=cue?.trackZ??0;
  pending.stable=!!cue?.stable;
}

export function stageAuthoredShot(evidence,name,slot) {
  if(!evidence?.pendingOpen)return;
  evidence.pending.authoredName=name;
  evidence.pending.authoredSlot=slot;
}

// Call only after the final presentation pass returns. Earlier probe/shadow
// draws and a failed final pass cannot promote a pending camera observation.
export function commitCinemaEvidence(evidence,before,after,owner='arena') {
  if(!evidence?.pendingOpen)return false;
  // A final pass consumes its draw even if no render counter advanced.
  // A later unrelated pass must not publish that draw.
  evidence.pendingOpen=false;
  if(!Number.isSafeInteger(before) || before<0 || !Number.isSafeInteger(after) || after<=before)return false;
  if(owner!=='arena' && owner!=='portrait' && owner!=='tabletop')return false;
  evidence.pending.renderBefore=before;
  evidence.pending.renderFrame=after;
  copy(evidence.visible,evidence.pending);
  evidence.visible.owner=owner;
  if(owner!=='arena') {
    // Portrait and tabletop delegates own another view; an adjustment to
    // arena.camera is not a contribution to that presented camera.
    const visible=evidence.visible;
    visible.gate=owner==='portrait'?'portrait-camera':'tabletop';
    visible.applied=false;visible.kind=null;visible.stable=false;
    visible.focusY=visible.eyeY=visible.dolly=visible.trackX=visible.trackZ=0;
    visible.authoredName=visible.authoredSlot=null;
  }
  evidence.visible.current=true;
  evidence.presented=true;
  return true;
}
