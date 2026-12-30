// A mounted follow-up resolves on a dated beat of the current mount. Its
// terminal receipt is issued on contact, not when the player begins loading
// the arm. The enclosing mount keeps its original action and press IDs.
import {mountedTiming} from "./free-mount.js";

const buttons={
  mat_left:"punch",mat_right:"punch",mat_body_hook:"kick",
  mat_smack:"smack",mat_elbow:"slam",mat_headbutt:"headbutt"
};
export function mountedFollowup(r){
  return r?.status==="started"&&Object.hasOwn(buttons,r.move)&&buttons[r.move]===r.act&&
    Number.isSafeInteger(r.tick)&&r.tick>=0&&Number.isSafeInteger(r.actionInstance)&&r.actionInstance>=0;
}
export function mountedRecovery(play,move){
  return play?.freestyle?mountedTiming(move==="mat_headbutt",move==="mat_elbow").recovery:9;
}
export function mountedReceipt(f,move,tick){
  if(f?.mode!=="mat"||f.action!=="mount")return;
  return f.inputReceipts?.findLast(r=>r.tick===tick&&r.move===move&&r.actionInstance===f.actionInstance&&
    r.pressId!==f.actionPressId&&mountedFollowup(r));
}
export function mountedFrame(f){
  const play=f?.matPlay;
  if(f?.mode!=="mat"||f.action!=="mount"||play?.id!=="mount"||play.freeStrike||play.freeHold||play.bridge)return;
  const hit=play.impacts?.at(-1);
  if(!hit||hit.t!==play.impact||!Number.isFinite(f.age)||hit.t>f.age)return;
  // The pounce has no queued strike. Neither an old receipt nor the next
  // queued arm may own the current presentation.
  if(!play.freestyle&&hit.queuedAt==null||play.freestyle&&!play.freeCount)return;
  const side=hit.side??(hit.t===66?-play.side:play.side);
  const move=hit.brow?"mat_headbutt":hit.elbow?"mat_elbow":hit.body?"mat_body_hook":
    hit.smack?"mat_smack":side<0?"mat_left":"mat_right";
  if(f.age-hit.t>mountedRecovery(play,move))return;
  return mountedReceipt(f,move,f.actionStartedAt+hit.t);
}
