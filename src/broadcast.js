import {createHistoryCache} from "./replay-history-cache.js";
import {expandRoomRows,sparseRoomRows} from "./room-rows.js";
// All clocks below are simulation ticks. The server owns outcomes, clients only sample pictures.
import * as rules30 from "./legacy/rules30/src/broadcast.js";
import * as rules31 from "./legacy/rules31/src/broadcast.js";
import * as rules32 from "./legacy/rules32/src/broadcast.js";
import * as rules33 from "./legacy/rules33/src/broadcast.js";
import * as rules34 from "./legacy/rules34/src/broadcast.js";
import * as rules35 from "./legacy/rules35/src/broadcast.js";
import * as rules36 from "./legacy/rules36/src/broadcast.js";
import * as rules37 from "./legacy/rules37/src/broadcast.js";
import * as rules38 from "./legacy/rules38/src/broadcast.js";
import { actions as matActions } from "./mat-exchange.js";
import { easeInOut } from "./rhythm.js";
import { sampleLooseProps } from "./prop-clearance.js";
import { sampleGait } from "./locomotion.js";
import { sampleObjectFrames } from "./object-combat.js";
import { staminaCap } from "./kinetic-recovery.js";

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
  "sell","rear","switches","pressSide","feint","launch","rebound","dragSide","wake","hit","cornerLanding","inside","gripSpent","legHit","fabric","rack","stepIn","runTicks","coast","matPlay","matSafeUntil","inputFeedback","gaitPhase","recentStrikes","insideLink","flight","jumpRun","breakout","spring","claspAt","commit","returning",
  // Append wire fields so older replay rows retain their original indices.
  "actionInstance","actionStartedAt","actionPressId","actionTransitions",
  "inputReceipts","inputReceiptSeq","objectMove",
  "actionStart","haul","vx","vz",
  "afterThrow","tieFinish","releaseMove","missedLift","wire","cornerStyle","aerialCatch",
  "crawl","damageMap","perchReach","jumpMotion","kineticBrake","landingMotion","attackEntry","climb","dropHeight",
];

// Ordinary frames retain the established 91-field row. A missing tail
// clears support state on the first frame after landing.
const groundFields=fields.slice(0,-2);
const wireIndex=Object.fromEntries(fields.map((key,i)=>[key,i]));
const finitePoseFields=["x","z","angle","hp","stamina","age"];
// Guard the live compact decoder before a packet can replace its previous
// interpolation base. Historical readers and replay projections are separate.
export function validRoomPose(row,full,slot,tick){
  if(full?row?.slot!==slot:!Array.isArray(row)||(row.length!==groundFields.length&&row.length!==fields.length))return false;
  const get=key=>row[full?key:wireIndex[key]];
  for(const key of finitePoseFields)if(!Number.isFinite(get(key)))return false;
  if(typeof get("mode")!=="string"||!Number.isSafeInteger(get("actionInstance"))||get("actionInstance")<0)return false;
  const transitions=get("actionTransitions"),receipts=get("inputReceipts");
  const dated=r=>Number.isSafeInteger(r?.tick)&&r.tick>=0&&r.tick<=tick;
  return Array.isArray(transitions)&&transitions.length<=8&&transitions.every(dated)&&
    Array.isArray(receipts)&&receipts.length<=16&&receipts.every(r=>dated(r)&&Number.isSafeInteger(r.seq)&&r.seq>0);
}
const poseFields = ["mode","action","target","duration","guard","hit","strikeKey","chain",
  "stepIn","gripLink","airFrom","flight","jumpRun","spring","inside","rear","kicks","switches",
  "turnStart","takeoff","pressSide","dragSide","guardContact","reaction","returning",
  "landed","fromCarry","rack","spillLanding","matPlay","objectMove","wake","claspAt","commit",
  "actionInstance","actionStartedAt","actionPressId","actionStart","haul","vx","vz",
  "afterThrow","tieFinish","releaseMove","missedLift","wire","cornerStyle","aerialCatch","perchReach","cornerLanding","jumpMotion","kineticBrake","landingMotion","attackEntry","climb","dropHeight"];

