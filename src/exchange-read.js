// src/exchange-read.js
// A short memory of observed play, local to each seat. Likelihoods are
// hand-tuned, not learned from player accounts or other matches.
const unit=x=>Math.max(0,Math.min(1,x));
export function readApproach(m,f,p,cmd) {
  if(!p || f.outside!==p.outside || f.eliminated || f.mode==="down" || p.mode==="down") {
    if(f.read)f.read=null;
    return;
  }
  const x=p.x-f.x,z=p.z-f.z,d=Math.max(.001,Math.hypot(x,z));
  const r=f.read?.slot===p.slot?f.read:(f.read={slot:p.slot,rush:.25,shell:.25,
    back:0,pace:0,turn:0,axis:0,last:-60});
  const drive=(cmd.x*x+cmd.z*z)/d;
  const across=(cmd.x*z-cmd.z*x)/d;
  const speed=(f.vx*x+f.vz*z)/d;
  r.back=Math.max(r.back*.975,unit(-speed/3.3),unit(-drive)*.8);
  r.turn=.85*r.turn+.15*Math.abs(across-r.axis);
  r.axis=across;
  if(cmd.act==="punch" || cmd.act==="kick") {
    r.pace=.62*r.pace+.38*unit(1-(m.tick-r.last)/19);
    r.last=m.tick;
  }
  if(m.tick%5 && !cmd.act)return;
  // Two independent binary filters. Mix toward the prior before every
  // observation so a fighter changing tempo can reverse the inference.
  const update=(old,ratio)=>{
    const prior=.77*old+.23*.25;
    return prior*ratio/(1-prior+prior*ratio);
  };
  r.rush=update(r.rush,(speed>2.5 || (drive>.58 && cmd.run))?2.1+2.8*r.back:
    drive<-.25?.37:speed>1.4?1.34:.72);
  r.shell=update(r.shell,p.guard?3.1:p.mode==="attack"?.39:.82);
}

// Opt-in debugging only. No trace is serialized into a match, room or tape.
const traces=new WeakMap();
export function observeDecisions(match) {
  const log=[];
  traces.set(match,log);
  return log;
}
export function recordDecision(m,f,p,raw,command) {
  const trace=traces.get(m);
  if(!trace || !raw.act)return;
  if(trace.length===120)trace.shift();
  trace.push({tick:m.tick,seat:f.slot,act:raw.act,command:command.act,mode:f.mode,
    target:p?.slot,range:p?Math.hypot(f.x-p.x,f.z-p.z):null,angle:f.angle,
    x:raw.x,z:raw.z,run:raw.run,guard:raw.guard,speed:f.speed,stamina:f.stamina,
    rush:f.read?.rush,shell:f.read?.shell});
}
export function settleDecisions(m) {
  const log=traces.get(m);
  if(!log)return;
  for(const f of m.players) {
    const result=f.inputFeedback;
    if(result?.tick===m.tick) {
      const row=log.findLast(r=>r.seat===f.slot && r.tick===result.pressedAt);
      if(row)Object.assign(row,{status:result.status,reason:result.reason,move:result.move,
        resolved:m.tick,recovery:f.duration-f.age});
    }
    const contact=m.events.findLast(e=>e.t===m.tick && e.attacker===f.slot && e.outcome);
    if(contact) {
      const row=log.findLast(r=>r.seat===f.slot && r.move===contact.move && !r.outcome);
      if(row)Object.assign(row,{impact:m.tick,outcome:contact.outcome});
    }
  }
}
