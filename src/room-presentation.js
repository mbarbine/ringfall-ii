// Compact room frames arrive every four authority ticks. A fractional
// display sample can step over the entire instant at which both rigs meet.
// Keep at most one eligible pose for a single paint. Never pause a room,
// dispatch a command, invent contact or replay a backlog after suspension.
import {sampleFrame} from "./broadcast.js";
import {currentRules,moveAt} from "./league.js";
import {impactPaintDeadline} from "./combat-clock.js";
import {mountedReceipt} from "./mounted-action.js";

const interval=4;
const missed=e=>e?.outcome==="short"||e?.outcome==="miss";

// One displayed packet can contain two unanswered attempts. Show each
// viewer their own miss, regardless of seat order. Leave the event ledger,
// impact feedback, decision priority and the expiry clock alone.
export function feedContact(m,seat){
  const last=m.events.at(-1);
  if(!last)return;
  const latest=m.events.findLast(e=>e.t===last.t&&e.outcome);
  if(m.version!==currentRules||m.viewer!==seat||!Number.isInteger(seat)||
     latest!==last||!missed(latest)||latest.attacker===seat)return latest;
  for(let i=m.events.length-2;i>=0;i--){
    const e=m.events[i];
    if(latest.t-e.t>interval||!missed(e))break;
    if(e.attacker===seat)return e;
  }
  return latest;
}

const standing=f=>f?.mode==="attack"&&(f.strikeKey==="P"||f.strikeKey==="K");
// The socket can stay responsive during a gap in animation callbacks.
// Let a new four-tick packet request one ordinary draw of this seat's
// standing attempt. Do not queue work, extrapolate or submit while the
// preceding draw itself is expensive. The caller owns page visibility.
export function roomStrikeDue(a,b,seat,now,frameAt,submittedAt){
  if(!Number.isFinite(now)||!Number.isFinite(frameAt)||!Number.isFinite(submittedAt)||
      now-frameAt<interval*1000/60 || now-submittedAt<1000/30)return false;
  if(!a||!b||a.version!==currentRules||b.version!==currentRules||
     a.phase!=="live"||b.phase!=="live"||a.options?.seed!==b.options?.seed||
     !Number.isSafeInteger(seat)||seat<0||a.viewer!==seat||b.viewer!==seat||
     !Number.isSafeInteger(a.tick)||!Number.isSafeInteger(b.tick)||
     b.tick<=a.tick||b.tick-a.tick>interval)return false;
  const f=b.players?.[seat],previous=a.players?.[seat];
  // The last packet can straddle recovery. It may still interpolate
  // the end of the attack, but a subsequent ready pair needs no draw.
  return f?.slot===seat && previous?.slot===seat && (standing(f)||standing(previous));
}

export function createRoomPresentation(){
  let pending=null,wakePacket=null,wakeFloor=null;
  function reset(){pending=null;wakePacket=null;wakeFloor=null;}
  function receive(a,b,now){
    wakePacket=null;wakeFloor=null;
    const seat=b?.viewer,f=b?.players?.[seat];
    if(!a||!b||a.version!==currentRules||b.version!==currentRules||b.phase!=="live"||
       !Number.isInteger(seat)||seat!==a.viewer||f?.slot!==seat||a.options?.seed!==b.options?.seed||
       !Number.isSafeInteger(a.tick)||!Number.isSafeInteger(b.tick)||a.tick>=b.tick||!Number.isFinite(now)){
      reset();return;
    }
    if(pending&&pending.b!==a)reset();
    if(standing(f) && b.tick-a.tick<=interval)wakePacket=b;
    const event=b.events.findLast(e=>e.t>a.tick&&e.t<=b.tick&&(e.attacker===seat||e.defender===seat)&&
      (e.outcome==="hit"||e.outcome==="block"||e.outcome==="evade"));
    if(event){
      pending={a,b,now,tick:event.t,event};
      return;
    }
    if(!standing(f)||!Number.isSafeInteger(f.actionStartedAt))return;
    const beat=f.actionStartedAt+1;
    const apex=f.actionStartedAt+Math.ceil(moveAt(f.action,b.version)?.anticipationDuration*60);
    // An unconfirmed extension is a visible attempt. A miss is decided
    // separately by the authority when the active window closes.
    const tick=!f.hit&&apex>a.tick&&apex<=b.tick?apex:beat;
    if(tick>a.tick&&tick<=b.tick)pending={a,b,now,tick,instance:f.actionInstance};
  }
  function select(a,b,t,now){
    if(pending){
      const {tick,event,instance}=pending;
      const desired=Math.min(b.tick,Math.max(a.tick,t));
      const elapsed=now-pending.now;
      if((pending.b!==a&&pending.b!==b)||!Number.isFinite(elapsed)||elapsed<0||
         elapsed>=impactPaintDeadline||!Number.isFinite(desired)||desired-tick>interval)reset();
      else if(tick<=desired){
        const exact=sampleFrame(pending.a,pending.b,tick);
        reset();
        const f=exact.players[event?.attacker??b.viewer];
        if(event){
          if((standing(f)||f?.mode==="mat")&&f.target===event.defender&&
             (f.action===event.move||event.mat&&mountedReceipt(f,event.move,tick))&&
             f.actionStartedAt<=tick&&(event.actionInstance==null||event.actionInstance===f.actionInstance))return exact;
        }else if(standing(f)&&f.actionInstance===instance)return exact;
      }
    }
    return sampleFrame(a,b,t);
  }
  function sample(a,b,t,now,wake=false){
    // At arrival the normal interpolation cursor still points at the old
    // packet. A stalled display can use the confirmed strike beat now. Keep
    // the following animation frame from stepping back behind that beat.
    if(wake && wakePacket===b){
      const pose=select(a,b,b.tick,now);
      wakePacket=null;
      wakeFloor={packet:b,tick:pose.tick};
      return pose;
    }
    return select(a,b,wakeFloor?.packet===b?Math.max(t,wakeFloor.tick):t,now);
  }
  return {reset,receive,sample};
}
