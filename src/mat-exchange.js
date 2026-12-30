// src/mat-exchange.js
import {stampSurfaceImpact} from "./surface-impact.js";
// A downed wrestler's simulation origin is at their boots. Project the
// shoulders from that point and commit to a landing before the opponent rolls.
import {ringside} from "./ringside-kit.js";
import { fighters, venues, moves } from "./league.js";
import { heldPiece, fixedBetween } from "./environment.js";
import { cutsTable, tableOnFloor } from "./table.js";
import { sample } from "./initiative.js";
import { easeInOut as ease } from "./rhythm.js";
import { stressKit, leaveMark } from "./wear.js";
import { resolveStrike } from "./exchange.js";
import { advanceFreeMount, freeMountReversalOpen, freeEscapeOpen } from "./free-mount.js";
import { inputReceipt } from "./command-queue.js";
import {groundStrikes,groundStrikeChoice} from "./ground-strikes.js";
import {groundMoves,groundChoice} from "./ground-move-catalog.js";

export const actions = {
  ...groundMoves,
  ...groundStrikes,
  senton:{name:"Blue Ridge Senton",cost:18,contact:36,end:79,damage:19,reach:-.17},
  elbow_drop: {name:"Jumping elbow drop", cost:13, contact:28, end:65, damage:14, reach:.35},
  leg_drop: {name:"Jumping leg drop", cost:15, contact:32, end:75, damage:16, reach:.84},
  head_plunge: {name:"Flying head plunge", cost:18, contact:36, end:86, damage:19, reach:.67},
  mount: {name:"Pounce", cost:14, contact:25, end:104, damage:8, reach:.13},
  leg_drag:{name:moves.leg_drag.displayName,cost:moves.leg_drag.staminaCost,contact:43,end:73,damage:0,reach:.43},
  hair_drag: {name:"Hair drag", cost:12, contact:20, end:74, damage:0, reach:.48},
  pull_out: {name:"Apron pull-out", cost:14, contact:17, end:68, damage:9, reach:.49}
};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const along=(p,n)=>({x:p.x+n*Math.sin(p.angle),z:p.z+n*Math.cos(p.angle)});
const mix=(a,b,t)=>a+(b-a)*t;
export const blows=[45,66,87];
// Use the committed roll trajectory for advance cues and fitting. Only the
// actual distance at the impact tick can award an evade.
export const clearsMatContact=ticks=>.92*ease(ticks/15)>.28;
const bodyPress=press=>typeof press==="boolean"?press:press.body;
function matReceipt(m,f,press,status,reason,details={}) {
  return inputReceipt(f,m.tick,press,status,reason,details);
}
function cancelRide(m,f,g,reason) {
  for(const press of [g?.press,...(f.rideInputs??[])])
    if(press)inputReceipt(f,m.tick,press,"canceled",reason);
  if(f.rideInputs)f.rideInputs.length=0;
  if(g?.press)g.press=null;
}
export function bridgeOpen(m,p,age=p.age+1) {
  const g=p.matPlay;
  return m.version>=28 && p.mode==="grounded" && g?.id==="mount" && !g.bridge &&
    g.block && g.impact<age && age-g.impact<=15 && p.stamina>=9;
}

// Use the same next-tick windows on the pad and the authority. A kick off
// the mat still costs stamina and cannot beat the danger part of a strike.
export function matKick(m,p) {
  const g=p.matPlay;
  if(m.version<38 || p.mode!=="grounded" || !g || g.bridge || g.evade)return;
  const t=Math.floor(p.age)+1,contact=actions[g.id].contact;
  if(t<contact-3 && p.stamina>=5)return "Roll";
  if(g.id==="leg_drag" && t>contact && t<60)return "Break";
  if(g.id==="hair_drag" && t>contact && t<46)return "Break";
  if(g.id!=="mount")return;
  if(g.freestyle){
    if(freeMountReversalOpen(p,g,t))return "Bridge";
    return freeEscapeOpen(p,g,t)?"Kick off":undefined;
  }
  if(bridgeOpen(m,p,t))return "Bridge";
  const beat=blows.find(n=>n>=t);
  if(g.landed && t>contact && beat-t>10 && p.stamina>=6)return "Kick off";
}

// Return to standing over the defender's own feet. The attacker posts to
// the open side of the pair. Never push the pair through a table or rope.
function bridgePath(m,f,p,g,t) {
  for(const side of [g.side,-g.side]) {
    const end={x:f.x+.48*side*Math.cos(p.angle),z:f.z-.48*side*Math.sin(p.angle)};
    if(!inside(m,f,end) || tableOnFloor(m,f) && cutsTable(m.table,f,end,.32) ||
        fixedBetween(m,f,end,.32))continue;
    return {t,side,end};
  }
  // At a corner the rider can still be bucked straight up in place.
  return {t,side:0,end:{x:f.x,z:f.z}};
}

