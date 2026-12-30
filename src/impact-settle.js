// src/impact-settle.js
import {receivedFlight} from './flight-response.js';
import {presentedStrikeEvent} from './combat-presentation.js';
// Bounded damped secondary rotations, sampled from the recorded contact clock.
// No dynamic body, root translation, contact volume or action timing changes.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=x=>{const u=clamp(x,0,1);return u*u*(3-2*u);};
const zero=()=>({chestX:0,chestZ:0,headX:0,headY:0});
function spring(age,delay,end,frequency){
  if(!Number.isFinite(age)||!Number.isFinite(end)||age<=delay||age>=end)return 0;
  const t=(age-delay)/60;
  return Math.exp(-17*t)*Math.sin(frequency*t)*(1-smooth((age-end+5)/5));
}
export function impactSettle(f,events,tick,contactCompleteAt=null){
  if(!Number.isFinite(tick)||f.eliminated||f.guard||f.wire||f.flight||f.airFrom||f.rack||f.matPlay||f.launch)return zero();
  if(f.mode==='stun'){
    // A broken guard has a block record instead of a fresh hit.
    // Rock back through the forearms, then let the head follow.
    const block=f.guardContact;
    if(block?.brokenGuard && block.t===f.actionStartedAt && !(f.reaction?.t>=block.t)){
      const age=tick-block.t,end=Math.min(16,f.duration);
      const force=clamp(block.force??0,0,1);
      const torso=spring(age,.5,end,24)*force;
      const neck=spring(age,2,end,29)*force;
      const side=block.side===-1?-1:1;
      return {chestX:-.18*torso||0,chestZ:side*.13*torso||0,
        headX:-.12*neck||0,headY:side*.095*neck||0};
    }
    const hit=f.reaction,age=tick-hit?.t;
    if(!hit||hit.mode==='fall'||!['head','body','leg'].includes(hit.zone)||
       !Number.isFinite(age)||!Number.isFinite(hit.duration)||hit.duration<=0)return zero();
    const end=Math.min(18,hit.duration);
    const force=clamp(Number.isFinite(hit.impulse)?hit.impulse:.6,0,1.6);
    const side=hit.side===-1?-1:1;
    const flight=receivedFlight(f,events);
    if(flight){
      const [pitch,roll,nod,yaw,frequency]=flight;
      const wear=f.damageMap?.[hit.zone]?.[side===1?1:0]??0;
      const amplitude=force*(1+.14*clamp(wear,0,1));
      const body=spring(age,.5,end,frequency)*amplitude;
      const neck=spring(age,hit.zone==='head'?1.25:2.75,end,frequency+5)*amplitude;
      return {chestX:pitch*body||0,chestZ:side*roll*body||0,
        headX:(hit.zone==='head'?-Math.abs(nod):nod)*neck||0,headY:side*yaw*neck||0};
    }
    // Palms turn the jaw across the shoulders. Brow contact drives back
    // through the centre. A body shot folds earlier than the neck reacts.
    const palm=hit.direct==="palm",brow=hit.direct==="brow";
    const wear=f.damageMap?.[hit.zone]?.[side===1?1:0]??0;
    const response=Math.min(1.6,force*(1+.18*clamp(wear,0,1)));
    const torso=spring(age,.5,end,hit.zone==="body"?22:28)*response;
    const neck=spring(age,brow?1:palm?1.5:2.5,end,palm?36:31)*response;
    if(!torso&&!neck)return zero();
    const head=hit.zone==='head',body=hit.zone==='body';
    const fold=body ? .17 : head ? (brow ? -.112 : -.064) : .045;
    const tilt=head ? (palm ? .125 : .062) : body ? .075 : .132;
    const snap=head ? (brow ? -.24 : -.15) : body ? .066 : .032;
    const twist=palm ? .255 : brow ? .04 : head ? .134 : .041;
    return {chestX:fold*torso||0,chestZ:side*tilt*torso||0,
      headX:snap*neck||0,headY:side*twist*neck||0};
  }
  // Attacker receives a small delayed recoil only after a recorded contact.
  // Never borrow a hit from an earlier instance of the same named move.
  if(f.mode!=='attack'||!['P','K'].includes(f.strikeKey)||!f.hit||!Number.isFinite(f.actionStartedAt)||!Number.isFinite(f.duration)||f.duration<=0)return zero();
  const hit=presentedStrikeEvent(f,events,tick);
  if(!hit||(hit.outcome!=='hit'&&hit.outcome!=='block'))return zero();
  const end=Math.min(16, f.actionStartedAt+f.duration-hit.t);
  const age=tick-hit.t,force=clamp(Number.isFinite(hit.impulse)?hit.impulse:.6,0,1.6)*(hit.outcome==='block'?.55:1);
  const delay=Number.isFinite(contactCompleteAt)?Math.max(4,contactCompleteAt-hit.t):4;
  if(age<=delay||age>=end||!force)return zero();
  const wave=spring(age,delay,end,27)*force;
  const kick=f.strikeKey==="K",side=hit.side===-1?-1:1;
  // The shoulder gives first. A kick takes longer to rebalance than a punch.
  // Ease the chin back towards guard, softening abbreviated recoveries and
  // keeping an unsided block neutral rather than inventing a turn.
  const lag=kick?2:1.25,span=end-delay-lag;
  const u=span>0?clamp((age-delay-lag)/span,0,1):0;
  const tuck=16*u*u*(1-u)*(1-u)*smooth(span/6)*force;
  const turn=hit.side===1||hit.side===-1?-side*(kick?.072:.052)*tuck:0;
  return {chestX:(kick?-.082:-.064)*wave,chestZ:side*(kick ? .052 : .028)*wave||0,
    headX:.036*tuck,headY:turn||0};
}
