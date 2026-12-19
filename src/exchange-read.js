// src/exchange-read.js
import { historicalAuthorityRevision } from "./archive/revisions.js";
import { observeDecisions as observeRules30 } from "./legacy/rules30/src/exchange-read.js";
import { observeDecisions as observeRules31 } from "./legacy/rules31/src/exchange-read.js";
import { observeDecisions as observeRules32 } from "./legacy/rules32/src/exchange-read.js";
import { observeDecisions as observeRules33 } from "./legacy/rules33/src/exchange-read.js";
import { observeDecisions as observeRules34 } from "./legacy/rules34/src/exchange-read.js";
import { observeDecisions as observeRules35 } from "./legacy/rules35/src/exchange-read.js";
import { observeDecisions as observeRules36 } from "./legacy/rules36/src/exchange-read.js";
import { observeDecisions as observeRules37 } from "./legacy/rules37/src/exchange-read.js";
import { observeDecisions as observeRules38 } from "./legacy/rules38/src/exchange-read.js";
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
  if (match.version === 30) return observeRules30(match);
  if (match.version === 31) return observeRules31(match);
  if (match.version === 32) return observeRules32(match);
  if (match.version === 33) return observeRules33(match);
  if (match.version === 34) return observeRules34(match);
  if (match.version === 35) return observeRules35(match);
  if (match.version === 36) return observeRules36(match);
  if (match.version === 37) return observeRules37(match);
  if (historicalAuthorityRevision(match.version) === 38) return observeRules38(match);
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
    ...(m.version>=31 && raw.pressId!=null?{pressId:raw.pressId}:{}),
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
    // Several queued presses can settle together. Read their individual
    // receipts so the debug trace cannot erase a cancellation or a start.
    const results=m.version>=31?(f.inputReceipts??[]):[f.inputFeedback];
    for(const result of results)if(result?.tick===m.tick) {
      const row=log.findLast(r=>r.seat===f.slot &&
        (m.version>=31 && r.pressId!=null?r.pressId===result.pressId:r.tick===result.pressedAt));
      // A pursuit is an accepted amendment to its original strike. Keep that
      // distinction in the trace while its press receipt remains terminal.
      if(row)Object.assign(row,{status:result.status==="started" && result.reason==="pursuit"?
          "committed":result.status,reason:result.reason,move:result.move,
        resolved:m.tick,recovery:f.duration-f.age,
        ...(m.version>=31?{pressId:result.pressId,actionInstance:result.actionInstance}:{}),
      });
    }
    for(const row of log) {
      if(row.seat!==f.slot)continue;
      if(!row.status && row.tick===m.tick && f.breakout?.last===m.tick)
        Object.assign(row,{status:"credited",resolved:m.tick});
      const pending=f.pendingPresses?.some(e=>e.at===row.tick) ||
        f.rideInputs?.some(e=>e.pressedAt===row.tick) ||
        [f.buffer,f.commit,f.groundPress,f.inside?.next,f.turnStart?.release,f.afterThrow,f.tieFinish,f.wire?.reply].some(e=>e?.pressedAt===row.tick);
      if(m.version>=31 && !row.status && pending)row.status="queued";
      if(!row.status && row.tick===m.tick && !pending) {
        const event=m.events.findLast(e=>e.t===m.tick && e.slot===f.slot);
        const started=f.mode!==row.mode || event;
        Object.assign(row,{status:started?"resolved":"ignored",resolved:m.tick,
          reason:event?.type??(started?f.mode:"no-legal-transition")});
      }
      if(row.status==="queued" && !pending && row.tick<m.tick)
        Object.assign(row,{status:"cancelled",resolved:m.tick,reason:"superseded-or-interrupted"});
      if(row.status==="started" && row.move && row.done==null &&
          (m.version>=31 && row.actionInstance!=null?row.actionInstance!==f.actionInstance:
            f.action!==row.move && (m.version<31 || f.inside?.id!==row.move)))row.done=m.tick;
    }
    const contact=m.events.findLast(e=>e.t===m.tick && e.attacker===f.slot && e.outcome);
    if(contact) {
      const row=log.findLast(r=>r.seat===f.slot && r.move===contact.move && !r.outcome);
      if(row)Object.assign(row,{impact:m.tick,outcome:contact.outcome});
    }
  }
}
