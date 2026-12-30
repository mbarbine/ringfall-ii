// A bounded observer for the loopback gameplay harness. Browser timestamps
// are observation times. A room snapshot cannot establish server wall time.
import {currentRules,moveAt} from "./league.js";
import {contactEnd,strikeWindow} from "./exchange.js";
import {contactZone} from "./impact.js";
import {liveLockFault} from "./hold-stability.js";
import {inputEffect} from "./input-effect.js";
import {mountedFollowup,mountedFrame,mountedReceipt,mountedRecovery} from "./mounted-action.js";

const index=n=>Number.isSafeInteger(n)&&n>=0;
const time=n=>Number.isFinite(n)&&n>=0;
const code=value=>typeof value==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(value)?value:null;
const decisions=new Set(["queued","started","rejected","expired","canceled"]);
const devices=new Set(["keyboard","gamepad","touch","mouse","pen","pointer","activation"]);
const p95=values=>{
  const valid=values.filter(time).sort((a,b)=>a-b);
  return valid.length?valid[Math.ceil(.95*valid.length)-1]:null;
};
const owns=(row,f)=>index(row?.start?.instance)&&f?.actionInstance===row.start.instance&&
  (row.start.mounted?f.mode==="mat"&&f.action==="mount"&&f.actionPressId!==row.pressId:
    f.actionPressId===row.pressId&&f.action===row.start.move);

function jointDistance(from,to,source,target){
  const a=source?.matrixWorld?.elements,b=target?.matrixWorld?.elements;
  if(a?.length!==16||b?.length!==16)return null;
  const jointGapM=Math.hypot(a[12]-b[12],a[13]-b[13],a[14]-b[14]);
  return Number.isFinite(jointGapM)?{from,to,jointGapM}:null;
}

// Measure the same limb and facing guard the IK solver used, in world
// metres, only on an actual submitted contact tick. Joint separation is
// distinct from mesh intersection, visual occlusion or a damage decision.
function geometry(actor,partner,f,result){
  if(!actor||!partner||!["hit","block"].includes(result.outcome))return null;
  const beat=mountedFrame(f);
  if(beat&&beat.tick===result.tick&&Math.abs(result.side)===1){
    const side=result.side<0?"left":"right",guard=result.side<0?"right":"left";
    const head=beat.move==="mat_headbutt",elbow=beat.move==="mat_elbow";
    const arm=actor.contacts?.find(c=>c.side===result.side)?.arm;
    const from=head?"head":side+(elbow?"Elbow":"Hand");
    const to=result.outcome==="block"?guard+"Hand":elbow||beat.move==="mat_body_hook"?"chest":"head";
    return jointDistance(from,to,head?actor.bones?.head:elbow?arm?.lower:arm?.tip,partner.bones?.[to]);
  }
  if(f.mode!=="attack"||!["P","K"].includes(f.strikeKey))return null;
  const left=actor.strikeSide<0,side=left?"left":"right",guard=left?"right":"left";
  // Follow the fitted strike in contact.js. Double Fist Head Bop lands
  // with a hand. Shining Wizard pins the knee and folds the foot away.
  const head=f.action==="headbutt",knee=/knee|wizard/.test(f.action),shoulder=f.action==="spear";
  const chain=actor.contacts?.[left?0:1]?.[shoulder?"arm":actor.kickingSide?"leg":"arm"];
  const from=head?"head":side+(shoulder?"UpperArm":knee?"Shin":actor.kickingSide?"Foot":"Hand");
  const zone=contactZone(f.action);
  const to=shoulder?"chest":result.outcome==="block"?guard+(zone==="leg"?"Shin":"Hand"):
    zone==="head"?"head":zone==="leg"?(/^inside_/.test(f.action)?"rightShin":"leftShin"):"chest";
  const source=head?actor.bones?.head:shoulder?chain?.upper:knee?chain?.lower:chain?.tip;
  return jointDistance(from,to,source,partner.bones?.[to]);
}