// Use the receiver's authored build for spatial eligibility. The renderer
// refines these targets against the fitted joints after both bodies pose.
export function matTargets(p) {
  const height=fighters[p.id]?.physics.standingHeightM??1.93;
  return {head:along(p,-.824*height),body:along(p,-.59*height)};
}
// The exterior support floor is a rectangular annulus, not a convex area.
// Legal endpoints alone cannot certify a straight sweep around a corner.
function crossesApron(v,from,to) {
  let enter=0,leave=1;
  for(const axis of ["x","z"]){
    const start=from[axis],delta=to[axis]-start,half=v[axis]+.26;
    if(delta===0){if(Math.abs(start)>half)return false;continue;}
    const a=(-half-start)/delta,b=(half-start)/delta;
    enter=Math.max(enter,Math.min(a,b));leave=Math.min(leave,Math.max(a,b));
    if(leave<enter)return false;
  }
  return true;
}
export function sweptMat(m,p,from,to,bounds=true) {
  const head=matTargets({...p,...from}).head;
  const endHead=matTargets({...p,...to}).head;
  if(bounds && (!inside(m,p,to)||!inside(m,p,endHead)))return false;
  // Preserve corrective egress from a pre-existing invalid support point.
  // Reject only new crossings between legal exterior points, including the
  // projected head path. Existing explicit bounds=false callers stay intact.
  const v=venues[m.options.venue];
  if(bounds && m.version>=39 && p.outside && v.ring &&
     (inside(m,p,from)&&crossesApron(v,from,to) || inside(m,p,head)&&crossesApron(v,head,endHead)))return false;
  if(!m.table?.broken && tableOnFloor(m,p) &&
      (cutsTable(m.table,from,to,.31)||cutsTable(m.table,head,endHead,.31)||
       cutsTable(m.table,to,endHead,.31)))return false;
  if(fixedBetween(m,from,to,.31)||fixedBetween(m,head,endHead,.31)||
     fixedBetween(m,to,endHead,.31))return false;
  return true;
}

export function matOption(m,f,p) {
  if(m.version<20 || (m.version<26 && m.players.length!==2) || !p || f.eliminated || p.eliminated || f.mode!=="ready" ||
      p.mode!=="down" || p.wake || m.lock || m.pin || m.standCount || m.intermission ||
      p.age<24 || p.duration-p.age<24 || f.stamina<12 || heldPiece(m,f.slot) ||
      m.tick<(p.matSafeUntil??0))return;
  // Reserve a single pair. A carry, pin or changing active seat has priority.
  if(m.players.length>2 && (m.players.some(a=>["mat","grounded","carrier","carried","throw","thrown","grip","held","cover","covered","assist"].includes(a.mode)) ||
      m.options.mode==="tag" && f.slot%2===p.slot%2 ||
      m.players.some(a=>a!==p && a!==f && !a.eliminated && a.outside===p.outside &&
        distance(a,matTargets(p).body)<.91)))return;
  const v=venues[m.options.venue];
  if(f.outside!==p.outside) {
    if(!v.ring || !f.outside || f.stamina<14 || distance(f,p)>1.35)return;
    for(const axis of ["x","z"]) {
      const tangent=axis==="x"?"z":"x", sign=Math.sign(f[axis]);
      if(Math.abs(f[axis])<v[axis] || Math.abs(f[tangent])>v[tangent]-.94 ||
        Math.abs(f[tangent]-p[tangent])>.56 || Math.abs(p[tangent])>v[tangent]-.94 ||
        (axis==="x" ? Math.sin(p.angle) : Math.cos(p.angle))*sign<.65)continue;
      const end={x:p.x,z:p.z,[axis]:sign*(v[axis]+2.39)};
      const head=matTargets(p).head,endHead=matTargets({...p,...end}).head;
      if(!m.table.broken && (cutsTable(m.table,p,end,.5)||
          cutsTable(m.table,head,endHead,.35)))return;
      return {axis,sign,end};
    }
    return;
  }
  const {head,body}=matTargets(p);
  if(fixedBetween(m,f,body,.22)||fixedBetween(m,p,head,.28))return;
  if(distance(f,body)>2.48 || (tableOnFloor(m,f) &&
      (cutsTable(m.table,f,body,.35)||cutsTable(m.table,p,head,.28))))return;
  return {body,head,drag:distance(f,head)<2.12};
}

export function matChoice(m,f,p,input) {
  const fly=m.version>=34 && input.act==="fly";
  if(!fly && !["punch","kick","jump","grapple"].includes(input.act))return;
  const option=matOption(m,f,p);
  if(!option)return;
  if(option.axis)return input.act==="grapple"?"pull_out":undefined;
  if(fly)return "senton";
  if(input.act==="grapple")return option.drag?"hair_drag":undefined;
  if(input.act==="punch")return input.guard?"mount":"elbow_drop";
  if(input.act==="kick")return input.guard?"head_plunge":"leg_drop";
  return "mount";
}

