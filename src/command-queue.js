// src/command-queue.js
// Keep a press and its modifiers together while movement continues to update.
export const pressLimit=4;
export function enqueuePress(queue,command,at,limit=pressLimit) {
  if(queue.length>=limit)return false;
  queue.push({command:{...command},at});
  return true;
}

import {directActions} from "./roughhouse.js";
const strike=command=>["punch","kick","grapple"].includes(command.act);
const feedback=(f,tick,act,status,reason,pressedAt=tick)=>{
  f.inputFeedback={tick,pressedAt,act,status,...(reason?{reason}:{})};
};

// Rules 21 puts the startup queue in the authority. Local play, recorded
// commands and room packets therefore share the same acceptance window.
export function commandFor(f,input,tick) {
  const queue=f.pendingPresses??(f.pendingPresses=[]);
  const controls={...input,act:null};
  const direct=input.act?{...input,pressedAt:input.pressedAt??tick}:input;
  if(input.guard || (input.act && !strike(input))) {
    queue.length=0;
    return direct;
  }
  if(f.mode!=="attack" || !f.strikeKey) {
    queue.length=0;
    return direct;
  }
  if(input.act) {
    const accepted=enqueuePress(queue,input,tick,pressLimit-1);
    feedback(f,tick,input.act,accepted?"queued":"rejected",accepted?"startup":"queue-full");
  }
  while(queue.length && tick-queue[0].at>32) {
    const old=queue.shift();
    feedback(f,tick,old.command.act,"rejected","expired",old.at);
  }
  if(!queue.length)return controls;
  if(f.buffer?.link===f.action) {
    // A miss permits its already accepted follow-up, but cannot turn a burst
    // into an unattended string after the failed opening.
    if(f.hit && !f.confirmed) {
      const old=queue.shift();queue.length=0;
      feedback(f,tick,old.command.act,"rejected","unconfirmed-string",old.at);
    }
    return controls;
  }
  if(f.age<3)return controls;
  const next=queue.shift();
  return {...next.command,pressedAt:next.at};
}

// Rules 25–30 keep the four-beat tail. Rules 31 accepts a longer burst.
// One burst of ten physical edges, including a stalled paint. Nine can
// wait behind the current attack. Never replay that tail against a new foe.
export const captureLimit=10;
const strikeLimit=m=>m.version>=31?captureLimit-1:4;
export const strikeQueue=m=>m.version>=25 && (m.options.mode!=="training" ||
  m.version>=31 && ["ten","hardline","timing","combo","alternate"].includes(m.options.drill));
const taps=new Set(["punch","kick"]);
const upright=new Set(["ready","attack","stun","taunt","dodge","jump"]);
const glyph={punch:"P",kick:"K",grapple:"L",headbutt:"H",kung:"V",smack:"B",slam:"N",drag:"M",fly:"U"};
export const beatLabels=f=>f.pendingPresses?.map(e=>glyph[e.command.act]??"·").join("");
export function sequence(m,f,p,input) {
  const queue=f.pendingPresses??(f.pendingPresses=[]);
  const tick=m.tick;
  const special=m.version>=31 && input.act==="headbutt" || m.version>=32 && directActions.includes(input.act);
  const grab=m.version>=35 && input.act==="grapple" && !input.run && !input.guard;
  const tap=taps.has(input.act) || special || grab;
  const direct=input.act?{...input,pressedAt:input.pressedAt??tick}:input;
  // Keep the follow-up edges behind a leap. The feet must return to the
  // floor before the next strike starts. Never inherit a clinch or a dive.
  const flying=m.version>=34 && f.flight && !f.flight.finish;
  const playing=f.mode==="attack" && f.strikeKey && (!f.flight || flying) && !f.airFrom;
  const away=p && input.run && (p.x-f.x)*input.x+(p.z-f.z)*input.z<-.35;
  const interrupted=(input.guard && !(m.version>=37 && tap)) || away || (input.act && !tap);
  const abandon=reason=>{
    if(queue.length) {
      const first=queue[0];
      feedback(f,tick,first.command.act,"rejected",reason,first.at);
      queue.length=0;
    }
  };
  if(!playing || interrupted || f.buffer) {
    abandon("interrupted");
    if(input.guard && f.buffer?.link && !f.buffer.guard)f.buffer=null;
    return commandFor(f,input,tick);
  }
  if(!p || f.target!==p.slot || p.outside!==f.outside || !upright.has(p.mode)) {
    abandon(m.version>=31 && p?.mode==="down"?"knockdown":"target-changed");
    // A new deliberate mat input can still be made during late recovery.
    return direct;
  }
  const controls={...input,act:null};
  if(queue[0] && queue[0].target!==p.slot)abandon("target-changed");
  while(queue.length && tick>queue[0].until) {
    const old=queue.shift();
    feedback(f,tick,old.command.act,"rejected","expired",old.at);
  }
  // Changing to a deliberate special cancels a long homogeneous tail.
  // Keep a single booked link and mixed strings (including J, K, Grab).
  if(m.version>=35 && special && queue.length>1 && taps.has(queue[0].command.act) &&
     queue.every(e=>e.command.act===queue[0].command.act))abandon("changed-move");
  if(tap) {
    const accepted=enqueuePress(queue,input,tick,strikeLimit(m));
    if(accepted) {
      const next=queue.at(-1);
      next.target=p.slot;
      // Each entry has its own deadline. Further mashing never extends it.
      next.until=tick+Math.max(50,f.duration-f.age+2)+(queue.length-1)*44;
    }
    feedback(f,tick,input.act,accepted?"queued":"rejected",accepted?"startup":"queue-full");
    f.inputFeedback.depth=queue.length;
    f.inputFeedback.beats=beatLabels(f);
  }
  return controls;
}