export function createCombatTrace(limit=128){
  if(!Number.isSafeInteger(limit)||limit<1||limit>1024)throw new RangeError("invalid trace limit");
  const rows=new Map(),active=new Map(),results=new Map(),locks=[];
  let card=0,seat,room,lastTick,hp,seq,serial,invalid,evicted,lock;
  function reset(){
    rows.clear();active.clear();results.clear();locks.length=0;
    card++;seat=room=lastTick=hp=lock=null;
    seq=serial=invalid=evicted=0;
  }
  reset();
  function capture(entry,source,slot,tick,atMs,mode){
    if(!entry||!index(slot)||!index(tick)||!time(atMs)||!Number.isSafeInteger(entry.pressId))return;
    const {pressId,status,at}=entry;
    if(seat!==null&&slot!==seat)return;
    let row=rows.get(pressId);
    if(!row){
      // A delayed cancellation after reset cannot create a new physical edge.
      if(status!=="captured"&&!(status==="rejected"&&source))return;
      if(!time(at)||!code(entry.act)){invalid++;return;}
      seat=slot;
      row={card,seat,pressId,input:{act:entry.act,device:devices.has(source)?source:null,mode:code(mode),
        tick,atMs:at,receivedAtMs:atMs},results:[]};
      rows.set(pressId,row);
      if(rows.size>limit){
        const old=rows.values().next().value;
        rows.delete(old.pressId);active.delete(old.pressId);
        for(const r of old.results)results.delete(r.n);
        evicted++;
      }
    }else if(row.input.atMs!==at||row.input.act!==entry.act){invalid++;return;}
    row.input.status=code(status);
    row.input.reason=code(entry.reason);
    if(status==="dispatched"){
      row.input.dispatched={tick,atMs,act:code(entry.sentAct)??row.input.act};
      if(time(entry.queueMs))row.input.queueMs=entry.queueMs;
    }else if(status==="queued")row.input.reserved={tick,atMs,reason:code(entry.reason)};
  }
  function receipt(r,tick,atMs){
    if(!index(r?.seq)||r.seq<=seq)return;
    if(!index(r.tick)||r.tick>tick||!decisions.has(r.status)){invalid++;return;}
    seq=r.seq;
    const row=rows.get(r.pressId);
    if(!row||!row.input.dispatched)return;
    if(row.decision||r.tick<row.input.dispatched.tick){invalid++;return;}
    const item={seq:r.seq,tick:r.tick,atMs,status:r.status,reason:code(r.reason),act:code(r.act)};
    if(index(r.pressedAt)&&r.pressedAt<=r.tick)item.pressedAt=r.pressedAt;
    if(r.status==="queued"){row.queued=item;return;}
    row.decision=item;
    if(r.status!=="started")return;
    // A successful adjustment has a terminal decision, never a new pose.
    const effect=inputEffect(r);
    if(effect){item.effect=effect;return;}
    row.start={tick:r.tick,atMs,move:code(r.move),instance:index(r.actionInstance)?r.actionInstance:null,
      observedLatencyMs:atMs>=row.input.atMs?atMs-row.input.atMs:null,
      queueTicks:item.pressedAt===undefined?null:r.tick-item.pressedAt};
    if(mountedFollowup(r))row.start.mounted=true;
    if(!room&&index(r.target))row.start.target=r.target;
    // Escape effort and immediate choices can succeed without owning a
    // pose. They must never borrow articulation from another action.
    if(row.start.instance!==null)active.set(row.pressId,row);
  }
  function observeLock(m,f,atMs){
    const now=m.lock,own=now&&(now.owner===seat||now.defender===seat);
    if(lock&&(!own||lock.owner!==now.owner||lock.defender!==now.defender||lock.instance!==f.actionInstance)){
      lock.release={tick:m.tick,atMs,mode:code(f.mode)};
      lock=null;
    }
    if(!own)return;
    if(!lock){
      lock={owner:now.owner,defender:now.defender,tick:m.tick,atMs,instance:f.actionInstance,
        pressId:f.actionPressId??null,fault:null};
      locks.push(lock);if(locks.length>limit)locks.shift();
    }
    lock.fault??=liveLockFault(now,m.players,m.tick);
  }
  function outcome(m,f,e,atMs){
    if(!index(e?.n)||e.n<=serial||!index(e.t)||e.t>m.tick)return;
    serial=e.n;
    if(e.attacker!==seat||!code(e.outcome)||!code(e.move))return;
    // An intervening ready, handoff or interruption closes the old move
    // even if the new press has exactly the same move and target.
    const pose=index(f.actionStartedAt)&&f.actionStartedAt<=e.t?f:
      f.actionTransitions?.findLast(p=>index(p.tick)&&p.tick<=e.t);
    const beat=e.mat&&mountedReceipt(f,e.move,e.t);
    const row=active.get(beat?beat.pressId:pose?.actionPressId);
    if(!row||!owns(row,pose)||e.move!==row.start.move||e.t<row.start.tick)return;
    if(!index(e.defender)||e.defender===seat||e.defender>=m.players.length||
       (!room&&m.players[e.defender]?.slot!==e.defender)||
       (index(pose.target)&&pose.target!==e.defender)||(index(row.start.target)&&row.start.target!==e.defender)||
       (e.actionInstance!=null&&e.actionInstance!==row.start.instance)||
       (e.actionPressId!=null&&e.actionPressId!==row.pressId)){
      invalid++;return;
    }
    if(row.results.length>=8){invalid++;return;}
    const result={n:e.n,tick:e.t,atMs,outcome:e.outcome,type:code(e.type),pose:null,hud:null,audio:null};
    if(!room){
      const defender=m.players[e.defender];
      result.defender=e.defender;
      if(beat&&Math.abs(e.side)===1)result.side=e.side;
      result.loss=time(e.loss)?e.loss:null;
      // Sparse snapshots cannot isolate damage, reaction or guard state.
      if(e.t===m.tick){
        result.reaction={tick:e.t,mode:code(defender.mode),instance:defender.actionInstance,
          guard:!!defender.guard,
          reacted:defender.reaction?.t===e.t,braced:defender.guardContact?.t===e.t};
        if(result.reaction.reacted)result.reaction.zone=code(defender.reaction.zone);
        const before=hp?.[e.defender];
        if(lastTick===e.t-1&&time(before)&&time(defender.hp)&&
           !m.events.some(other=>other!==e&&other.t===e.t&&other.defender===e.defender&&other.outcome)){
          result.hpLoss=before-defender.hp;
          // Preserve the actual delta on a depleted training partner or
          // opening reserve. Record only independently identifiable heals.
          if(result.loss>0&&Math.abs(before-result.loss)<.011){
            if(m.options.mode==="training"&&defender.hp===60)result.restoredHp=60;
            if(defender.hp===6&&m.events.some(other=>other.t===e.t&&other.slot===e.defender&&other.type==="rally"))
              result.restoredHp=6;
          }
        }
      }
    }
    row.results.push(result);results.set(e.n,result);
  }
  function authority(m,slot,atMs,view){
    const online=Object.hasOwn(m??{},"viewer"),f=m?.players?.[slot];
    if(m?.version!==currentRules||!index(slot)||f?.slot!==slot||!index(m.tick)||!time(atMs)||
       (online&&(m.viewer!==slot||!view))||(seat!==null&&seat!==slot)||
       (room!==null&&room!==online)||(lastTick!==null&&m.tick<lastTick))return;
    seat=slot;room=online;
    for(const r of (room?view:f).inputReceipts??[])receipt(r,m.tick,atMs);
    for(const e of m.events??[])outcome(m,f,e,atMs);
    for(const [pressId,row] of active){
      const {start}=row;
      if(f.actionInstance>start.instance){
        const next=f.actionTransitions?.find(p=>p.actionInstance>start.instance&&p.tick>=start.tick&&p.tick<=m.tick);
        const to=next??f;
        row.end={tick:next?.tick??m.tick,atMs,mode:code(to.mode),instance:to.actionInstance,
          reason:to.mode==="ready"?"ready":to.actionPressId!=null&&to.actionPressId!==pressId?"new-press":"transition",
          exact:next?.actionInstance===start.instance+1||f.actionStartedAt===m.tick&&f.actionInstance===start.instance+1};
        // A missing extension is only explained by an actual opposing hit
        // during windup, never by low HP, a missing frame or a guessed state.
        if(!room&&row.end.exact&&start.mode==="attack"&&!row.results.length&&
           (to.mode==="down"||to.mode==="stun")){
          const wind=Math.ceil(moveAt(start.move,m.version)?.anticipationDuration*60);
          const hit=m.events?.find(e=>e.t===row.end.tick&&e.outcome==="hit"&&e.defender===slot&&
            index(e.n)&&index(e.attacker)&&e.attacker!==slot&&m.players[e.attacker]?.slot===e.attacker);
          if(hit&&hit.t>=start.tick&&hit.t<=start.tick+wind)
            row.end.interruption={tick:hit.t,event:hit.n,attacker:hit.attacker,move:code(hit.move)};
        }
        active.delete(pressId);continue;
      }
      if(m.phase==="result"){
        row.end={tick:m.tick,atMs,mode:code(f.mode),instance:f.actionInstance,
          reason:"match-result",exact:m.result?.tick===m.tick};
        active.delete(pressId);continue;
      }
      if(!owns(row,f))continue;
      start.mode??=code(f.mode);
      if(start.mounted){
        // The mount retains one action instance across individual
        // contacts. Its dated receipt owns just one impact and return.
        const elapsed=m.tick-start.tick;
        if(elapsed===0&&row.results.length)row.window={tick:m.tick,age:f.age,atMs};
        if(elapsed>0)row.recovery??={tick:m.tick,age:f.age,atMs};
        if(elapsed>=mountedRecovery(f.matPlay,start.move)){
          row.end={tick:m.tick,atMs,mode:code(f.mode),instance:f.actionInstance,
            reason:"beat-complete",exact:elapsed===mountedRecovery(f.matPlay,start.move)};
          active.delete(pressId);
        }
        continue;
      }
      if(f.mode!=="attack"||!index(f.age))continue;
      const move=moveAt(f.action,m.version);
      if(!move||!time(move.anticipationDuration)||!time(move.activeDuration))continue;
      if(strikeWindow(move,f.age)==="active")row.window??={tick:m.tick,age:f.age,atMs};
      if(f.age>Math.floor(contactEnd(move)*60))row.recovery??={tick:m.tick,age:f.age,atMs};
    }
    if(!room){observeLock(m,f,atMs);hp=m.players.map(p=>p.hp);}
    lastTick=m.tick;
  }
  function frame(visual,actors,sample,atMs){
    if(!sample||!time(atMs)||!time(visual?.tick)||lastTick===null||visual.tick>lastTick||
       visual.version!==currentRules||(room?visual.viewer!==seat:visual.viewer!=null))return;
    const f=visual.players?.[seat],beat=mountedFrame(f),row=rows.get(beat?.pressId??f?.actionPressId);
    if(!owns(row,f)||f.slot!==seat||visual.tick<row.start.tick||atMs<row.start.atMs)return;
    if(!index(sample.frames)||!sample.frames||!time(sample.motion)||!time(sample.peak)||
       sample.peak>sample.motion||sample.frames<=(row.presentation?.frames??0)){
      invalid++;return;
    }
    const pose=row.presentation??={tick:visual.tick,atMs,delayMs:atMs-row.start.atMs};
    pose.frames=sample.frames;pose.motionM=sample.motion;pose.peakM=sample.peak;
    if(sample.peak>.001)pose.firstMotion??={tick:visual.tick,atMs};
    for(const r of row.results){
      if(r.pose||visual.tick!==r.tick)continue;
      r.pose={tick:visual.tick,atMs};
      if(!room)r.pose.geometry=geometry(actors?.[seat],actors?.[r.defender],f,r);
    }
  }
  function needsHud(n){return results.get(n)?.hud===null;}
  function hud(n,outcome,visible,atMs){
    const r=results.get(n);
    if(r&&!r.hud&&time(atMs)&&atMs>=r.atMs)r.hud={atMs,outcome:code(outcome),visible:visible===true};
  }
  function audio(n,cueAt,voices,atMs){
    const r=results.get(n);
    if(r&&!r.audio&&time(cueAt)&&time(atMs)&&atMs>=r.atMs&&index(voices)&&voices>0)
      r.audio={atMs,cueAt,voices};
  }
  function report(){
    const list=[...rows.values()];
    const starts=list.filter(r=>time(r.start?.observedLatencyMs));
    const presented=list.filter(r=>time(r.presentation?.delayMs));
    const immediate=starts.filter(r=>r.input.mode==="ready"&&r.start.mode==="attack"&&
      (r.input.act==="punch"||r.input.act==="kick")&&r.input.act===r.input.dispatched.act&&
      r.start.queueTicks===0&&!r.queued&&!r.input.reserved);
    return structuredClone({schema:1,card,seat,room,lastTick,invalid,evicted,locks,
      startSamples:starts.length,presentationSamples:presented.length,
      immediateStrikeSamples:immediate.length,
      immediateStrikeP95Ms:p95(immediate.map(r=>r.start.observedLatencyMs)),
      inputToObservedStartP95Ms:p95(starts.map(r=>r.start.observedLatencyMs)),
      observedStartToPresentationP95Ms:p95(presented.map(r=>r.presentation.delayMs)),rows:list});
  }
  return {reset,capture,authority,frame,needsHud,hud,audio,report};
}