// Decide once per fall. The same commands and counter windows apply to a
// person, a CPU match, the authoritative room and an exhibition recording.
export function canTurnUp(m,f,p) {
  return m.version>=26 && m.players.length===2 && !f.outside && !p.outside &&
    m.options.mode!=="training" && m.options.format!=="brawl" && f.stamina>=23 &&
    p.hp>0 && !p.wake && m.tick>=(p.matSafeUntil??0);
}

export function matBot(m,f,p) {
  if((m.version<26 && m.players.length!==2) || m.options.mode==="training")return;
  if(f.mode==="grounded" && f.matPlay) {
    const {id}=f.matPlay, t=f.age+1;
    const defend=sample(m,f,m.tick-f.age,302);
    if(t===12 && defend<({rookie:.07,normal:.17,hard:.26}[m.options.difficulty]))
      return {act:"dodge"};
    if(bridgeOpen(m,f,t) && t-f.matPlay.impact===8 &&
       sample(m,f,m.tick,672)<({rookie:.12,normal:.34,hard:.59}[m.options.difficulty]))
      return {act:"grapple",guard:true};
    if(id==="mount" && t===57 && defend<.52)return {act:"grapple"};
    return {guard:defend>.82};
  }
  if(f.mode==="mat") {
    if(f.action==="mount" && blows.includes(f.age+5) && sample(m,f,m.tick,701)>.15)
      return {act:m.version>=28 && f.stamina>=5 && !f.matPlay?.body &&
        sample(m,f,m.tick,702)<(f.matPlay?.block ? .74 : m.options.format==="brawl" ? .49 : .31)?"kick":"punch"};
    return {};
  }
  if(m.version>=39 && f.groundPress)return {};
  if(f.mode!=="ready" || p?.mode!=="down")return;
  // Pick a legal follow-up once per fall before an automatic cover consumes
  // the opening. A power wrestler may recover the effort for a drop, but
  // only while the visible get-up clock leaves time for its actual contact.
  if(m.version>=39 && p.hp<38 && !p.wake && m.options.format!=="brawl") {
    const epoch=m.tick-p.age;
    const pressure=.16+Math.max(0,f.stats.power-70)*.005+
      (m.options.strategy=="pressure"?.08:0);
    if(sample(m,f,epoch,986)<pressure) {
      const forecast={...f,stamina:Math.max(18,f.stamina)};
      const landing={...p,age:Math.max(24,p.age)};
      const options=[{act:"punch"},{act:"kick"},{act:"fly"}].map(cmd=>{
        const id=matChoice(m,forecast,landing,cmd),move=actions[id];
        return {cmd,id,move,wait:move?Math.ceil(Math.max(0,move.cost-f.stamina)*5):Infinity};
      }).filter(({id,move,wait})=>move && id!==f.matHistory?.at(-1) &&
        wait+move.contact+Math.max(0,24-p.age)<p.duration-p.age);
      if(options.length) {
        const {cmd,wait}=options[Math.floor(sample(m,f,epoch,987)*options.length)];
        return wait?{}:cmd;
      }
    }
  }
  if(f.stamina<(m.version>=39?12:19))return;
  if(canTurnUp(m,f,p) && (p.hp<58 || p.poise<26) && p.duration-Math.max(24,p.age)>24 &&
     f.matHistory?.at(-1)!=="hair_drag" && !heldPiece(m,f.slot)) {
    // Commit once per fall. A failed cover, a strong grappling background or
    // an exposed shoulder favours the ride. A roll can still spoil the entry.
    const weight=.13+.009*(f.stats.technique-65)+.17*(f.scout?.escaped??0);
    if(sample(m,f,m.tick-p.age,307)<weight){
      const goal=matTargets(p).head,d=distance(f,goal);
      if(d<2.08 && matOption(m,f,p)?.drag)return {act:"grapple",guard:true};
      if(d>1.05 && d<3)return {x:(goal.x-f.x)/d,z:(goal.z-f.z)/d};
      if(p.age<24 && d<=1.05)return {guard:true};
    }
  }
  const brawl=m.version>=27 && m.options.format==="brawl";
  const retry=m.version>=27 && f.scout?.escaped>0 && p.hp>=12;
  if(p.hp<26 && !brawl && !retry)return;
  const option=matOption(m,f,p);
  if(!option)return;
  if(option.axis)return {act:"grapple"};
  const epoch=m.tick-p.age;
  const chance=brawl?.84:p.hp<26?.31:m.options.strategy==="pressure"?.72:.48;
  if(sample(m,f,epoch,991)>chance)return;
  const choices=[{act:"punch"},{act:"kick"},{act:"jump"},{act:"kick",guard:true}];
  if(option.drag && (!brawl || p.hp>24))choices.push({act:"grapple"});
  const affordable=m.version>=39?choices.filter(cmd=>actions[matChoice(m,f,p,cmd)]?.cost<=f.stamina):choices;
  if(!affordable.length)return;
  const recent=f.matHistory??[];
  const fresh=affordable.filter(cmd=>!recent.includes(matChoice(m,f,p,cmd)));
  const candidates=fresh.length?fresh:affordable;
  return candidates[Math.floor(sample(m,f,epoch,681)*candidates.length)];
}