// Action identity is independent of move name. Two consecutive jabs are two
// motions; blending their ages can erase the second punch or run time backward.
export function sampleAction(previous, next, fromTick, tick, toTick) {
  const result = {};
  const transitions = (next.actionTransitions ?? []).filter(event => {
    const at=event.tick??event.t;
    if(!Number.isFinite(at) || at>tick)return false;
    if(at!==fromTick)return at>fromTick;
    // A focus or lease cancellation may amend the last transmitted tick.
    // Only replay that boundary when it actually withdrew an active cue.
    const pose=event.pose??event;
    return pose.actionInstance===previous.actionInstance && (
      previous.commit && previous.actionTransitions?.at(-1)?.commit && !pose.commit ||
      previous.releaseMove?.pending && !pose.releaseMove?.pending ||
      previous.haul && !pose.haul || previous.wire?.reply && !pose.wire?.reply);
  });
  const latest = transitions.at(-1);
  const changed = previous.actionInstance !== next.actionInstance;
  const boundary = next.actionStartedAt ?? toTick - next.age;
  const snapshot = latest ?? (changed && boundary > fromTick && boundary <= tick ? next : null);
  if (snapshot) {
    const pose = snapshot.pose ?? snapshot;
    for (const key of poseFields) result[key] = pose[key];
    const started = pose.actionStartedAt ?? snapshot.tick ?? snapshot.t ?? boundary;
    result.age = Math.max(0, tick - started);
  } else if (changed) {
    result.age = Math.min(previous.duration || Infinity, previous.age + tick - fromTick);
  } else {
    result.age = previous.age + (next.age - previous.age) *
      (tick - fromTick) / (toTick - fromTick);
  }
  return result;
}
function publicPressOwner(play) {
  if(!play?.press)return play;
  const {press,...visible}=play;
  return visible;
}

// Release cues become visible when the lift calls them. A buffered lane and
// a defender's unsuccessful guess belong only to the match authority.
function publicRelease(play, ownLane=false) {
  if(!play)return play;
  if(play.pending && !ownLane)return undefined;
  const {start,side,lane,at,escape,answeredAt}=play;
  return {start,side,lane:at || ownLane?lane:undefined,at,escape,answeredAt,answer:!!answeredAt,
    ...(ownLane && play.pending?{pending:true}:{})};
}

// A release acknowledgment confirms a press without publishing its lane or
// the defender's guess. The owning seat alone retains its command feedback.
function publicInput(receipt, own=false) {
  if(!receipt || own)return receipt;
  const privateChoice=["release-choice","breakfall-choice","choice-locked",
    "no-release-choice","not-open","guarded"].includes(receipt.reason) ||
    receipt.move==="sling" || receipt.move==="drive" || receipt.status==="queued";
  if(!privateChoice && !receipt.beats)return receipt;
  const {act,move,beats,...visible}=receipt;
  return privateChoice?visible:{...visible,act,move};
}

function withoutChoice(value,key) {
  if(!value?.[key])return value;
  const visible={...value};delete visible[key];
  return visible;
}

function publicTransition(event, own=false) {
  const pose=event.pose??event;
  if(!pose.matPlay?.press && !pose.rack?.press && !pose.commit && !pose.afterThrow && !pose.tieFinish && !pose.wire && !pose.releaseMove && !pose.turnStart?.release && !pose.inside?.next)return event;
  const visible={...pose,
    ...(pose.matPlay?.press?{matPlay:publicPressOwner(pose.matPlay)}:{}),
    ...(pose.rack?.press?{rack:publicPressOwner(pose.rack)}:{}),
    // A pending lift dates the grip commitment even when the pose history
    // omits the original command. The coach also needs its acquisition tick.
    ...(pose.commit || pose.mode==="grip" && pose.releaseMove?.pending?{commit:true}:{}),
    ...(pose.mode==="grip" && pose.claspAt==null?{claspAt:pose.actionStartedAt}:{}),
    ...(pose.afterThrow?{afterThrow:true}:{}),
    ...(pose.tieFinish?{tieFinish:true}:{}),
    ...(pose.releaseMove?{releaseMove:publicRelease(pose.releaseMove,
      own && ["grip","throw"].includes(pose.mode))}:{}),
    ...(pose.turnStart?.release?{turnStart:withoutChoice(pose.turnStart,"release")}:{}),
    ...(pose.inside?.next?{inside:withoutChoice(pose.inside,"next")}:{}),
    ...(pose.wire?{wire:publicWire(pose.wire)}:{})};
  return event.pose?{...event,pose:visible}:visible;
}

