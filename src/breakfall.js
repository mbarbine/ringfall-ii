// src/breakfall.js
import {throws} from "./spotbook.js";
import {sample} from "./initiative.js";
import {inputReceipt} from "./command-queue.js";
import {amendActionInstance} from "./action-state.js";

// A choice is optional. A normal throw remains the safe route when the
// other wrestler keeps reading the release. No new wire commands or RNG.
const lane=act=>act==="punch"?"sling":act==="kick"?"drive":null;
const clamp=t=>Math.min(1,Math.max(0,t));
const ease=t=>{const x=clamp(t);return x*x*(3-2*x);};
export const canChooseRelease=m=>m.version>=36 && m.players.length===2 && m.options.mode!=="training" &&
  !m.intermission && !m.pin && !m.lock && !m.standCount;
const eligible=canChooseRelease;
const committed=f=>f.mode==="grip" && !f.rear && !f.inside && !f.haul && f.commit?.act==="slam";
const limit=f=>Math.floor(f.duration*.46);
const cutoff=f=>Math.floor(f.duration*.74);

export function releaseChoice(m,inputs,commands,emit) {
  if(!eligible(m))return;
  const f=m.players.find(p=>committed(p) || p.mode==="throw" && throws[p.action] &&
    !p.rack && !p.rear && !p.fromCarry && !p.aerialCatch);
  if(!f)return;
  const p=m.players[f.target];
  if(!p || p.target!==f.slot || p.outside!==f.outside || p.spillLanding)return;
  const hand=inputs[f.slot],reply=inputs[p.slot];
  const neutral=m.version<38 || (!hand.run && Math.max(Math.abs(hand.x),Math.abs(hand.z))<.48);
  if(committed(f)) {
    if(p.mode==="held" && Object.hasOwn(commands,f.slot) && neutral && !hand.guard && lane(hand.act)) {
      if(!f.commit.branch) {
        f.commit={...f.commit,branch:lane(hand.act)};
        if(m.version>=39) {
          f.releaseMove={pending:true,start:m.tick,lane:lane(hand.act)};
          amendActionInstance(f);
          inputReceipt(f,m.tick,hand,"started","release-choice",
            {move:lane(hand.act),target:p.slot,actionInstance:f.actionInstance});
        }
      }else if(m.version>=39)inputReceipt(f,m.tick,hand,"rejected","choice-locked");
      hand.act=null;
    }
    return;
  }
  if(p.mode!=="thrown")return;
  const age=f.age+1;
  const previous=f.releaseMove,turn=f.releaseMove=f.releaseMove?{...f.releaseMove}:{start:m.tick-1};
  turn.side??=throws[f.action].side;
  if(!turn.lane && age<=limit(f)) {
    if(Object.hasOwn(commands,f.slot)) {
      if(neutral && !hand.guard)turn.lane=lane(hand.act);
    } else if(age===3 && sample(m,f,turn.start,2650)<.72) {
      turn.lane=sample(m,f,turn.start,2651)<.5?"sling":"drive";
    }
  }
  if(neutral && age<=limit(f) && lane(hand.act)) {
    if(m.version>=39 && Object.hasOwn(commands,f.slot))
      inputReceipt(f,m.tick,hand,!hand.guard && !previous?.lane?"started":"rejected",
        !hand.guard && !previous?.lane?"release-choice":hand.guard?"guarded":"choice-locked",
        {move:turn.lane,actionInstance:f.actionInstance,target:p.slot});
    hand.act=null;
  }
  if(turn.lane && turn.at==null) {
    turn.at=age;
    emit(m,"release",f,p,turn.lane==="sling"?"Sling":"Drive").branch=turn.lane;
  }
  if(turn.lane && !turn.answer && age<=cutoff(f)) {
    if(Object.hasOwn(commands,p.slot)) {
      if(age>turn.at && !reply.guard)turn.answer=lane(reply.act);
    } else if(age===turn.at+10) {
      // One independent commitment. Even on hard the CPU can guess wrong.
      const chance={rookie:.09,normal:.32,hard:.58}[m.options.difficulty]??.32;
      if(sample(m,p,turn.start,2652)<chance)
        turn.answer=sample(m,p,turn.start,2653)<.5?"sling":"drive";
    }
    if(m.version>=38 && turn.answer)turn.answeredAt=age;
    if(turn.answer===turn.lane) {
      turn.escape=age;
      emit(m,"slip",p,f,"Turned out of the lift").branch=turn.lane;
    }
  }
  if(lane(reply.act) && age<=cutoff(f)) {
    if(m.version>=39 && Object.hasOwn(commands,p.slot)) {
      const accepted=!reply.guard && !!turn.lane && !previous?.answer && age>turn.at;
      inputReceipt(p,m.tick,reply,accepted?"started":"rejected",accepted?"breakfall-choice":
        reply.guard?"guarded":previous?.answer?"choice-locked":turn.lane?"not-open":"no-release-choice",
        {move:accepted?turn.answer:undefined,actionInstance:p.actionInstance,target:f.slot});
    }
    reply.act=null;
  }
  // Both renderers and both seats use the thrower's clock even if the
  // recipient was advanced one slot earlier in the previous frame.
  p.releaseMove={...turn};
  if(m.version>=39 && (!previous || ["lane","at","answer","escape","side"].some(key=>previous[key]!==turn[key]))) {
    amendActionInstance(f);amendActionInstance(p);
  }
}