function position(p,a,b,t) {
  p.x=mix(a.x,b.x,t);
  p.z=mix(a.z,b.z,t);
}
function inside(m,f,target) {
  const v=venues[m.options.venue];
  if(!f.outside)return Math.abs(target.x)<v.x-.23 && Math.abs(target.z)<v.z-.23;
  return Math.abs(target.x)<=v.x+2.59 && Math.abs(target.z)<=v.z+2.59 &&
    (Math.abs(target.x)>v.x+.26 || Math.abs(target.z)>v.z+.26);
}

function matArrival(f,spot,def){
  const angle=Math.atan2(spot.x-f.x,spot.z-f.z);
  return {angle,arrival:along({...spot,angle},-def.reach)};
}

export function legalLocalSenton(m,f,p,cmd){
  if(cmd.act!=="fly" || m.version<34 || f.stamina<actions.senton.cost)return false;
  const spot=matOption(m,f,p)?.body;
  if(!spot)return false;
  const {arrival}=matArrival(f,spot,actions.senton);
  return inside(m,f,arrival)&&!fixedBetween(m,f,arrival,.22);
}

// Keep the complete route test side-effect free. A named shortcut needs the
// same landing, swept drag path and cost checks as the next simulation step.
function entryPlan(m,f,p,cmd,id) {
  const def=actions[id];
  if(f.stamina<def.cost)return false;
  const opt=matOption(m,f,p),pull=id==="pull_out",drag=id==="hair_drag";
  if(!opt)return false;
  const legs=id==="leg_drag";
  const spot=pull||legs?p:drag||def.zone==="head"?opt.head:opt.body;
  if(!spot)return false;
  const {angle,arrival}=matArrival(f,spot,def);
  const plan={id,t:m.tick,from:{x:f.x,z:f.z},origin:{x:p.x,z:p.z},arrival,angle,
    side:Math.sin(angle-p.angle)>=0?1:-1,
    facing:id==="mount"?p.angle+Math.PI:angle};
  if(Math.hypot(cmd.x,cmd.z)>.54)plan.flank=true;
  if(pull) {
    plan.axis=opt.axis;
    plan.end=opt.end;
    plan.arrival={...plan.from,[opt.axis]:opt.sign*(venues[m.options.venue][opt.axis]+.36)};
    plan.finish={...opt.end,[opt.axis]:opt.end[opt.axis]+opt.sign*.18};
  } else {
    if(!inside(m,f,arrival)||fixedBetween(m,f,arrival,.22)||fixedBetween(m,arrival,spot,.15))return false;
    if((Object.hasOwn(groundMoves,id)||Object.hasOwn(groundStrikes,id))&&tableOnFloor(m,f)&&cutsTable(m.table,f,arrival,.32))return false;
    if(legs){
      // Only approach from the boot end, then backpedal along the grip
      // line. Neither end of the pair may cross a rope, apron or table.
      const gap=distance(f,p);
      if(!opt.body || gap<.35 || gap>1.34 || Math.cos(angle-p.angle)>-.62 ||
        p.duration-p.age<def.contact+4 || p.hp<=0 || f.groundPress ||
        tableOnFloor(m,f)&&cutsTable(m.table,f,arrival,.31))return false;
      for(let length=.94;length>.25;length-=.1){
        const end=along({...p,angle},-length),finish=along({...arrival,angle},-length);
        if(!inside(m,f,finish)||!sweptMat(m,p,p,end)||fixedBetween(m,arrival,finish,.31)||
          tableOnFloor(m,f)&&cutsTable(m.table,arrival,finish,.32))continue;
        plan.end=end;plan.finish=finish;break;
      }
      if(!plan.end)return false;
    }
    if(drag) {
      const mag=Math.hypot(cmd.x,cmd.z);
      const x=mag>.32?cmd.x/mag:-Math.sin(angle), z=mag>.32?cmd.z/mag:-Math.cos(angle);
      // Test the whole swept segment, stopping short of any solid table or rope.
      let length=1.16;
      for(;length>.19;length-=.12) {
        const end={x:p.x+x*length,z:p.z+z*length};
        const finish={x:arrival.x+x*length,z:arrival.z+z*length};
        if(!sweptMat(m,p,p,end)||!inside(m,f,finish)||fixedBetween(m,arrival,finish,.31))continue;
        if(tableOnFloor(m,f) && cutsTable(m.table,arrival,finish,.31))continue;
        plan.end=end;plan.finish=finish;break;
      }
      if(!plan.end)return false;
    }
  }
  if(drag && cmd.guard && canTurnUp(m,f,p)){
    const stand=along({...plan.finish,angle},.55);
    if(inside(m,p,stand) && sweptMat(m,p,plan.end,stand)) {
      plan.rise=stand;
      plan.yaw=p.angle;
    }
  }
  return plan;
}