function frameField(f,key,sinceTick,viewer,sentHistory) {
  const own=Number.isInteger(viewer) && viewer===f.slot;
  if(["commit","afterThrow","tieFinish"].includes(key) && f[key])return true;
  if(key==="wire")return publicWire(f.wire);
  if(key==="releaseMove")return publicRelease(f.releaseMove,own && ["grip","throw"].includes(f.mode));
  if(key==="inside")return withoutChoice(f.inside,"next");
  if(key==="inputFeedback")return publicInput(f.inputFeedback,own);
  if(key==="matPlay" || key==="rack")return publicPressOwner(f[key]);
  if(key!=="actionTransitions" && key!=="inputReceipts")return f[key];
  // Socket messages can add receipts or replace poses on an already sent
  // tick. Live rooms retain the immutable rows, replay callers use ticks.
  const events=sentHistory?f[key]?.filter(event=>!sentHistory.has(event)):
    Number.isFinite(sinceTick)?f[key]?.filter(event=>(event.tick??event.t)>sinceTick ||
    key==="actionTransitions" && (event.pose??event).stepIn?.drive?.t>sinceTick):f[key];
  return key==="actionTransitions"?events?.map(event=>publicTransition(event,own)):
    events?.map(receipt=>publicInput(receipt,own));
}

function publicWire(wire) {
  if(!wire)return wire;
  const {press,command,cmd,replyCommand,...visible}=wire;
  return {...visible,...(wire.reply?{reply:true}:{})};
}

// A room reveals an earned boost, never its pending draw or frozen reserve.
function publicAdrenaline(value) {
  if(!value)return undefined;
  if(!value.used)return {used:false};
  const {slot,startTick,endTick}=value;
  return {used:true,slot,startTick,endTick};
}
function sampledAdrenaline(previous,next,tick) {
  const record=next?.used && next.startTick<=tick?next:previous;
  return publicAdrenaline(record);
}
function sampleAdrenalineReserve(player,next,record,fromTick,tick) {
  if(!record?.used || record.slot!==player.slot || tick<record.startTick)return;
  if(tick<record.endTick)player.stamina=staminaCap(player);
  else if(fromTick<record.endTick)player.stamina=next.stamina;
}

const matchFields=["version","options","tick","phase","score","events","serial","pin",
  "standCount","progress","result","table","limit","lock","objects","marks","spots",
  "houseSpots","race","intermission","visitor"];
const playerFields=["id","design","stats","slot","rules"];
const frameViewer=(m,viewer)=>Number.isInteger(viewer) && viewer>=0 && viewer<m.players.length?viewer:null;

// Full snapshots bootstrap identity and scenery, but never bypass the same
// player projection used by compact frames. Historical protocols stay exact.
export function publicFrame(m,viewer) {
  if(!m || m.version<39)return m;
  const seat=frameViewer(m,viewer),visible={};
  for(const key of matchFields)if(Object.hasOwn(m,key))visible[key]=m[key];
  if(Object.hasOwn(m,"adrenaline"))visible.adrenaline=publicAdrenaline(m.adrenaline);
  visible.viewer=seat;
  visible.players=m.players.map(f=>{
    const player={};
    for(const key of playerFields)if(Object.hasOwn(f,key))player[key]=f[key];
    for(const key of fields)player[key]=frameField(f,key,undefined,seat);
    return player;
  });
  return visible;
}

function packPlayer(f,version,sinceTick,viewer,sentHistory) {
  const keys=f.climb||f.dropHeight!=null?fields:groundFields;
  return keys.map(k=>version>=39?frameField(f,k,sinceTick,viewer,sentHistory):
    k==="commit" && f.commit?true:f[k]);
}

// One synchronous broadcast, one delta boundary. Only spectator-safe rows are
// shared. Reproject the owner's row for each recipient, including sparse tuples.
export function roomSampleProjector(m,from) {
  const shared=packFrame(m,from.event,from.objects,from.marks,from.tick,null,from.history);
  let sparse;
  return (slot,compact)=>{
    const viewer=frameViewer(m,slot);
    const frame=compact?(sparse??=sparseRoomRows(shared)):shared;
    if(viewer===null)return frame;
    const p=frame.p.slice();
    const own=packPlayer(m.players[viewer],m.version,from.tick,viewer,from.history);
    p[viewer]=frame.sparse?sparseRoomRows({p:[own]}).p[0]:own;
    return {...frame,viewer,p};
  };
}

