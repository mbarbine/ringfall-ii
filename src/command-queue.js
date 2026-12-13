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