function entryId(m,f,p,cmd,freeMount) {
  if(cmd.act==="drag" && !cmd.neutral && ringside(m) && p?.mode==="down" &&
     f.outside===p.outside && (f.outside || !venues[m.options.venue].ring))return "leg_drag";
  if(cmd.act==="throw" && p?.mode==="down")return groundStrikeChoice(m,f,p,cmd,matOption(m,f,p));
  const local=freeMount&&cmd.act==="slam"&&groundChoice(m,f,p,cmd,matOption(m,f,p),freeMount);
  return local||matChoice(m,f,p,cmd);
}

export function previewMatEntry(m,f,p,cmd,freeMount=false) {
  const id=entryId(m,f,p,cmd,freeMount);
  return id && entryPlan(m,f,p,cmd,id);
}

function start(m,f,p,cmd,id,{state,emit}) {
  const plan=entryPlan(m,f,p,cmd,id);
  if(!plan)return false;
  const def=actions[id];
  if(plan.rise)f.stamina-=7;
  f.stamina-=def.cost;
  f.matHistory=[...(f.matHistory??[]).slice(-1),id];
  f.angle=plan.angle;
  f.buffer=p.buffer=f.combo=p.combo=null;
  f.runTicks=f.rebound=0;
  const active=f.activePressId;
  f.activePressId=cmd.pressId??null;
  state(f,"mat",def.end,id,p.slot);
  state(p,"grounded",def.end,id,f.slot);
  f.activePressId=active;
  f.matPlay=p.matPlay=plan;
  Object.assign(emit(m,id==="pull_out"||id==="leg_drag"||id==="hair_drag"||def.event==="kick"?"clutch":"takeoff",f,p,def.name),{mat:true,move:id});
  matReceipt(m,f,cmd,"started",undefined,{move:id,actionInstance:f.actionInstance});
  return true;
}

// A strike entered while the rival is falling belongs to that knockdown.
// Recheck the target, landing space and cost before spending it. Never turn
// a lost ground opportunity into a standing attack, or track a new target.
function onTheWayDown(m,f,p,input,api) {
  if(m.players.length!==2 || m.options.mode==="training")return false;
  const prior=f.groundPress;
  const fresh=["punch","kick","grapple","fly"].includes(input.act) && (input.pressedAt===m.tick || input.landing===true);
  if(!prior && !fresh)return false;
  const active=p?.mode==="down" && !p.wake && !p.eliminated && !m.standCount &&
    !input.run && !f.eliminated && (f.mode==="ready" || f.mode==="attack" &&
      f.target===p.slot && f.duration-(f.age+1)<=22 && f.hit);
  const cancel=reason=>{
    delete f.groundPress;
    matReceipt(m,f,prior,"canceled",reason);
    for(const press of prior.ride??[])inputReceipt(f,m.tick,press,"canceled",reason);
  };
  const continuing=prior && active && p.slot===prior.target && m.tick<=prior.until && p.age>=prior.age;
  const follow=continuing && prior.id==="mount" && fresh && ["punch","kick"].includes(input.act);
  if(follow) {
    // Preserve the same three buttons even if the entire burst arrives
    // before the opponent settles. A fall is never an extra strike window.
    const ride=prior.ride??(prior.ride=[]),body=input.act==="kick";
    const available=f.stamina-actions.mount.cost-ride.reduce((n,b)=>n+(bodyPress(b)?5:4),0);
    const reason=ride.length===blows.length?"queue-full":available<(body?5:4)?"stamina":"landing";
    if(reason==="landing")ride.push({...input,body});
    matReceipt(m,f,input,reason==="landing"?"queued":"rejected",reason,{depth:ride.length});
    input.act=null;
  } else if(prior && (!continuing || input.act || input.guard && !prior.guard))cancel("interrupted");
  if(!active)return false;
  if(fresh && !follow && (p.age<24 || f.mode!=="ready")) {
    const id=matChoice(m,{...f,mode:"ready"},{...p,age:Math.max(24,p.age)},input);
    if(!id || f.stamina<actions[id].cost) {
      if(input.landing) {
        matReceipt(m,f,input,"rejected",id?"stamina":"landing-unavailable");input.act=null;
      }
      return false;
    }
    f.buffer=null;
    f.groundPress={...input,target:p.slot,age:p.age,until:m.tick+26,id};
    matReceipt(m,f,input,"queued","landing",{move:id});
    input.act=null;
    return false;
  }
  if(!f.groundPress || p.age<24 || f.mode!=="ready")return false;
  delete f.groundPress;
  if(matChoice(m,f,p,prior)!==prior.id || !start(m,f,p,prior,prior.id,api)) {
    cancel("target-changed");
    return false;
  }
  if(prior.ride)f.rideInputs=prior.ride;
  matReceipt(m,f,prior,"started",undefined,{move:prior.id,actionInstance:f.actionInstance});
  return true;
}

