// src/tactics.js
import { blendFor } from "./spotbook.js";
import { tactic } from "./chain.js";
import { openingStep } from "./opening.js";
import { sample } from "./initiative.js";
import { calledStrike, throwChoice, choreography, standingStrike } from "./movebook.js";
import { moves } from "./league.js";
import { contactZone } from "./impact.js";
import { gripThrow } from "./grip-intent.js";
import { cadenceProbe } from "./tactical-probe.js";

// Select among the same commands a player can send. Separate random streams
// mean an extra decision never advances the pin or damage sequence.
const approaches={
  "Power wrestler":["press","clinch","press","cut"],
  "Mat technician":["clinch","cut","clinch","draw"],
  "Counter striker":["draw","cut","draw","press"],
  "All-rounder":["press","cut","clinch","draw"]
};

export function styleAt(m,f,p) {
  const epoch=Math.floor(m.tick/720);
  const plan=approaches[tactic(f.stats)][Math.floor(4*sample(m,f,epoch,1091))];
  if(m.options.strategy==="counter" && p.mode==="attack" && f.stamina>22)return "draw";
  if(m.options.strategy==="pressure" && f.stamina>42 && !p.guard)return "press";
  if(p.guard && f.scout.guard>.31)return "clinch";
  if(f.stamina<23)return "draw";
  if(p.poise<25 && f.stamina>38)return "press";
  return plan;
}

const profiles={
  // grab frequency, leg frequency, lateral movement
  press:[.39,.31,.15], cut:[.28,.61,.76], draw:[.32,.46,-.77], clinch:[.73,.23,.32]
};
const lanes=[[0,0],[0,-1],[1,0],[0,1],[-1,0],[-1,-1],[1,-1],[1,1],[-1,1]];
const signs=(m,f)=>sample(m,f,Math.floor(m.tick/240),1151)<.5?-1:1;

function recent(m,f) {
  const history=[];
  for(let i=m.events.length-1;i>=0&&history.length<6;i--) {
    const e=m.events[i];
    if(e.move && e.attacker===f.slot)history.push(e.move);
  }
  return history;
}

function selectStrike(m,f,act,range,plan,probe) {
  const last=recent(m,f);
  const zones=m.version>=14 ? new Set(last.slice(0,4).filter(k=>act==="kick" ?
    moves[k]?.animationKey==="kick" : ["jab","heavyStrike"].includes(moves[k]?.animationKey)).map(contactZone)) : null;
  // Switch height after a visible low or body kick. Weight only real
  // contacts, so a failed attempt cannot buy the CPU another opening.
  const priorKick=m.version>=15 && act==="kick" ?
    m.events.findLast(e=>e.attacker===f.slot && e.type==="kick" && e.outcome==="hit") : null;
  const previous=priorKick && contactZone(priorKick.move);
  let best, high=-Infinity;
  for(let i=0;i<lanes.length*2;i++) {
    const [x,z]=lanes[i%lanes.length];
    const cmd={act,x,z,guard:i>=lanes.length};
    const id=calledStrike(f,cmd,m.version)??standingStrike(f.id,cmd,act==="kick"?f.kicks:f.chain);
    const move=moves[id];
    if(!move || move.staminaCost>f.stamina || move.maximumRange<range-.02) continue;
    const zone=contactZone(id);
    const same=last.indexOf(id);
    const novelty=m.version>=20 && same>=0 ?
      (same===0?1.1:.26)+(m.options.strategy==="variety"?.58:0):0;
    const targetHabit=m.options.strategy==="variety" ?
      .48*last.filter(id=>contactZone(id)===zone).length/Math.max(1,last.length):0;
    const score=sample(m,f,m.tick,1350+i*109)-novelty-targetHabit-(probe?.penalty?.(act,zone)??0)+(probe?.score?.(act,zone,id)??0) - (same<0?0:same===0?1.4:.54)
      + (zones && !zones.has(zone) ? .21 : 0)
      + (zone==="leg" && plan==="cut" ? .19 : 0)
      + (m.version>=15 && act==="kick" && zone==="head" && range<=1.35 && previous!=="head" ?
        (previous ? .35 : .16) : 0)
      + (m.version>=15 && act==="kick" && zone==="body" && previous==="head" ? .28 : 0)
      + (zone==="body" && plan==="press" ? .15 : 0)
      + (i===0 ? .14 : 0)
      - (range>1.25 && act==="punch" ? .12 : 0)
      - (plan==="draw" ? move.anticipationDuration*.9 : 0);
    if(score>high) { best=cmd; high=score; }
  }
  return best;
}