export function packFrame(m, since = 0, previousObjects, previousMarks, sinceTick, viewer, sentHistory) {
  if (m.version === 30) return rules30.packFrame(m, since, previousObjects, previousMarks, sinceTick);
  if (m.version === 31) return rules31.packFrame(m, since, previousObjects, previousMarks, sinceTick);
  if (m.version === 32) return rules32.packFrame(m, since, previousObjects, previousMarks, sinceTick);
  if (m.version === 33) return rules33.packFrame(m, since, previousObjects, previousMarks, sinceTick);
  if (m.version === 34) return rules34.packFrame(m, since, previousObjects, previousMarks, sinceTick);
  if (m.version === 35) return rules35.packFrame(m, since, previousObjects, previousMarks, sinceTick);
  if (m.version === 36) return rules36.packFrame(m, since, previousObjects, previousMarks, sinceTick);
  if (m.version === 37) return rules37.packFrame(m, since, previousObjects, previousMarks, sinceTick);
  if (m.version === 38) return rules38.packFrame(m, since, previousObjects, previousMarks, sinceTick);
  return {
    t:m.tick,lock:m.lock,
    ...(m.version>=39?{viewer:frameViewer(m,viewer)}:{}),
    ...(m.version>=39 && Object.hasOwn(m,"adrenaline")?{adrenaline:publicAdrenaline(m.adrenaline)}:{}),
    race:m.race,
    spots: previousMarks===m.marks && since && !m.events.some(e=>e.n>since && e.mark) ? undefined : m.spots,
    objects: previousObjects === m.objects ? undefined : m.objects,
    marks: previousMarks === m.marks ? undefined : m.marks,
    // The HUD only needs to know a release is booked. Keep the actual
    // buffered direction and modifiers on the authority.
    p: m.players.map(f=>packPlayer(f,m.version,sinceTick,viewer,sentHistory)),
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
  if (prior.version === 30) return rules30.readFrame(prior, packet);
  if (prior.version === 31) return rules31.readFrame(prior, packet);
  if (prior.version === 32) return rules32.readFrame(prior, packet);
  if (prior.version === 33) return rules33.readFrame(prior, packet);
  if (prior.version === 34) return rules34.readFrame(prior, packet);
  if (prior.version === 35) return rules35.readFrame(prior, packet);
  if (prior.version === 36) return rules36.readFrame(prior, packet);
  if (prior.version === 37) return rules37.readFrame(prior, packet);
  if (prior.version === 38) return rules38.readFrame(prior, packet);
  // Direct observers (room studies and spectators) may see the raw wire.
  // Live clients already validated and expanded it before advancing time.
  if(prior.version>=39&&Object.hasOwn(packet,"sparse")){
    packet=expandRoomRows(packet);
    if(!packet)throw new Error("Invalid compact pose rows");
  }
  // A change of viewpoint must also scope history retained from the base.
  if(prior.version>=39 && prior.viewer!==packet.viewer)prior=publicFrame(prior,packet.viewer);
  // Negotiated room deltas can overlap. Events have monotonically increasing
  // numbers, independent of the (possibly repeated) simulation tick.
  const fresh=prior.version>=39&&packet.e[0]?.n<=prior.serial
    ?packet.e.filter(e=>e.n>prior.serial):packet.e;
  return {
    ...prior,
    ...(prior.version>=39?{viewer:packet.viewer??null,serial:fresh.at(-1)?.n??prior.serial}:{}),
    ...(prior.version>=39 && (Object.hasOwn(prior,"adrenaline") || Object.hasOwn(packet,"adrenaline"))?
      {adrenaline:publicAdrenaline(packet.adrenaline)}:{}),
    tick:packet.t,lock:packet.lock,
    race:packet.race??prior.race,
    houseSpots: packet.houseSpots,
    objects: packet.objects ?? prior.objects,
    marks: packet.marks ?? prior.marks,
    spots: packet.spots ?? prior.spots,
    players: packet.p.map((row, i) => {
      const p = { ...prior.players[i] };
      fields.forEach((k, j) => {
        if(prior.version>=39 && (k==="actionTransitions" || k==="inputReceipts") && row[j]) {
          // A settled grip may start or stop a haul without restarting its
          // animation clock. Retain each dated context within that instance.
          const identity=k==="actionTransitions"
            ? item=>`${item.actionInstance}:${item.tick??item.t}`
            : item=>item.seq;
          const merged=new Map((p[k]??[]).map(item=>[identity(item),item]));
          for(const item of row[j])merged.set(identity(item),item);
          p[k]=[...merged.values()].slice(k==="actionTransitions"?-8:-16);
        } else p[k] = row[j];
      });
      return p;
    }),
    events: [...prior.events, ...fresh].slice(-24),
    pin: packet.pin,
    standCount: packet.standCount,
    intermission: packet.intermission,
    score: packet.score,
    table: { ...prior.table, broken: packet.broken, brokeAt: packet.brokeAt },
    result: packet.result,
    phase: packet.result ? "result" : "live",
  };
}

// Pair metadata must appear on the same tick as both sampled bodies. A
// delayed pin/lock object otherwise leaves the meter one packet behind the pose.
function samplePair(a,b,players,t,key) {
  const owner=key==="pin"?"attacker":"owner";
  const modes=key==="pin"?["cover","covered"]:["lock","trapped"];
  const matches=pair=>pair && players[pair[owner]]?.mode===modes[0] &&
    players[pair.defender]?.mode===modes[1] &&
    players[pair[owner]].target===pair.defender;
  const prior=a[key],next=b[key],k=(t-a.tick)/(b.tick-a.tick);
  if(matches(prior) && matches(next) && prior[owner]===next[owner] && prior.defender===next.defender)
    return {...prior,age:prior.age+(next.age-prior.age)*k,
      ...(prior.path?{entry:prior.entry+(next.entry-prior.entry)*k}:{})};
  const pair=matches(next)?next:matches(prior)?prior:null;
  if(!pair)return null;
  const elapsed=t-(pair===next?b.tick:a.tick);
  if(pair.path) {
    const total=Math.max(0,pair.entry+pair.age+elapsed);
    return {...pair,entry:Math.min(pair.path.duration,total),age:Math.max(0,total-pair.path.duration)};
  }
  return {...pair,age:Math.max(0,pair.age+elapsed)};
}
export function sampleFrame(a, b, t) {
  if (b.version === 30) return rules30.sampleFrame(a, b, t);
  if (b.version === 31) return rules31.sampleFrame(a, b, t);
  if (b.version === 32) return rules32.sampleFrame(a, b, t);
  if (b.version === 33) return rules33.sampleFrame(a, b, t);
  if (b.version === 34) return rules34.sampleFrame(a, b, t);
  if (b.version === 35) return rules35.sampleFrame(a, b, t);
  if (b.version === 36) return rules36.sampleFrame(a, b, t);
  if (b.version === 37) return rules37.sampleFrame(a, b, t);
  if (b.version === 38) return rules38.sampleFrame(a, b, t);
  if (!a || a.tick >= b.tick || t >= b.tick) return b;
  if(b.version>=39 && Object.hasOwn(b,"viewer") && a.viewer!==b.viewer)a=publicFrame(a,b.viewer);
  if (t <= a.tick) return a;
  const k = (t - a.tick) / (b.tick - a.tick);
  const events = b.events.filter(e => e.t <= t);
  const adrenaline=b.version>=39?sampledAdrenaline(a.adrenaline,b.adrenaline,t):undefined;
  const players = a.players.map((f, i) => {
    const next = b.players[i],
      p = { ...f };
    if(b.version>=39) {
      // Several decisions may share a packet. Display each on its own tick,
      // even if a ringside crossing holds the previous spatial pose.
      const own=b.viewer===i;
      p.inputReceipts=next.inputReceipts?.filter(receipt=>receipt.tick<=t)
        .map(receipt=>publicInput(receipt,own));
      const latest=p.inputReceipts?.at(-1);
      p.inputReceiptSeq=latest?.seq??f.inputReceiptSeq;
      const feedback=next.inputFeedback?.tick<=t?next.inputFeedback:
        latest?.seq>f.inputReceiptSeq?latest:f.inputFeedback;
      p.inputFeedback=publicInput(feedback,own);
    }
    if (f.outside !== next.outside && f.mode !== "ring-out" && f.mode !== "ring-in" && f.action!=="pull_out") {
      sampleAdrenalineReserve(p,next,adrenaline,a.tick,t);
      return p;
    }
    const sameInstance=b.version<39 || f.actionInstance===next.actionInstance;
    if (sameInstance && f.mode==="attack" && next.action===f.action && !f.stepIn && next.stepIn)
      p.stepIn = next.stepIn;
    if (f.launch && next.launch) p.launch = { ...f.launch, age: f.launch.age + (next.launch.age-f.launch.age)*k };
    for (const key of ["x", "z", "distance", "speed"])
      p[key] += (next[key] - f[key]) * k;
    if(sameInstance && b.version>=29 && next.stepIn?.drive && f.mode==="attack" && f.action===next.action) {
      const drive=next.stepIn.drive;
      if(t>=drive.t) {
        p.stepIn=next.stepIn;
        if(drive.t>a.tick)p.stamina=next.stamina;
      } else if(!f.stepIn)p.stepIn={angle:next.stepIn.angle,travel:next.stepIn.travel};
    }
    if(b.version>=21)p.gaitPhase=sampleGait(f.gaitPhase,next.gaitPhase,k);
    if(b.version>=39 && Number.isFinite(f.gaitPhase) && Number.isFinite(next.gaitPhase)) {
      const delta=((next.gaitPhase-f.gaitPhase+1.5)%1)-.5;
      p.gaitPhase=(f.gaitPhase+delta*k+1)%1;
      if(f.mode===next.mode && next.mode==="ready")for(const key of ["vx","vz"])
        p[key]=(f[key]??0)*(1-k)+(next[key]??0)*k;
    }
    const turn = next.angle - f.angle;
    p.angle += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
    p.age =
      f.mode === next.mode && f.action === next.action
        ? f.age + (next.age - f.age) * k
        : Math.min(f.duration || Infinity, f.age + t - a.tick);
    if (b.version >= 39) {
      Object.assign(p, sampleAction(f, next, a.tick, t, b.tick));
      if(sameInstance && f.climb?.progress!=null && next.climb?.progress!=null &&
         !f.climb.flight && !next.climb.flight && f.climb.kind===next.climb.kind){
        p.climb={...f.climb};
        if(f.climb.mesh)p.climb.height+=k*(next.climb.height-f.climb.height);
        for(const key of ["progress","stride","x","z","edgeX","edgeZ"])
          p.climb[key]=f.climb[key]+(next.climb[key]-f.climb[key])*k;
      }
      // Pursuit amends the existing strike. Recover its dated commitment
      // even when one packet also includes that strike's start or lift.
      for(const event of next.actionTransitions??[]) {
        const context=event.pose??event,drive=context.stepIn?.drive;
        if(!drive || !Number.isFinite(drive.t) || drive.t>t)continue;
        if(p.mode==="attack" && context.actionInstance===p.actionInstance)
          p.stepIn=context.stepIn;
        if(drive.t>a.tick && Number.isFinite(drive.stamina))p.stamina=drive.stamina;
      }
      p.actionTransitions=next.actionTransitions?.filter(event=>(event.tick??event.t)<=t);
      if(sameInstance&&next.kineticBrake?.t<=t&&(!next.kineticBrake.releaseAt||next.kineticBrake.releaseAt<=t))p.kineticBrake=next.kineticBrake;
      if(next.damageMap?.t<=t)p.damageMap=next.damageMap;
      if(next.crawl && next.crawl.t<=t && p.mode==="down") {
        const last=f.crawl??{phase:0,weight:0};
        p.crawl={...next.crawl,phase:last.phase+(next.crawl.phase-last.phase)*k,
          weight:last.weight+(next.crawl.weight-last.weight)*k};
      } else if(p.mode!=="down")p.crawl=null;
      if(next.wire?.t<=t)p.wire={...next.wire,reply:p.wire?.t===next.wire.t && !!p.wire.reply};
      else if(p.mode!=="stun")p.wire=null;
      if(["throw","thrown"].includes(p.mode)) {
        const release=next.releaseMove;
        if(release?.at && t>=release.start+release.at) {
          const answered=release.answeredAt && t>=release.start+release.answeredAt;
          p.releaseMove={...release,answer:!!answered,
            answeredAt:answered?release.answeredAt:undefined,
            escape:release.start+release.escape<=t?release.escape:undefined};
        }
      } else if(!(p.mode==="grip" && b.viewer===i && p.releaseMove?.pending))
        p.releaseMove=p.aerialCatch=null;
    }
    // The room can deliver several ticks together. The pose, recoil and
    // effect must all start on the event tick inside the packet interval.
    if (b.tick - a.tick > 1 && b.version >= 9) {
      if(b.version>=21 && b.version<39 && f.mode!==next.mode &&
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
         (next.action?.startsWith("signature_") || b.version>=39 && b.events.some(e=>
           e.aerialCatch && e.t>a.tick && (e.slot===i || e.target===i))) && next.mode!==f.mode) {
        // The receiver may already have advanced once on the lift tick.
        // Use the owner's clock for both poses, irrespective of seat order.
        const owner=next.mode==="throw"?next:b.players[next.target];
        const boundary=b.tick-owner.age;
        if(boundary>a.tick && boundary<=t)Object.assign(p,{mode:next.mode,age:next.age-(b.tick-t),
          action:next.action,target:next.target,duration:next.duration,stepIn:null,hit:next.hit,...(b.version>=39?{flight:null,strikeKey:null}:{})});
      }
      if(b.version>=24 && next.breakout?.last<=t)p.breakout=next.breakout;
      if(b.version>=21 && b.version<39 && next.inputFeedback?.tick<=t)p.inputFeedback=next.inputFeedback;
      // When the release falls between two room snapshots, change both
      // poses together on its simulation tick. A frozen carrier alongside
      // a rotating receiver causes a pop when the next packet arrives.
      if (b.version>=17 && b.version<39 && (next.rack || f.rack) && f.mode!==next.mode) {
        const boundary=b.tick-next.age;
        if(boundary>a.tick && boundary<=t) {
          Object.assign(p,{mode:next.mode,age:t-boundary,action:next.action,target:next.target,
            duration:next.duration,fromCarry:next.fromCarry,rack:next.rack,rear:next.rear,
            landed:next.landed,guard:next.guard,spillLanding:next.spillLanding});
        }
      }
      if(next.matPlay && next.matPlay.t<=t)Object.assign(p,sampleMat(f,next,t));
      else if(b.version<39 && f.matPlay && !next.matPlay && f.mode!==next.mode) {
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
          (b.version<39 || contact.t>=p.actionStartedAt))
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
          // A block that broke the guard owns a stun, not a renewed guard.
          if(b.version<39 || p.mode==='ready'&&!next.guardContact.brokenGuard)p.guard = true;
          else p.guard=false;
        } else if (next.reaction?.t === contact.t) {
          p.reaction = next.reaction;
          if (b.version<39 && (next.mode === "stun" || next.mode === "down"))
            Object.assign(p, {mode:next.mode, age:Math.max(0,next.age - (b.tick-t)),
              action:next.action, target:next.target, guard:false, duration:next.duration});
        }
      }
    }
    if(b.version>=39) {
      const own=b.viewer===i;
      if(p.releaseMove)p.releaseMove=publicRelease(p.releaseMove,
        own && ["grip","throw"].includes(p.mode));
      if(b.options?.strikeFalls) {
        const fallStart=b.tick-next.age;
        if(next.downStrikeFall && next.mode==="down") {
          if(p.mode==="down" && t>=fallStart){
            p.downStrikeFall=next.downStrikeFall;
            p.angle=next.downStrikeFall.groundFacing;
          }else if(!f.downStrikeFall && t<fallStart)p.angle=f.angle;
        }
        if(p.mode!=="down")delete p.downStrikeFall;
      }
      sampleAdrenalineReserve(p,next,adrenaline,a.tick,t);
    }
    return p;
  });
  const pin = b.version>=39?samplePair(a,b,players,t,"pin"):a.pin && b.pin && a.pin.attacker === b.pin.attacker
    ? { ...a.pin, age: a.pin.age + (b.pin.age - a.pin.age) * k,
        ...(a.pin.path ? { entry: a.pin.entry + (b.pin.entry - a.pin.entry) * k } : {}) }
    : a.pin;
  const visitor = a.visitor && b.visitor && !a.visitor.outcome ?
    {...a.visitor,x:a.visitor.x+(b.visitor.x-a.visitor.x)*k,z:a.visitor.z+(b.visitor.z-a.visitor.z)*k} : a.visitor;
  const table = b.version>=12 && b.table?.brokeAt<=t ? b.table : a.table;
  const objects=b.version>=39?sampleObjectFrames(a.objects,b.objects,t,k):
    b.version>=22?sampleLooseProps(a.objects,b.objects,k):a.objects;
  const lock=b.version>=39?samplePair(a,b,players,t,"lock"):a.lock;
  return { ...a, ...(b.version>=39?{viewer:b.viewer??null}:{}),
    ...(b.version>=39 && (Object.hasOwn(a,"adrenaline") || Object.hasOwn(b,"adrenaline"))?{adrenaline}:{}),
    pin, lock, visitor, table, objects, tick: t, players, events };
}
const ranks = {parry:2,"ankle-fall":4,submission:7,pressure:3,switch:2,
  "dive-hit": 6,
  "gear-hit": 3,
  "fall-land": 3,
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
    this.snapshotHistory=createHistoryCache();
  }
  record(m) {
    if (m?.version === 30) return rules30.Highlight.prototype.record.call(this, m);
    if (m?.version === 31) return rules31.Highlight.prototype.record.call(this, m);
    if (m?.version === 32) return rules32.Highlight.prototype.record.call(this, m);
    if (m?.version === 33) return rules33.Highlight.prototype.record.call(this, m);
    if (m?.version === 34) return rules34.Highlight.prototype.record.call(this, m);
    if (m?.version === 35) return rules35.Highlight.prototype.record.call(this, m);
    if (m?.version === 36) return rules36.Highlight.prototype.record.call(this, m);
    if (m?.version === 37) return rules37.Highlight.prototype.record.call(this, m);
    if (m?.version === 38) return rules38.Highlight.prototype.record.call(this, m);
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
      ...(m.version>=39 && Object.hasOwn(m,"viewer")?{viewer:m.viewer}:{}),
      ...(m.version>=39 && Object.hasOwn(m,"adrenaline")?
        {adrenaline:publicAdrenaline(m.adrenaline),phase:m.phase}:{}),
      options: m.options,
      houseSpots: m.houseSpots,
      objects: m.objects,
      marks: m.marks,
      spots: m.spots,
      players: m.players.map((f) => {
        const p = { id: f.id, slot: f.slot, stats: f.stats, design: f.design };
        for (const k of fields) p[k] = f[k];
        if(f.downStrikeFall)p.downStrikeFall={...f.downStrikeFall};
        if(m.version>=39) {
          // Preserve a seekable frame when later contacts amend nested pose state.
          for(const k of ["releaseMove","crawl","wire","wear","guardContact","inside","reaction",
            "matPlay","rack","damageMap"])
            if(f[k] && typeof f[k]==="object")p[k]=structuredClone(f[k]);
          for(const k of ["actionTransitions","inputReceipts"])
            if(f[k]&&typeof f[k]==="object")p[k]=this.snapshotHistory(f[k]);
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
    if (this.best?.frames[0]?.version === 30) return rules30.Highlight.prototype.at.call(this, tick);
    if (this.best?.frames[0]?.version === 31) return rules31.Highlight.prototype.at.call(this, tick);
    if (this.best?.frames[0]?.version === 32) return rules32.Highlight.prototype.at.call(this, tick);
    if (this.best?.frames[0]?.version === 33) return rules33.Highlight.prototype.at.call(this, tick);
    if (this.best?.frames[0]?.version === 34) return rules34.Highlight.prototype.at.call(this, tick);
    if (this.best?.frames[0]?.version === 35) return rules35.Highlight.prototype.at.call(this, tick);
    if (this.best?.frames[0]?.version === 36) return rules36.Highlight.prototype.at.call(this, tick);
    if (this.best?.frames[0]?.version === 37) return rules37.Highlight.prototype.at.call(this, tick);
    if (this.best?.frames[0]?.version === 38) return rules38.Highlight.prototype.at.call(this, tick);
    const frames = this.best.frames,
      next = frames.findIndex((f) => f.tick >= tick);
    if (next <= 0) return next === 0 ? frames[0] : frames.at(-1);
    return sampleFrame(frames[next - 1], frames[next], tick);
  }
}
