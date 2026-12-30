import {moves} from "./league.js";
import {inputEffect} from "./input-effect.js";

// Presentation-only; physical capture is not an authoritative move outcome.
export function inputOverflowCaption(rejection, now, duration=650) {
  if (!rejection || !Number.isFinite(rejection.at) || !Number.isFinite(now)) return "";
  const age=now-rejection.at;
  if (age<0 || age>=duration) return "";
  if (rejection.reason==="capture-full") return "Room input queue full · Try again";
  if (rejection.reason==="queue-full") return "Input queue full · Finish the current combination";
  return "";
}

export function recentInputSummary(receipts, now, duration=5000) {
  const counts={started:0,waiting:0,handedOff:0,stopped:0};
  for (const entry of receipts) {
    const age=now-entry.at;
    if (!Number.isFinite(age) || age<0 || age>=duration) continue;
    const status=entry.authority?.status??entry.status;
    switch(status) {
      case "started":counts.started++;break;
      case "captured":
      case "queued":counts.waiting++;break;
      case "dispatched":counts.handedOff++;break;
      case "rejected":
      case "canceled":
      case "expired":counts.stopped++;break;
    }
  }
  const summary=[
    [counts.started,"started"],[counts.waiting,"waiting"],
    [counts.handedOff,"sent, unconfirmed"],[counts.stopped,"stopped"],
  ].filter(([count])=>count).map(([count,label])=>count+" "+label).join(", ");
  return summary?" · Input (5s): "+summary:"";
}

// Keep the normal 30-frame cadence, but a slow display must not hide the
// first strike. Refresh after a measured pose or half a second of samples.
export class FrameTimeSamples {
  #times=[];
  #pending=0;
  #elapsed=0;
  reset(){
    this.#times.length=0;
    this.#pending=this.#elapsed=0;
  }
  observe(ms,newPose=false){
    if(!Number.isFinite(ms)||ms<=0)return;
    this.#times.push(ms);
    if(this.#times.length>180)this.#times.shift();
    this.#elapsed+=ms;
    this.#pending++;
    if(!newPose && this.#pending<30 && this.#elapsed<500)return;
    this.#pending=this.#elapsed=0;
    const sorted=this.#times.toSorted((a,b)=>a-b);
    return {mean:sorted.reduce((sum,t)=>sum+t,0)/sorted.length,
      p95:sorted[Math.ceil(sorted.length*.95)-1]};
  }
}

export class PoseLatencySamples {
  #times=[];
  observe(capturedAt, submittedAt) {
    const delay=submittedAt-capturedAt;
    if(!Number.isFinite(capturedAt)||!Number.isFinite(delay)||delay<0)return;
    this.#times.push(delay);
    if(this.#times.length>60)this.#times.shift();
  }
  reset(){this.#times.length=0;}
  summary() {
    const count=this.#times.length;
    if(!count)return null;
    const last=Math.round(this.#times.at(-1));
    if(count<5)return {last,count,p95:null};
    const ordered=this.#times.slice().sort((a,b)=>a-b);
    return {last,count,p95:Math.ceil(ordered[Math.ceil(count*.95)-1])};
  }
}

// A started transition says nothing about whether the attack made contact.
const traceActions={punch:"Punch",kick:"Kick",grapple:"Grab",guard:"Guard",dodge:"Dodge",headbutt:"Headbutt",
  throw:"Throw",jump:"Jump",action:"Action",prop:"Gear",corner:"Climb",fly:"Fly",kung:"Kung kick",smack:"Smack",slam:"Slam",drag:"Drag",taunt:"Taunt"};
const traceStatuses={captured:"waiting",queued:"queued",dispatched:"sent",started:"started",rejected:"rejected",canceled:"canceled",expired:"expired"};
export function recentInputSequence(receipts,now,duration=5000) {
  const latest=receipts.filter(entry=>{const age=now-entry.at;return Number.isFinite(age)&&age>=0&&age<duration;}).slice(-5);
  const labels=latest.map(entry=>{
    const decision=entry.authority??entry;
    const status=traceStatuses[decision.status];
    if(!status)return "";
    const original=traceActions[entry.act]??"Move";
    const sent=traceActions[entry.sentAct];
    const action=sent&&entry.sentAct!==entry.act?original+" → "+sent:original;
    const effect=inputEffect(decision);
    if(effect)return action+" → "+effect;
    const name=decision.status==="started" && moves[decision.move]?.displayName;
    if(name)return action+" → "+name+" started";
    const stopped=["expired","rejected","canceled"].includes(decision.status);
    const detail=stopped && decision.reason ? " ("+decision.reason.replaceAll("-"," ")+")" : "";
    return action+" "+status+detail;
  }).filter(Boolean);
  return labels.length?" · Last taps: "+labels.join(" / "):"";
}