export function tactics(m,f,p,range,dx,dz) {
  const opening=openingStep(m,f,p,range,dx,dz);
  if(opening)return opening;
  const plan=styleAt(m,f,p);
  const probe=cadenceProbe(m,f);
  const [grab,kick,angle]=profiles[plan];
  const sampleNow=salt=>sample(m,f,m.tick,salt);
  const side=signs(m,f);
  const blend=m.version>=22?blendFor(f):null;
  if(blend && range>1.71 && range<2.22 && f.runTicks>18 && f.stamina>=22 &&
     sampleNow(1886)<.24)return {act:"punch",run:true,x:dx*.2,z:dz*.2};
  if(range>1.38) {
    if(range>5.5)return;
    const run=plan==="press"||range>3.8||f.runTicks>14;
    const drift=angle*side*(probe?.closeGap ? .16:(run?.38:1));
    return {x:dx-dz*drift,z:dz+dx*drift,run};
  }
  if(f.runTicks>18 || f.rebound>0) {
    const r=sampleNow(2443);
    return {act:r<.33?"kick":r<.67?"punch":"grapple",run:true,x:dx*.2,z:dz*.2};
  }
  // A short exit buys room to change the next approach. Never back
  // away through the ropes or let a defensive rhythm repeat indefinitely.
  if(!probe?.closeGap && plan==="draw" && p.mode==="ready" && range<1.2 && sampleNow(2287)<.31 &&
     m.tick-(f.lastExit??-100)>100) {
    f.lastExit=m.tick;
    return {x:-.47*dx+.75*dz*side,z:-.47*dz-.75*dx*side};
  }
  // If a rival has turned aside two committed shots, mix in a low
  // approach or a tie-up. Only react to exchanges actually observed.
  if(m.version>=14 && p.mode==="ready" && range<1.23 && sampleNow(1103)<.64 &&
      m.events.filter(e=>e.type==="parry" && e.attacker===f.slot && e.defender===p.slot).length>=2)
    return sampleNow(1107)<.46 ? {act:"grapple"} : {act:"kick",z:1,x:side};
  const choice=sampleNow(3229);
  if(range<=1.38 && !["attack","jump","dodge"].includes(p.mode) &&
    choice < grab+(probe?.grabBias??0)+(blend?(blend[2]-5)*.028:0)+(p.guard?.32:0)-(f.scout.grip>.5?.09:0))return {act:"grapple"};
  if(p.mode==="attack" && !p.hit && p.age>5 && range<1.32 && sampleNow(8211)<.24)
    return {guard:true};
  const leg=sampleNow(2017)<kick+(probe?.kickBias??0)+(range>1.24?.22:0)+(blend?(blend[1]-blend[3])*.029:0);
  if(blend && f.stamina>=14 && !probe?.score && sampleNow(2077)<.57)
    return {act:leg?"kick":"punch",x:.23*dx-.18*dz*side,z:.23*dz+.18*dx*side};
  return selectStrike(m,f,leg?"kick":"punch",range,plan,probe)
    ??selectStrike(m,f,"punch",range,plan,probe);
}

function releaseLevel(m,f,p) {
  if(!p)return {};
  const prev=recent(m,f);
  const probe=cadenceProbe(m,f);
  const seen=new Set(m.events.filter(e=>e.type==="throw"||e.type==="signature")
    .map(e=>choreography(e.move)));
  const options=lanes.slice(0,5);
  if(m.options.mode!=="training" && sample(m,f,f.throws+m.tick,807)<.66)
    options.push([.14*signs(m,f),.17]);
  const ids=new Set();
  let high=-Infinity,best={};
  for(const [i,[x,z]] of options.entries()) {
    // Preview the same CPU command the authority will commit. Aliases must
    // not buy a move extra tickets or score another button's release.
    const cmd={act:"throw",x,z,cpu:true};
    const id=gripThrow(m,f,p,cmd),move=moves[id];
    if(!move || move.staminaCost>f.stamina || ids.has(id))continue;
    ids.add(id);
    const score=sample(m,f,m.tick,3001+41*(3*i+2))+(probe?.releaseScore?.(id)??0)
      -(prev.includes(id)?1:0)-(seen.has(choreography(id))?
        (m.options.strategy==="variety"?1.15:.8):0);
    if(score>high){high=score;best=cmd;}
  }
  return best;
}

export function changeLevel(m,f,p=m.players[f.target]) {
  if(m.version>=39)return releaseLevel(m,f,p);
  if(m.version>=22 && m.options.mode!=="training" && sample(m,f,f.throws+m.tick,807)<.66)
    return {act:["kick","punch","grapple"][Math.floor(sample(m,f,m.tick,809)*3)],x:.14*signs(m,f),z:.17};
  const prev=recent(m,f);
  const seen=new Set(m.version>=14 ? m.events.filter(e=>e.type==="throw"||e.type==="signature")
    .map(e=>choreography(e.move)) : prev.map(choreography));
  let high=-Infinity, best;
  for(const [i,[x,z]] of lanes.slice(0,5).entries()) {
    for(const [n,act] of ["punch","kick","grapple"].entries()) {
      const cmd={act,x,z};
      const id=throwChoice(f.id,cmd);
      const score=sample(m,f,m.tick,3001+41*(3*i+n))
        -(prev.includes(id)?1:0)-(seen.has(choreography(id))?
          (m.options.strategy==="variety"?1.15:m.version>=14?.8:.43):0);
      if(score>high){high=score;best=cmd;}
    }
  }
  return best;
}
