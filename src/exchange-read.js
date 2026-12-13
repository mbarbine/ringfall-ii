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
  trace.push({seq:(trace.at(-1)?.seq??0)+1,stance:f.rear?"rear":f.guard?"guard":f.mode,
    pressure:f.poise,prior:f.action,queue:f.pendingPresses?.length??0,
    age:f.age,options:[],tick:m.tick,seat:f.slot,act:raw.act,command:command.act,mode:f.mode,
    target:p?.slot,range:p?Math.hypot(f.x-p.x,f.z-p.z):null,angle:f.angle,
    x:raw.x,z:raw.z,run:raw.run,guard:raw.guard,speed:f.speed,stamina:f.stamina,
    rush:f.read?.rush,shell:f.read?.shell});
}
export function candidate(m,f,id,bid,pressedAt) {
  const log=traces.get(m);
  if(!log)return;
  // A burst can contain several still-pending commands. The authority
  // keeps the original press tick even when the oldest one starts later.
  const row=log.findLast(r=>r.seat===f.slot && (pressedAt==null || r.tick===pressedAt) &&
    (!r.status || r.status==="queued"));
  if(row && row.options.length<128)row.options.push({id,bid});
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
    for(const row of log) {
      if(row.seat!==f.slot)continue;
      if(!row.status && row.tick===m.tick && f.breakout?.last===m.tick)
        Object.assign(row,{status:"credited",resolved:m.tick});
      const pending=f.pendingPresses?.some(e=>e.at===row.tick) ||
        [f.buffer,f.commit,f.inside?.next,f.turnStart?.release].some(e=>e?.pressedAt===row.tick);
      if(!row.status && row.tick===m.tick && !pending) {
        const event=m.events.findLast(e=>e.t===m.tick && e.slot===f.slot);
        const started=f.mode!==row.mode || event;
        Object.assign(row,{status:started?"resolved":"ignored",resolved:m.tick,
          reason:event?.type??(started?f.mode:"no-legal-transition")});
      }
      if(row.status==="queued" && !pending && row.tick<m.tick)
        Object.assign(row,{status:"cancelled",resolved:m.tick,reason:"superseded-or-interrupted"});
      if(row.status==="started" && row.move && row.done==null && f.action!==row.move)row.done=m.tick;
    }
    const contact=m.events.findLast(e=>e.t===m.tick && e.attacker===f.slot && e.outcome);
    if(contact) {
      const row=log.findLast(r=>r.seat===f.slot && r.move===contact.move && !r.outcome);
      if(row)Object.assign(row,{impact:m.tick,outcome:contact.outcome});
    }
  }
}