// Both seats advance in one pass, before the ordinary input loop. Return a
// bit mask including released seats so the same press cannot be spent twice.
export function advanceMat(m,inputs,api,freeMount=false) {
  if(m.version<39)throw new RangeError("Historical mat authority must use its archive");
  if(m.intermission || m.phase!=="live" || m.pin || m.lock)return 0;
  const {emit,state,ready,terminal,damage}=api;
  const f=m.players.find(a=>a.mode==="mat");
  if(!f) {
    for(const a of m.players) {
      if(m.options.equipmentPolicy && heldPiece(m,a.slot))continue;
      const p=m.players.length===2?m.players[1-a.slot]:api.nearest(m,a),cmd=inputs[a.slot];
      if(onTheWayDown(m,a,p,cmd,api))return (1<<a.slot)|(1<<p.slot);
      // Local-only opt-in; ordinary match authority never selects this ID.
      const id=entryId(m,a,p,cmd,freeMount);
      if(id && start(m,a,p,cmd,id,api))return (1<<a.slot)|(1<<p.slot);
    }
    return 0;
  }
  const p=m.players[f.target], def=actions[f.action];
  const mask=(1<<f.slot)|(p?1<<p.slot:0);
  if(f.eliminated || p?.eliminated || !def || !f.matPlay || p?.mode!=="grounded" || p.target!==f.slot || !freeMount&&Object.hasOwn(groundMoves,f.action)) {
    if(!f.eliminated)ready(f);
    if(!p?.eliminated && p?.mode==="grounded" && p.target===f.slot) {state(p,"down",43);p.landed=true;return mask;}
    return 1<<f.slot;
  }
  const cmd=inputs[f.slot],defense={...inputs[p.slot]};
  if(defense.act==="kick") {
    const move=matKick(m,p);
    if(move) {
      defense.act=move==="Roll"?"dodge":"grapple";
      if(move==="Bridge")defense.guard=true;
      else if(freeMount && f.matPlay.freestyle && move==="Kick off")defense.guard=false;
    }
    p.inputFeedback={tick:m.tick,pressedAt:defense.pressedAt??m.tick,act:"kick",
      status:move?"started":"rejected",reason:move??"recovering"};
  }
  const t=++f.age;
  p.age=t;
  p.guard=!!defense.guard && p.stamina>1;
  const g={...f.matPlay},id=g.id;
  const pull=id==="pull_out", drag=id==="hair_drag", mount=id==="mount";
  const legs=id==="leg_drag",drop=!pull&&!drag&&!legs;
  const release=(escape=false)=>{
    ready(f);
    state(p,"down",escape?43:54);
    p.landed=true;
    p.matSafeUntil=m.tick+100;
    if(escape) {
      state(f,"stun",22);
      Object.assign(emit(m,"escape",p,f,"Slipped free"),{mat:true,move:id});
    }
  };
  const reversal=freeMount && mount && defense.guard && defense.act==="grapple" &&
    freeMountReversalOpen(p,g,t);
  if(freeMount && mount && g.landed && !g.evade && !g.bridge && !reversal) {
    advanceFreeMount(m,f,p,g,cmd,defense,{release,terminal,damage,emit,
      receipt:(actor,command,status,reason,details)=>matReceipt(m,actor,command,status,reason,details)});
    return mask;
  }
  if(mount && (g.bridge || reversal || defense.guard && defense.act==="grapple" && bridgeOpen(m,p,t))) {
    if(!g.bridge) {
      cancelRide(m,f,g,"escaped");
      if(reversal) {
        if(cmd.act)matReceipt(m,f,cmd,"rejected","reversed",{move:cmd.act});
        if(g.freeStrike)matReceipt(m,f,g.freeStrike.press,"canceled","reversed",{move:g.freeStrike.move});
        g.freeStrike=g.freeHold=null;
        matReceipt(m,p,defense,"started",undefined,{move:"bridge_escape",actionInstance:p.actionInstance});
      }
      g.bridge=bridgePath(m,f,p,g,t);
      g.queued=null;
      p.stamina-=9;
      p.hype=Math.min(100,p.hype+6);
      f.duration=p.duration=t+27;
      Object.assign(emit(m,"reversal",p,f,"Bridge escape"),{mat:true,move:"bridge_escape"});
    }
    position(f,g.arrival,g.bridge.end,ease((t-g.bridge.t)/21));
    f.matPlay=p.matPlay=g;
    if(t>=f.duration) {
      state(f,"stun",18);
      ready(p);
      p.matSafeUntil=m.tick+64;
    }
    return mask;
  }
  if(m.players.length>2 && (t<def.contact || mount && t<blows.at(-1))) {
    const helper=m.players.find(a=>a!==f && a!==p && !a.eliminated && a.mode==="ready" &&
      a.outside===f.outside && a.stamina>=7 && distance(a,f)<1.38 &&
      (m.options.mode!=="tag" || a.slot%2===p.slot%2) &&
      ["action","grapple"].includes(inputs[a.slot]?.act));
    if(helper){
      helper.stamina-=7;
      release(true);
      emit(m,"save",helper,p,"Broke up the hold");
      return mask|(1<<helper.slot);
    }
  }
  const roll=(defense.act==="action"||defense.act==="dodge");
  if(!g.evade && t<def.contact-3 && roll && p.stamina>=5) {
    if(!drop) {p.stamina-=5;release(true);return mask;}
    const dir=defense.x*Math.cos(p.angle)-defense.z*Math.sin(p.angle);
    const preferred=Math.sign(dir)||g.side;
    const sides=dir?[preferred]:[preferred,-preferred];
    for(const side of sides) {
      const end={x:g.origin.x+Math.cos(p.angle)*side*.92,
        z:g.origin.z-Math.sin(p.angle)*side*.92};
      if(!sweptMat(m,p,g.origin,end))continue;
      p.stamina-=5;g.evade=t;g.roll=side;g.escapeEnd=end;break;
    }
  }
  if(g.evade) {
    cancelRide(m,f,g,"escaped");
    position(p,g.origin,g.escapeEnd,ease((t-g.evade)/15));
  }
  position(f,g.from,g.arrival,ease((t-(drop?4:0))/(def.contact-(drop?4:0))));
  f.angle=g.angle+Math.atan2(Math.sin(g.facing-g.angle),Math.cos(g.facing-g.angle))*ease(t/def.contact);
  if((drag||pull||legs) && t>=def.contact) {
    const k=ease((t-def.contact)/(def.end-def.contact-9));
    position(p,g.origin,g.end,k);position(f,g.arrival,g.finish,k);
    if(g.rise && t>45) {
      const u=ease((t-45)/(def.end-45));
      position(p,p,g.rise,u);
      p.angle=g.yaw+Math.atan2(Math.sin(g.angle-g.yaw),Math.cos(g.angle-g.yaw))*u;
    }
    if(pull && k>.42)p.outside=true;
    if((drag && t<46 || legs && t<60) && t>def.contact && defense.act==="grapple") {
      release(true);return mask;
    }
    if(legs && t===def.contact)f.hype=Math.min(100,f.hype+moves.leg_drag.hypeValue);
    if(t===def.contact)Object.assign(emit(m,"grip",f,p,def.name),{mat:true,move:id});
  }
  // Store only intentional button edges, including taps during the pounce.
  // Only the committed beat is public. A defense wipes the remaining orders.
  const burst=mount && (m.options.mode!=="training" || m.options.drill==="thunder");
  if(burst && !g.evade && t<=blows.at(-1)) {
    const tail=f.rideInputs??(f.rideInputs=[]);
    if(cmd.act==="dodge") {
      for(const press of tail)inputReceipt(f,m.tick,press,"canceled","defense");
      tail.length=0;
      if(g.queued-t>10) {
        if(g.press)inputReceipt(f,m.tick,g.press,"canceled","defense");
        g.queued=null;g.press=null;
      }
      matReceipt(m,f,cmd,"started","defense",{move:"mount-cancel",actionInstance:f.actionInstance});
    }
    if(["punch","kick"].includes(cmd.act)) {
      const free=blows.filter(n=>n>=t && n!==g.queued).length-tail.length;
      const cost=(g.queued?(g.body?5:4):0)+tail.reduce((sum,b)=>sum+(bodyPress(b)?5:4),0);
      const body=cmd.act==="kick";
      const reason=free<=0?"queue-full":cost+(body?5:4)>f.stamina?"stamina":"mount";
      if(reason==="mount")tail.push({...cmd,body});
      matReceipt(m,f,cmd,reason==="mount"?"queued":"rejected",reason,
        {move:body?"mat_body_hook":"mounted-strike",depth:tail.length});
    }
    if(g.landed && !g.queued && tail.length && f.stamina<(bodyPress(tail[0])?5:4))cancelRide(m,f,g,"stamina");
    if(g.landed && !g.queued && tail.length) {
      g.queued=blows.find(n=>n>=t);
      g.queuedAt=t;
      const press=tail.shift();
      g.body=bodyPress(press);
      g.press=press;
    }
  }
  if(mount && g.landed && t>def.contact) {
    const beat=blows.find(n=>n>=t), danger=beat && beat-t<=10;
    // Retain one deliberate press until the next beat. A cue painted near
    // the end of a beat must not eat a tap while the next frame catches up.
    const body=cmd.act==="kick";
    if(!burst && beat && (cmd.act==="punch" || body) && f.stamina>=(body?5:4) && g.queued!==beat) {
      g.queued=beat;g.queuedAt=t;
      g.body=body;
      g.press={...cmd};
      matReceipt(m,f,cmd,"queued","mount",{move:body?"mat_body_hook":"mounted-strike"});
    }
    if((defense.act==="grapple"||defense.act==="dodge") && p.stamina>=6 &&
        !danger && t<=blows.at(-1)) {
      // A strike can move from the queue into g.press on this very tick.
      // Close that local copy before state() clears the previous plan.
      cancelRide(m,f,g,"escaped");
      p.stamina-=6;release(true);return mask;
    }
  }
  const follow=mount && g.queued===t;
  if((drop && t===def.contact) || (pull && t===def.end-9) || follow) {
    const body=follow && g.body;
    const finale=burst && follow && t===blows[2] && g.impacts?.length===3 &&
      g.impacts.slice(1).every(hit=>!hit.block) && !!g.impacts[1].body===!!body && !!g.impacts[2].body!==!!body;
    const name=finale?(body?"Rib Rattler":"Thunder Roll"):body?"Mounted body hook":follow?"Mounted strike":def.name,zone=follow&&!body?"head":def.zone??"body";
    const before=p.hp,guard=defense.guard && p.stamina>=4;
    if(follow){f.stamina-=body?5:4;g.queued=null;}
    const miss=!!g.evade && distance(p,g.origin)>.28;
    const result=miss?"evade":guard?"block":"hit";
    if(burst && (guard || miss)) {
      // The current beat still receives its contact result; only later
      // physical presses are cancelled by the defender's successful answer.
      for(const press of f.rideInputs??[])inputReceipt(f,m.tick,press,"canceled",guard?"blocked":"escaped");
      if(f.rideInputs)f.rideInputs.length=0;
    }
    g.landed=!miss;
    if(freeMount && mount && g.landed && !g.evade)g.freestyle=true;
    if(miss) {
      f.stamina=Math.max(0,f.stamina-7);
      f.duration=p.duration=t+32;
    } else if(guard) {
      p.stamina-=4;p.blocks++;
    } else {
      p.hp=Math.max(0,p.hp-damage(m,f,p,{damage:finale?10:body?7:follow?6:def.damage},"ground"));
      f.hits++;f.hype=Math.min(100,f.hype+(follow?3:7));
      p.poise=Math.max(0,p.poise-(body?9:follow?5:13));
      if(body)p.stamina=Math.max(0,p.stamina-3);
      stressKit(p,follow?.04:.11);
    }
    const side=follow && t===66?-g.side:g.side;
    const type=miss?"miss":guard?"block":follow?"punch":def.event??"dive-hit";
    const event=resolveStrike(emit(m,type,f,p,name),f,p,result,before);
    Object.assign(event,{mat:true,move:body?"mat_body_hook":follow?(side>0?"mat_right":"mat_left"):id,
      zone,side,impulse:miss?0:guard?.36:finale?1.28:body?.84:follow?.67:def.impulse??1.12});
    if(follow && g.press) {
      matReceipt(m,f,g.press,"started",undefined,{move:event.move,actionInstance:f.actionInstance});
      g.press=null;
    }
    if(id==="senton") {
      event.flight="crash";
      if(event.deck)event.deck=[g.arrival.x,g.arrival.z,1.23];
    }
    if(result==="hit")stampSurfaceImpact(m,event,p,follow||def.zone?"ground-strike":"ground-landing");
    if(!miss) {
      if(finale && !guard) {
        event.pressure=3;
        event.mountFinish=true;
        g.finale=t;
      }
      g.impact=t;g.block=guard;
      const contact={t,block:guard,...(body?{body:true}:{})};
      if(follow)contact.queuedAt=g.queuedAt;
      g.impacts=[...(g.impacts??[]),contact];
      p.reaction={t:m.tick,angle:f.angle,mode:"reel",zone,side,impulse:event.impulse,
        duration:16,travel:0,settle:12};
      if(follow&&!body&&!guard) {
        const wear=[...(p.wear??[0,0])],i=side>0?1:0;
        wear[i]=Math.min(1,wear[i]+(burst?(finale?.52:.39):.3));p.wear=wear;
        if(wear[i]>=.44) {event.mark=true;leaveMark(m,{...p,...along(p,-1.52)},side,wear[i]);}
      }
    }
    if(p.hp<=0) {
      release();terminal(m,f,p);return mask;
    }
    if(result==="hit" && !follow)g.credit=true;
  }
  f.matPlay=p.matPlay=g;
  if(t>=f.duration) {
    if(g.rise) {
      state(f,"grip",86,null,p.slot);
      state(p,"held",86,null,f.slot);
      f.rear=p.rear=true;
      f.switches=p.switches=1;
      emit(m,"switch",f,p,"Drawn up into rear control");
      return mask;
    }
    release();
    if(g.finale)api.qualify(m,f,"mount-finish");
    if(g.credit)api.qualify(m,f,pull?"pull-out":"mat-hit");
  }
  return mask;
}
