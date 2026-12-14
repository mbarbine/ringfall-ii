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
      const pending=(m.version>=30 && f.tieQueue?.some(e=>e.pressedAt===row.tick)) ||
        f.pendingPresses?.some(e=>e.at===row.tick) ||
        [f.buffer,f.commit,f.groundPress,f.inside?.next,f.turnStart?.release,f.afterThrow,f.tieFinish].some(e=>e?.pressedAt===row.tick);
      if(m.version>=30 && !row.status && pending)row.status="queued";
      if(!row.status && row.tick===m.tick && !pending) {
        const event=m.events.findLast(e=>e.t===m.tick && e.slot===f.slot);
        const started=f.mode!==row.mode || event;
        Object.assign(row,{status:started?"resolved":"ignored",resolved:m.tick,
          reason:event?.type??(started?f.mode:"no-legal-transition")});
      }
      if(row.status==="queued" && !pending && row.tick<m.tick)
        Object.assign(row,{status:"cancelled",resolved:m.tick,reason:"superseded-or-interrupted"});
      if(row.status==="started" && row.move && row.done==null && f.action!==row.move && (m.version<30 || f.inside?.id!==row.move))row.done=m.tick;
    }
    const contact=m.events.findLast(e=>e.t===m.tick && e.attacker===f.slot && e.outcome);
    if(contact) {
      const row=log.findLast(r=>r.seat===f.slot && r.move===contact.move && !r.outcome);
      if(row)Object.assign(row,{impact:m.tick,outcome:contact.outcome});
    }
  }
}

// Sample only the opponent's visible motion and confirmed state from the
// previous tick. Mixing back toward the prior lets a change of pace matter.
const posterior=(old,likelihood)=>{
  const prior=.8*old+.2*.25;
  return prior*likelihood/(1-prior+prior*likelihood);
};
export function observeRival(m,f,p) {
  if(!p || f.outside!==p.outside || f.eliminated || p.eliminated) {
    delete f.rival;
    return;
  }
  const r=f.rival?.slot===p.slot?f.rival:
    (f.rival={slot:p.slot,rush:.25,retreat:.25,shell:.25,pace:.25,last:-100});
  const d=Math.max(.001,Math.hypot(p.x-f.x,p.z-f.z));
  const closing=((f.x-p.x)*p.vx+(f.z-p.z)*p.vz)/d;
  if(closing<-1.6)r.back=m.tick;
  const attack=p.mode==="attack" && p.actionStart!=null && p.actionStart!==r.last;
  const rapid=attack && p.actionStart-r.last<35;
  if(attack)r.last=p.actionStart;
  r.rush=posterior(r.rush,closing>2.2?(m.tick-r.back<72?4:2.25):closing<0?.38:.81);
  r.retreat=posterior(r.retreat,closing<-1.2?2.8:closing>1?.36:.79);
  r.shell=posterior(r.shell,p.guard?3.25:p.mode==="attack"?.42:.8);
  r.pace=posterior(r.pace,rapid?4.6:attack?1.42:m.tick-r.last<32?1:.75);
}

// An intentional direction may claim another nearby legal opponent. Never
// steer a committed strike, save, throw or bottom position onto a third body.
export function focusRival(m,f,cmd,nearest) {
  if(!nearest || f.mode!=="ready" || m.players.length<3 || cmd.guard || cmd.run ||
      !["punch","kick","grapple"].includes(cmd.act))return nearest;
  const length=Math.hypot(cmd.x,cmd.z);
  let pick=nearest,best=Infinity;
  for(const p of m.players) {
    if(p===f || p.eliminated || p.outside!==f.outside ||
       (m.options.mode==="tag" && p.slot%2===f.slot%2) ||
       !["ready","attack","taunt","stun"].includes(p.mode))continue;
    const dx=p.x-f.x,dz=p.z-f.z,d=Math.hypot(dx,dz);
    if(d>(cmd.act==="grapple"?1.4:1.85) || d<.001)continue;
    const steer=length>=.48?(cmd.x*dx+cmd.z*dz)/(d*length):0;
    const recent=f.focus?.slot===p.slot && m.tick-f.focus.tick<46;
    const score=d-.66*steer-(recent?.14:0);
    if(score<best){best=score;pick=p;}
  }
  if(best===Infinity || (!["ready","attack","taunt","stun"].includes(nearest.mode) && length<.48))
    return nearest;
  f.focus={slot:pick.slot,tick:m.tick};
  return pick;
}
