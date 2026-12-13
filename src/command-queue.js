// src/command-queue.js
// Keep a press and its modifiers together while movement continues to update.
export const pressLimit=4;
export function enqueuePress(queue,command,at,limit=pressLimit) {
  if(queue.length>=limit)return false;
  queue.push({command:{...command},at});
  return true;
}

const strike=command=>["punch","kick","grapple"].includes(command.act);
const feedback=(f,tick,act,status,reason,pressedAt=tick)=>{
  f.inputFeedback={tick,pressedAt,act,status,...(reason?{reason}:{})};
};

// Rules 21 puts the startup queue in the authority. Local play, recorded
// commands and room packets therefore share the same acceptance window.
export function commandFor(f,input,tick) {
  const queue=f.pendingPresses??(f.pendingPresses=[]);
  const controls={...input,act:null};
  const direct=input.act?{...input,pressedAt:tick}:input;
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

// Rules 25. The device queue absorbs a stalled frame. The simulation owns
// a separate four-beat tail so a blocked or missed hand can come back.
export const captureLimit=6;
const taps=new Set(["punch","kick"]);
const upright=new Set(["ready","attack","stun","taunt","dodge","jump"]);
export const beatLabels=f=>f.pendingPresses?.map(e=>e.command.act==="punch"?"P":"K").join("");
export function sequence(m,f,p,input) {
  const queue=f.pendingPresses??(f.pendingPresses=[]);
  const tick=m.tick;
  const tap=taps.has(input.act);
  const direct=input.act?{...input,pressedAt:tick}:input;
  const playing=f.mode==="attack" && f.strikeKey && !f.flight && !f.airFrom;
  const away=p && input.run && (p.x-f.x)*input.x+(p.z-f.z)*input.z<-.35;
  const interrupted=input.guard || away || (input.act && !tap);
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
    abandon("target-changed");
    // A new deliberate mat input can still be made during late recovery.
    return direct;
  }
  const controls={...input,act:null};
  if(queue[0] && queue[0].target!==p.slot)abandon("target-changed");
  while(queue.length && tick>queue[0].until) {
    const old=queue.shift();
    feedback(f,tick,old.command.act,"rejected","expired",old.at);
  }
  if(tap) {
    const accepted=enqueuePress(queue,input,tick,4);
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
    feedback(f,m.tick,next.command.act,"rejected","target-changed",next.at);
    return;
  }
  const recover=move.category==="quick"?4:7;
  const release=Math.min(f.duration,Math.ceil(link*60)+(f.confirmed?0:recover));
  if(f.age<release)return;
  queue.shift();
  return {...next.command,pressedAt:next.at};
}