export function landingArc(f,u) {
  const r=f.releaseMove;
  if(!r?.lane || !r.at)return;
  const sweep=ease((u-Math.max(.27,r.at/f.duration))/.5);
  const exit=r.escape?ease((u-Math.max(.53,r.escape/f.duration))/(1-Math.max(.53,r.escape/f.duration))):0;
  const wide=r.lane==="sling";
  return {turn:r.side*((wide?1.27:-.21)*sweep-.8*exit),
    reach:(wide?.48:-.17)*ease((u-.56)/.44),exit};
}

export function releaseHint(m,p) {
  if(!eligible(m))return;
  if(committed(p) || p.mode==="grip" && p.releaseMove?.pending)
    return {pick:p.commit?.branch??p.releaseMove?.lane,fill:1};
  if(p.mode!=="throw" && p.mode!=="thrown")return;
  const defend=p.mode==="thrown",f=defend?m.players[p.target]:p;
  if(!f || !throws[f.action] || f.rear || f.rack || f.aerialCatch || f.fromCarry)return;
  const r=f.releaseMove;
  if(defend) {
    if(!r?.lane || !r.at || f.age>=cutoff(f) || r.answer)return;
    return {defend,call:r.lane,fill:clamp((cutoff(f)-f.age)/(cutoff(f)-r.at))};
  }
  if(f.age>limit(f))return;
  return {pick:r?.lane,fill:clamp(1-f.age/limit(f))};
}

// Additional motion at the shoulder and through the release. An escape
// uncoils the receiver from the current pose and puts both boots underneath.
export function releasePose(pivot,f,receiver,tick) {
  const r=f.releaseMove;
  if(!r?.lane || !r.at)return;
  const u=clamp((tick-r.start)/f.duration);
  const k=ease((u-Math.max(.18,r.at/f.duration))/.39);
  const snap=Math.sin(Math.PI*ease((u-.57)/.43));
  const lift=k*(1-ease((u-.68)/.32));
  const spin=r.lane==="sling",s=r.side;
  if(receiver) {
    pivot.rotation.z+=s*(spin?.61:-.21)*lift;
    pivot.rotation.y+=s*(spin?.67:-.16)*snap;
    pivot.rotation.x+=(spin?.15:-.34)*snap;
    pivot.position.y+=(spin?.14:.31)*lift;
    if(r.escape) {
      const {exit}=landingArc(f,u);
      const arc=Math.sin(Math.PI*exit);
      pivot.rotation.x+=(.39-pivot.rotation.x)*exit;
      pivot.rotation.z+=(s*.09-pivot.rotation.z)*exit+s*.45*arc;
      pivot.rotation.y*=1-exit;
      pivot.position.y+=(-.17-pivot.position.y)*exit+.23*arc;
      pivot.position.z*=1-exit;
    }
  } else {
    pivot.rotation.y+=s*(spin?.83:-.21)*k*(1-.62*ease((u-.76)/.24));
    pivot.rotation.z+=s*(spin?-.23:.12)*lift;
    pivot.rotation.x+=(spin?.12:.39)*snap-.14*lift;
    pivot.position.y+=(spin?-.04:.13)*lift-(spin?.072:.18)*snap;
  }
}
