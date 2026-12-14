// All clocks below are simulation ticks. The server owns outcomes, clients only sample pictures.
import { actions as matActions } from "./mat-exchange.js";
import { easeInOut } from "./rhythm.js";
import { sampleLooseProps } from "./prop-clearance.js";
import { sampleGait } from "./locomotion.js";

// A room packet may contain an impact that has not happened at the displayed
// tick. Reveal decisions and damage together, then sample the committed path.
function sampleMat(previous,next,t) {
  const nextPlay=next.matPlay,age=t-nextPlay.t;
  const play={...nextPlay};
  const definition=matActions[play.id];
  const hold=play.id==="hair_drag"||play.id==="pull_out";
  if(play.evade>age) {
    delete play.evade;delete play.roll;delete play.escapeEnd;
  }
  play.impacts=(play.impacts??[]).filter(hit=>hit.t<=age);
  const impact=play.impacts.at(-1);
  play.impact=impact?.t;
  play.block=impact?.block;
  if(play.finale>age)delete play.finale;
  if(age<definition.contact)delete play.landed;
  if(play.queuedAt>age || play.queued<age) {
    play.queued=previous.matPlay?.queued;
    if(play.queued<age)play.queued=null;
  }
  // Never disclose a future mounted selection or reversal in an earlier
  // frame, including a packet which spans both the queue and impact.
  const future=play.bridge?.t>age;
  if(future)delete play.bridge;
  const winding=nextPlay.impacts?.find(hit=>hit.queuedAt<=age && age<hit.t);
  if(winding) {
    play.queued=winding.t;
    play.queuedAt=winding.queuedAt;
    play.body=!!winding.body;
  } else if(play.queuedAt>age) {
    play.queuedAt=previous.matPlay?.queuedAt;
    play.body=previous.matPlay?.body;
  }
  if(play.bridge || play.queued<=age)play.queued=null;
  const receiver=next.mode==="grounded";
  const lerp=(a,b,k)=>({x:a.x+(b.x-a.x)*k,z:a.z+(b.z-a.z)*k});
  let position=receiver?play.origin:lerp(play.from,play.arrival,
    easeInOut((age-(hold?0:4))/(definition.contact-(hold?0:4))));
  if(!receiver && play.bridge)position=lerp(play.arrival,play.bridge.end,easeInOut((age-play.bridge.t)/21));
  if(receiver && play.evade)position=lerp(play.origin,play.escapeEnd,easeInOut((age-play.evade)/15));
  const travel=easeInOut((age-definition.contact)/(definition.end-definition.contact-9));
  if(hold && age>=definition.contact)position=receiver?
    lerp(play.origin,play.end,travel):lerp(play.arrival,play.finish,travel);
  if(receiver && play.rise && age>45)position=lerp(position,play.rise,easeInOut((age-45)/(definition.end-45)));
  return {...position,mode:next.mode,action:next.action,target:next.target,
    duration:future || age<definition.contact?definition.end:next.duration,age,matPlay:play,
    ...(play.id==="pull_out"&&receiver?{outside:travel>.42}:{})};
}
const fields = [
  "x",
  "z",
  "angle",
  "hp",
  "stamina",
  "hype",
  "mode",
  "age",
  "duration",
  "action",
  "target",
  "guard",
  "chain",
  "outside",
  "landed",
  "distance",
  "speed",
  "eliminated",
  "hits",
  "kicks",
  "strikeKey",
  "poise",
  "reaction",
  "combo",
  "comeback",
  "throws",
  "falls",
  "blocks",
  "wear",
  "guardContact",
  "fromCarry",
  "airFrom",
  "gripLink",
  "spillLanding",
  "sell","rear","switches","pressSide","feint","launch","rebound","dragSide","wake","hit","cornerLanding","inside","gripSpent","legHit","fabric","rack","stepIn","runTicks","coast","matPlay","matSafeUntil","inputFeedback","gaitPhase","recentStrikes","insideLink","flight","jumpRun","breakout","spring","claspAt","commit","returning","actionStart","haul","vx","vz","afterThrow","tieFinish",
];
const liveFields=[...fields,"releaseMove","wire","missedLift","aerialCatch","crawl","damageMap"];
const transmitted=m=>m.version>=38?liveFields:fields;
function publicField(f,k) {
  const v=f[k];
  if(!v)return v;
  if(k==="commit" || k==="afterThrow" || k==="tieFinish")return true;
  if(k==="wire")return {...v,reply:!!v.reply};
  if(k==="releaseMove") {
    const {start,side,lane,at,escape,answeredAt}=v;
    // The choice is secret until the lift calls it. A defender's wrong
    // guess never goes on the wire, only whether the window has closed.
    return {start,side,lane:at?lane:undefined,at,escape,answeredAt,answer:!!answeredAt};
  }
  return v;
}
export function packFrame(m, since = 0, previousObjects, previousMarks) {
  return {
    t:m.tick,lock:m.lock,
    spots: previousMarks===m.marks && since && !m.events.some(e=>e.n>since && e.mark) ? undefined : m.spots,
    objects: previousObjects === m.objects ? undefined : m.objects,
    marks: previousMarks === m.marks ? undefined : m.marks,
    // The HUD only needs to know a release is booked. Keep the actual
    // buffered direction and modifiers on the authority.
    p: m.players.map((f) => transmitted(m).map(k=>publicField(f,k))),
    houseSpots: m.houseSpots,
    e: m.events.filter((e) => e.n > since),
    pin: m.pin,
    standCount: m.standCount,
    intermission: m.intermission,
    score: m.score,
    broken: m.table.broken,
    brokeAt: m.table.brokeAt,
    result: m.result,
  };
}
export function readFrame(prior, packet) {
  return {
    ...prior,
    tick:packet.t,lock:packet.lock,
    houseSpots: packet.houseSpots,
    objects: packet.objects ?? prior.objects,
    marks: packet.marks ?? prior.marks,
    spots: packet.spots ?? prior.spots,
    players: packet.p.map((row, i) => {
      const p = { ...prior.players[i] };
      transmitted(prior).forEach((k, j) => {
        p[k] = row[j];
      });
      return p;
    }),
    events: [...prior.events, ...packet.e].slice(-24),
    pin: packet.pin,
    standCount: packet.standCount,
    intermission: packet.intermission,
    score: packet.score,
    table: { ...prior.table, broken: packet.broken, brokeAt: packet.brokeAt },
    result: packet.result,
    phase: packet.result ? "result" : "live",
  };
}
export function sampleFrame(a, b, t) {
  if (!a || a.tick >= b.tick || t >= b.tick) return b;
  if (t <= a.tick) return a;
  const k = (t - a.tick) / (b.tick - a.tick);
  const events = b.events.filter(e => e.t <= t);
  const players = a.players.map((f, i) => {
    const next = b.players[i],
      p = { ...f };
    if (f.outside !== next.outside && f.mode !== "ring-out" && f.mode !== "ring-in" && f.action!=="pull_out") return p;
    const transition=b.version>=30 && next.mode==="attack" && next.actionStart>a.tick;
    if (!transition && f.mode==="attack" && next.action===f.action && !f.stepIn && next.stepIn)
      p.stepIn = next.stepIn;
    if (f.launch && next.launch) p.launch = { ...f.launch, age: f.launch.age + (next.launch.age-f.launch.age)*k };
    for (const key of ["x", "z", "distance", "speed"])
      p[key] += (next[key] - f[key]) * k;
    if(!transition && b.version>=29 && next.stepIn?.drive && f.mode==="attack" && f.action===next.action) {
      const drive=next.stepIn.drive;
      if(t>=drive.t) {
        p.stepIn=next.stepIn;
        if(drive.t>a.tick)p.stamina=next.stamina;
      } else if(!f.stepIn)p.stepIn={angle:next.stepIn.angle,travel:next.stepIn.travel};
    }
    if(b.version>=21)p.gaitPhase=sampleGait(f.gaitPhase,next.gaitPhase,k);
    if(b.version>=32 && Number.isFinite(f.gaitPhase) && Number.isFinite(next.gaitPhase)) {
      const delta=((next.gaitPhase-f.gaitPhase+1.5)%1)-.5;
      p.gaitPhase=(f.gaitPhase+delta*k+1)%1;
      if(f.mode===next.mode && next.mode==="ready")for(const key of ["vx","vz"])
        p[key]=(f[key]??0)*(1-k)+(next[key]??0)*k;
    }
    const turn = next.angle - f.angle;
    p.angle += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
    p.age =
      !transition && f.mode === next.mode && f.action === next.action
        ? f.age + (next.age - f.age) * k
        : Math.min(f.duration || Infinity, f.age + t - a.tick);
    // The room can deliver several ticks together. The pose, recoil and
    // effect must all start on the event tick inside the packet interval.
    if (b.tick - a.tick > 1 && b.version >= 9) {
      if(transition && t>=next.actionStart) {
        Object.assign(p,{mode:"attack",action:next.action,actionStart:next.actionStart,
          age:t-next.actionStart,target:next.target,duration:next.duration,stepIn:next.stepIn,
          strikeKey:next.strikeKey,hit:false,guard:next.guard,flight:next.flight,airFrom:next.airFrom,
          spring:next.spring,feint:next.feint,returning:next.returning,inside:null});
      }
      if(!transition && b.version>=21 && f.mode!==next.mode &&
          ["attack","jump","grip","held","dodge","perched"].includes(next.mode)) {
        const boundary=b.tick-next.age;
        if(boundary>a.tick && boundary<=t)Object.assign(p,{
          mode:next.mode,age:t-boundary,action:next.action,target:next.target,
          duration:next.duration,guard:next.guard,stepIn:next.stepIn,
          strikeKey:next.strikeKey,gripLink:next.gripLink,airFrom:next.airFrom,flight:next.flight,jumpRun:next.jumpRun,spring:next.spring,
          inside:next.inside,rear:next.rear,landed:next.landed,
        });
      }
      if(b.version>=29 && p.stepIn?.drive?.t>t)
        p.stepIn={angle:p.stepIn.angle,travel:p.stepIn.travel};
      if(b.version>=29 && (next.mode==="throw" || next.mode==="thrown") &&
         (b.version>=38 || next.action?.startsWith("signature_") || b.version>=31 && b.events.some(e=>
           e.aerialCatch && e.t>a.tick && (e.slot===i || e.target===i))) && next.mode!==f.mode) {
        // The receiver may already have advanced once on the lift tick.
        // Use the owner's clock for both poses, irrespective of seat order.
        const owner=next.mode==="throw"?next:b.players[next.target];
        const boundary=b.tick-owner.age;
        if(boundary>a.tick && boundary<=t)Object.assign(p,{mode:next.mode,age:next.age-(b.tick-t),
          action:next.action,target:next.target,duration:next.duration,stepIn:null,hit:next.hit,...(b.version>=31?{flight:null,strikeKey:null}:{})});
      }
      if(b.version>=38) {
        if(next.damageMap?.t<=t)p.damageMap=next.damageMap;
        if(next.crawl && next.crawl.t<=t && p.mode==="down") {
          const last=f.crawl??{phase:0,weight:0};
          p.crawl={...next.crawl,phase:last.phase+(next.crawl.phase-last.phase)*k,
            weight:last.weight+(next.crawl.weight-last.weight)*k};
        } else if(p.mode!=="down")p.crawl=null;
        if(next.wire?.t<=t)p.wire={...next.wire,reply:f.wire?.t===next.wire.t && !!f.wire.reply};
        else if(p.mode!=="stun")p.wire=null;
        if(["throw","thrown"].includes(p.mode)) {
          p.aerialCatch=next.aerialCatch;
          const r=next.releaseMove;
          if(r?.at && t>=r.start+r.at) {
            const answered=r.answeredAt && t>=r.start+r.answeredAt;
            p.releaseMove={...r,answer:!!answered,answeredAt:answered?r.answeredAt:undefined,
              escape:r.start+r.escape<=t?r.escape:undefined};
          }
        } else p.releaseMove=p.aerialCatch=null;
      }
      if(b.version>=24 && next.breakout?.last<=t)p.breakout=next.breakout;
      if(b.version>=21 && next.inputFeedback?.tick<=t)p.inputFeedback=next.inputFeedback;
      // When the release falls between two room snapshots, change both
      // poses together on its simulation tick. A frozen carrier alongside
      // a rotating receiver causes a pop when the next packet arrives.
      if (b.version>=17 && (next.rack || f.rack) && f.mode!==next.mode) {
        const boundary=b.tick-next.age;
        if(boundary>a.tick && boundary<=t) {
          Object.assign(p,{mode:next.mode,age:t-boundary,action:next.action,target:next.target,
            duration:next.duration,fromCarry:next.fromCarry,rack:next.rack,rear:next.rear,
            landed:next.landed,guard:next.guard,spillLanding:next.spillLanding});
        }
      }
      if(next.matPlay && next.matPlay.t<=t)Object.assign(p,sampleMat(f,next,t));
      else if(f.matPlay && !next.matPlay && f.mode!==next.mode) {
        const boundary=b.tick-next.age;
        if(boundary>a.tick && boundary<=t)Object.assign(p,{
          mode:next.mode,age:t-boundary,action:next.action,target:next.target,
          duration:next.duration,matPlay:null,landed:next.landed,outside:next.outside,
        });
      }
      const contact = events.findLast(e => e.t > a.tick &&
        (e.outcome === "hit" || e.outcome === "block") &&
        (e.attacker === i || e.defender === i));
      if(b.version>=23 && next.inside && next.inside.t<=t && next.inside.t>a.tick)
        p.inside={...next.inside,outcome:undefined};
      if(contact?.attacker===i && contact.outcome==="hit")p.hits=next.hits;
      if(contact?.defender===i && contact.outcome==="block")p.blocks=next.blocks;
      if(next.falls>f.falls && next.mode==="down" && b.tick-next.age<=t)p.falls=next.falls;
      if (contact?.attacker === i && p.mode === "attack" && contact.move === p.action &&
          (!transition || t<next.actionStart || contact.t>=next.actionStart))
        p.hit = true;
      if (contact?.attacker === i && f.inside && contact.move === f.inside.id)
        p.inside = {...f.inside, outcome:contact.outcome};
      if (contact?.defender === i) {
        p.hp = next.hp;
        p.wear = next.wear;
        p.fabric = next.fabric;
        p.legHit = next.legHit;
        if (contact.outcome === "block" && next.guardContact?.t === contact.t) {
          p.guardContact = next.guardContact;
          p.guard = true;
        } else if (next.reaction?.t === contact.t) {
          p.reaction = next.reaction;
          if (next.mode === "stun" || next.mode === "down")
            Object.assign(p, {mode:next.mode, age:Math.max(0,next.age - (b.tick-t)),
              action:next.action, target:next.target, guard:false, duration:next.duration});
        }
      }
    }
    return p;
  });
  const pin = a.pin && b.pin && a.pin.attacker === b.pin.attacker
    ? { ...a.pin, age: a.pin.age + (b.pin.age - a.pin.age) * k,
        ...(a.pin.path ? { entry: a.pin.entry + (b.pin.entry - a.pin.entry) * k } : {}) }
    : a.pin;
  const visitor = a.visitor && b.visitor && !a.visitor.outcome ?
    {...a.visitor,x:a.visitor.x+(b.visitor.x-a.visitor.x)*k,z:a.visitor.z+(b.visitor.z-a.visitor.z)*k} : a.visitor;
  const table = b.version>=12 && b.table?.brokeAt<=t ? b.table : a.table;
  let objects=b.version>=22?sampleLooseProps(a.objects,b.objects,k):a.objects;
  if(b.version>=30 && objects && b.objects && objects!==b.objects) {
    for(const [i,next] of b.objects.entries()) {
      const old=objects[i];
      if(!old || old.kind!==next.kind || old===next)continue;
      const boundary=next.settled??next.brokenAt??(next.owner!=null?next.pickupAt:next.flight?.t);
      if(boundary>a.tick && boundary<=t) {
        if(objects===a.objects)objects=objects.slice();
        objects[i]=next;
      }
    }
  }
  return { ...a, pin, visitor, table, objects, tick: t, players, events };
}
const ranks = {parry:2,"ankle-fall":4,submission:7,pressure:3,switch:2,
  "dive-hit": 6,
  "gear-hit": 3,
  "chain-slam": 4,
  "gear-break": 4,
  spill: 6,
  "team-finish": 7,
  "pin-save": 5,
  "near-fall": 5,
  "rope-save": 5,
  punch: 1,
  kick: 2,
  throw: 4,
  "pad-crash": 5,
  "corner-hit": 5,
  signature: 6,
  break: 7,
};
const highlightRank=e=>e.pressure===3 || e.move==="bridge_escape"?5:e.riposte?4:ranks[e.type];
export class Highlight {
  constructor() {
    this.history = [];
    this.best = null;
    this.seen = 0;
  }
  record(m) {
    if (
      !m ||
      (m.version<38 && m.tick % 3 &&
        m.phase !== "result" &&
        this.seen === (m.events.at(-1)?.n ?? 0))
    )
      return;
    if (this.history.at(-1)?.tick === m.tick) return;
    const snap = {
      tick:m.tick,version:m.version,visitor:m.visitor,lock:m.lock?{...m.lock}:null,pin:m.pin?{...m.pin}:null,
      options: m.options,
      houseSpots: m.houseSpots,
      objects: m.objects,
      marks: m.marks,
      spots: m.spots,
      players: m.players.map((f) => {
        const p = { id: f.id, slot: f.slot, stats: f.stats, design: f.design };
        for (const k of transmitted(m)) p[k] = f[k];
        if(m.version>=38){
          // Do not carry future damage or release decisions back through a seek.
          for(const k of ["releaseMove","crawl","wire","wear","guardContact","inside","reaction"])
            if(f[k] && typeof f[k]==="object")p[k]=Array.isArray(f[k])?[...f[k]]:{...f[k]};
        }
        return p;
      }),
      table: { ...m.table },
      events: [...m.events],
    };
    this.history.push(snap);
    while (this.history.length > 1 && this.history[0].tick < m.tick - 116)
      this.history.shift();
    for (const e of m.events) {
      if (e.n <= this.seen) continue;
      this.seen = e.n;
      if (
        !highlightRank(e) ||
        (this.best && highlightRank(e) < highlightRank(this.best.event))
      )
        continue;
      this.best = {
        event: e,
        frames: this.history.filter((frame) => frame.tick >= e.t - 80),
      };
    }
    if (
      this.best &&
      m.tick <= this.best.event.t + 30 &&
      this.best.frames.at(-1) !== snap
    )
      this.best.frames.push(snap);
  }
  at(tick) {
    const frames = this.best.frames,
      next = frames.findIndex((f) => f.tick >= tick);
    if (next <= 0) return next === 0 ? frames[0] : frames.at(-1);
    return sampleFrame(frames[next - 1], frames[next], tick);
  }
}
