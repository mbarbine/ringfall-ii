import {finishFrame} from "./finish-frame.js";
import { throws } from "./spotbook.js";
// Crouch depth, shoulder wind, time at apex, extension and landing side.
const cues={
  chad:[.18,-.42,.48,.24,1],holly_claw:[.26,.32,.57,.18,-1],chad_young:[.12,-.55,.39,.29,1],
  dale:[.25,.43,.51,.12,-1],dale_young:[.14,-.39,.42,.18,1],thomas:[.27,.18,.48,.16,1],
  atlas:[.32,-.15,.61,.22,1],sonny:[.13,.61,.44,.12,1],sonny_young:[.11,-.68,.4,.15,-1],
  wrecking_ball:[.31,.28,.57,.07,1],steve:[.17,-.36,.56,.14,-1],vex:[.09,.64,.37,.09,1],
  john:[.19,.19,.53,.27,-1],justin:[.21,-.46,.46,.13,1],mondo:[.24,.29,.65,.2,-1],
  nova:[.15,-.58,.55,.17,1],gil:[.22,.26,.4,.08,1],josh:[.13,-.16,.42,.18,-1],
  chelsea:[.15,.59,.47,.19,1],brick:[.2,.38,.49,.08,-1],britt:[.28,-.33,.55,.18,1],
  beer_bandit_bill:[.17,.45,.58,.16,1],beer_bandit_ted:[.21,-.35,.59,.11,-1]
};
// Lift and drop exponents for the planted drivers and the faster aerial
// finish. Use the same apex and final contact frame for both wrestlers.
const acceleration={
  signature_dale:[1.19,1.34],signature_dale_young:[1.19,1.34],
  signature_atlas:[1.24,1.20],signature_chelsea:[1.10,1.14]
};
export function signaturePhase(action,u){
  const cue=cues[action?.slice(10)];
  if(!cue||!action.startsWith("signature_"))return u;
  const peak=cue[2];
  const curve=acceleration[action];
  if(curve){
    if(u<peak)return .51*(1-(1-u/peak)**curve[0]);
    return .51+.49*((u-peak)/(1-peak))**curve[1];
  }
  return u<peak?.51*u/peak:.51+.49*(u-peak)/(1-peak);
}
// The front Mountain Drop, Bash Landing and cutter pivot off a loaded
// shoulder. Keep the rear drives and rack releases on their support paths.
export const shoulderRelease=(actor,f)=>actor.responsive && !f.rack &&
  (f.action==="signature_vex" || !f.rear && (f.action==="signature_wrecking_ball" || f.action==="signature_britt"));

// The receiver turns around the shoulder before the support hands
// open. Start unwinding at the apex and ease back to the authored mat pose.
// The clock in throwStage still owns pickup, release cues and contact.
export function shoulderDescent(stage){
  if(stage<=.51 || stage>=1)return stage;
  const fall=(stage-.51)/.49;
  return stage+.85*fall*fall*(1-fall)*(1-fall);
}

// Sample the pose, hip support and hand release on the same performance clock.
export function throwStage(f) {
  const t = f.duration ? Math.min(1, Math.max(0, f.age / f.duration)) : 0;
  // Spend more samples on the long arc from the shoulder to the mat.
  if (f.action==="spinebuster" && !f.fromCarry) return t+.095*Math.sin(Math.PI*t);
  const cast=throws[f.action];
  if(cast) {
    const peak=cast.peak;
    if(cast.since===32) {
      // Both skeletons share the apex. Slow the final lift, then let
      // gravity accelerate the release down to the recorded contact tick.
      if(t<peak) {
        const k=t/peak;
        return .51*k*(1+k*(1-k));
      }
      const fall=(t-peak)/(1-peak);
      return .51+.49*fall*(.22+.78*fall);
    }
    return t<peak?.51*t/peak:.51+.49*(t-peak)/(1-peak);
  }
  return signaturePhase(f.action, f.fromCarry ? 0.46 + 0.54 * t : t);
}
export function finishPose(pivot,action,stage,receiver){
  const cast=throws[action];
  const cue=cast?[cast.depth,cast.wind,cast.peak,cast.lift,cast.side]:cues[action?.slice(10)];
  if(!cue || (!cast && !action.startsWith("signature_")))return;
  const [depth,wind,,lift,sign]=cue;
  const gather=Math.sin(Math.min(1,stage/.34)*Math.PI);
  const drive=Math.sin(Math.PI*Math.min(1,Math.max(0,(stage-.2)/.55)));
  const release=Math.sin(Math.PI*Math.max(0,(stage-.59)/.41));
  pivot.rotation.y+=wind*(gather*.72-drive*.28)*(receiver?-1:1);
  pivot.rotation.z+=sign*release*(receiver?.23:.13);
  pivot.position.y+=receiver?lift*drive*.7:-depth*gather+lift*drive*.42-depth*release*.7;
}
export function stageMoment(m,time,winning){
  const players=m.players.map(f=>{
    const cue=cues[f.design?.motion??f.id]??cues.chad;
    const winner=m.result?.team!=null?f.slot%2===m.result.team:f.slot===m.result?.winner;
    if(winning&&!winner)return f;
    const u=Math.min(1,time/(winning?1.3:2.25));
    const pose=winning && m.version>=25?Math.min(1,Math.max(0,(time-.38)*1.63)):winning?Math.min(1,u*1.6):Math.sin(Math.PI*Math.min(1,Math.max(0,(u-.3)/.7)));
    const walk=winning?0:Math.max(0,1-u/.58);
    return {...f,mode:"ready",guard:false,action:null,target:null,speed:walk*2.4,distance:f.distance+(winning?0:1.5*(1-walk*walk)),angle:winning?0:f.angle*(1-pose),
      x:f.x+(f.slot%2?1:-1)*walk*1.18,z:f.z-walk*.65,
      salute:{amount:pose,lead:cue[4],spread:Math.abs(cue[1]),double:cue[0]>.21,winning}};
  });
  if(winning && m.version>=25 && m.result && m.options.mode!=="training")
    return {...m,players:finishFrame(m,players,time),tick:m.tick+time*60,
      pin:null,lock:null,showcase:m.result.winner};
  return {...m,players,tick:m.tick+time*60,showcase:winning?m.result?.winner:0};
}