// Drain only after the current contact has resolved. A miss costs extra
// recovery and cannot award combo credit. Never change target mid-string.
export function takeBeat(m,f,p,move,link) {
  const queue=f.pendingPresses;
  if(!queue?.length || !f.strikeKey || f.mode!=="attack" || f.buffer)return;
  const next=queue[0];
  if(!p || p.slot!==next.target || !upright.has(p.mode) || f.outside!==p.outside) {
    queue.length=0;
    feedback(f,m.tick,next.command.act,"rejected",m.version>=31 && p?.mode==="down"?"knockdown":"target-changed",next.at);
    return;
  }
  const recover=m.version>=32 && f.hit?(move.category==="quick"?1:3):move.category==="quick"?4:7;
  const release=Math.min(f.duration,Math.ceil(link*60-(m.version>=31?1e-8:0))+(f.confirmed?0:recover));
  // A confirmed compact strike can be chained once the fighting limb has
  // begun to come home. Unresolved swings still owe the full contact window.
  const direct=m.version>=32 && f.hit && ["quick","heavy"].includes(move.category) &&
    !/jump|running|spear|spinning|tornado|diving|flying/.test(move.id);
  const earliest=Math.ceil(move.anticipationDuration*60)+(move.animationKey==="kick"?5:4)+
    (f.confirmed?0:2)+(move.damage>=14?2:0);
  if(m.version>=34 && f.flight && f.age<f.duration-(f.confirmed?3:0))return;
  if(f.age<(direct?Math.min(release,earliest):release))return;
  queue.shift();
  return {...next.command,pressedAt:next.at};
}

// A tap during the final recovery window owns its place in the same
// queue as subsequent standing strikes. Never revive a pre-stun string.
export function recoveryBeat(m,f,p,input) {
  const queue=f.pendingPresses??(f.pendingPresses=[]);
  const remaining=f.duration-f.age;
  if(f.mode!=="stun" || remaining>(m.version>=32?16:11) || !p || !upright.has(p.mode) ||
     input.guard || (input.act && !taps.has(input.act) && !(m.version>=32 && (input.act==="headbutt" || directActions.includes(input.act)))) || p.outside!==f.outside ||
     (input.run && (p.x-f.x)*input.x+(p.z-f.z)*input.z<-.35))return;
  if(queue.length && (!queue[0].recovery || queue[0].target!==p.slot))queue.length=0;
  if(!input.act && !queue.length)return;
  f.buffer=null;
  if(input.act) {
    const ok=enqueuePress(queue,input,m.tick,strikeLimit(m)+1);
    if(ok)Object.assign(queue.at(-1),{target:p.slot,recovery:true,
      until:m.tick+remaining+queue.length*48});
    feedback(f,m.tick,input.act,ok?"queued":"rejected",ok?"recovery":"queue-full");
  }
  if(remaining<=1 && queue.length) {
    const head=queue.shift();
    for(const entry of queue)delete entry.recovery;
    return {...head.command,pressedAt:head.at};
  }
  return {...input,act:null};
}

// Preserve a single booked throw. A second neutral tap before the clasp
// settles converts both deliberate presses to inside work. Guard + strike
// starts immediately. Every subsequent beat is interruptible.
export function tieBeat(m,f,input,ready) {
  if(m.version>=33) {
    if(input.act==="slam" && (f.tieQueue?.length || f.inside) && f.inside?.outcome!=="block") {
      f.tieFinish=input;
      feedback(f,m.tick,"slam","queued","grip");
      input={...input,act:null};
    } else if((input.act && !taps.has(input.act)) || (input.guard && !input.act))delete f.tieFinish;
    if(ready && f.tieFinish && !f.tieQueue?.length && !input.act) {
      const finish=f.tieFinish;
      delete f.tieFinish;
      return finish;
    }
  }
  if(m.version>=37 && input.guard && !input.act) {
    delete f.tieQueue;
    if(f.inside?.next)f.inside={...f.inside,next:null};
    return input;
  }
  const tap=taps.has(input.act) && !input.run;
  const queued=f.tieQueue;
  const neutral=tap && !input.guard && Math.hypot(input.x,input.z)<.48;
  const double=neutral && !f.inside && !f.gripSpent && f.commit && !f.commit.run && !f.commit.guard &&
    taps.has(f.commit.act) && Math.hypot(f.commit.x,f.commit.z)<.48;
  if(!queued && !double && !(tap && input.guard && (m.version>=37 || !f.gripSpent && !f.inside)))return input;
  if(input.act && (!tap || (!input.guard && !neutral) ||
      (neutral && !queued?.length && f.gripLink==="inside"))) {
    delete f.tieQueue;
    return input;
  }
  const queue=f.tieQueue??(f.tieQueue=[]);
  if(double) {
    queue.push({...f.commit,guard:true,burst:true});
    delete f.commit;
  }
  if(tap) {
    const count=(f.inside?.chain??f.insideLink?.chain??0)+queue.length;
    if(count<5)queue.push({...input,guard:true,burst:true,pressedAt:input.pressedAt??m.tick});
    feedback(f,m.tick,input.act,count<5?"queued":"rejected",count<5?"inside":"queue-full");
  }
  if(ready && queue.length)return queue.shift();
  return {...input,act:null};
}
