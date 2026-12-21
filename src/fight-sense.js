import {kinetic,plantedTravel} from "./kinetic-recovery.js";
// src/fight-sense.js
import {closingStrike} from "./live-wire.js";
import {quickChoice,quickStrikes} from "./first-bell.js";
import {strikeEnvelope} from "./rhythm.js";
import {opening} from "./crossfire.js";
import {pressure} from "./pressure.js";
import {fighters} from "./league.js";
import {candidate} from "./exchange-read.js";
import {moves,venues,moveAt} from "./league.js";
import {blendFor,strikes,throws} from "./spotbook.js";
import {sample} from "./initiative.js";
import {contactZone,hitBalance} from "./impact.js";
import {reachLimit} from "./exchange.js";
import {landingAt} from "./environment.js";
import {cutsTable,tableOnFloor} from "./table.js";

// Soft evidence can rank only legal neutral strikes. A direction, a
// running attack or a booked combo always takes precedence.
function intentBias(f,move,zone,d) {
  const r=f.rules>=39?f.intentRead:f.read;
  if(!r)return 0;
  const protectedHigh=r.shell*(zone==="head"?-1.2:.91);
  const quick=(.24-move.anticipationDuration)*9;
  const shortRange=d<1.05?1:.33;
  const burst=r.pace*(quick+.48*shortRange)+(r.turn??0)*quick;
  return protectedHigh+burst+r.rush*(d>1.19?move.maximumRange-.95:quick*.45);
}
const pools={punch:[],kick:[]};
for(const id of Object.keys(strikes))
  pools[moves[id].animationKey==="kick"?"kick":"punch"].push(id);
const casts=Object.keys(throws);
const clamp=n=>Math.min(1,Math.max(0,n));

// Read the two axes relative to the line of contact, not screen left/right.
// A light drift biases the choice. A deliberate direction stays a direct call.
export function situation(m,f,p,input) {
  const dx=p.x-f.x,dz=p.z-f.z,d=Math.hypot(dx,dz)||.001;
  const ux=dx/d,uz=dz/d;
  const x=input.x??0,z=input.z??0;
  const drive=x*ux+z*uz,across=x*uz-z*ux;
  const closing=((f.vx-p.vx)*ux+(f.vz-p.vz)*uz);
  const side=Math.sin(p.angle-Math.atan2(-ux,-uz));
  const v=venues[m.options.venue];
  const edge=f.outside?2.6:0;
  const room=Math.min(v.x+edge-Math.abs(p.x),v.z+edge-Math.abs(p.z));
  const near=m.objects?.some(o=>o.outside===f.outside && !o.flight && o.owner==null &&
    o.brokenAt==null && (o.x-p.x)**2+(o.z-p.z)**2<1.46**2);
  const wall=room<1.08 || near || (tableOnFloor(m,f) && cutsTable(m.table,f,p,.35));
  return {d,drive,across,closing,side,wall};
}

const salts=new Map();
function stableSalt(id) {
  if(!salts.has(id)) {
    let hash=2166136261;
    for(const c of String(id))hash=Math.imul(hash^c.charCodeAt(0),16777619);
    salts.set(id,hash);
  }
  return salts.get(id);
}
function ticket(m,f,id,index,epoch,score,cpu=false,pressedAt) {
  // Exponential race, with one independent stable stream per candidate.
  // Higher affinity increases probability without turning into a fixed list.
  // Human neutral calls retain the same weighted race: observed intent
  // changes these scores, not the button category or the legal move menu.
  // Use the action ID for new rules so adding or reordering candidates
  // cannot disturb the random stream for any existing action.
  const u=sample(m,f,epoch,m.version>=26?stableSalt(id):12739+index*257);
  const repeat=f.recentStrikes?.includes(id) || f.recentThrows?.includes(id);
  // A neutral second press can change level without changing the requested
  // button. Keep the original candidate in play for short or tired reaches.
  const prior=f.recentStrikes?.at(-1);
  const sameLine=m.version>=26 && prior && moves[prior] && moves[id] &&
    ["punch","kick"].includes(moves[id].animationKey) &&
    moves[id].animationKey===moves[prior].animationKey && contactZone(prior)===contactZone(id);
  const bid=-Math.log(1-u)*Math.exp(-score)*(repeat?16:1)*(sameLine?3.6:1);
  if(m.version>=26)candidate(m,f,id,bid,pressedAt);
  return bid;
}

export function chooseStrike(m,f,p,input,fallback) {
  if(m.version<22 || m.options.mode==="training" || input.guard ||
    f.outside!==p.outside || !["attack","stun","ready","taunt"].includes(p.mode) ||
    Math.max(Math.abs(input.x??0),Math.abs(input.z??0))>=.48)return fallback;
  const {d,drive,across,closing,side,wall}=situation(m,f,p,input);
  const epoch=f.chain+f.kicks+f.throws*17;
  // Preserve a settled wrestler's opening jab. A moving entry or an
  // opponent already in trouble is a distinct opening.
  if(!epoch && f.speed<.3 && !wall && p.mode==="ready" &&
    d>=.96 && Math.abs(drive)+Math.abs(across)<.05)return fallback;
  const weights=blendFor(f), kick=input.act==="kick";
  const pocket=clamp((1.26-d)/.52), rush=clamp(closing*.28+drive);
  const last=f.recentStrikes?.at(-1);
  const fresh=last && contactZone(last);
  let best=fallback;
  let low=ticket(m,f,fallback,100,epoch,1.62,input.cpu,input.pressedAt);
  for(const [i,id] of pools[input.act].entries()) {
    const move=moves[id],s=strikes[id];
    if(s.since>m.version || last===id || f.stamina<s.cost || d<move.minimumRange ||
      d>Math.min(move.maximumRange,reachLimit(move)+(kick?.48:.36)))continue;
    const large=s.wind>20 || Math.abs(s.coil)>.4;
    if(large && (wall || d<.88 || f.stamina<s.cost+5))continue;
    const zone=contactZone(id);
    const pressure=p.mode==="attack" && !p.hit;
    const torque=Math.sign(s.coil)*(.64*side+1.65*across);
    const opening=p.guard ? zone==="head"?-.97:zone==="leg"?.84:.32 :
      p.mode==="stun" && zone==="head"?.65:0;
    const style=weights[s.style];
    const affinity=[.55*rush+.42*(1-pocket),.86*Math.abs(across)+.56*(1-pocket),
      .74*pocket+(p.guard?.4:0),.86*pocket+(wall?.74:0)][s.style];
    const tempo=pressure?(16-s.wind)*.155:(p.mode==="stun" || rush>.38?(s.wind-15)*.09:0);
    const value=intentBias(f,move,zone,d)+2*Math.log(style/5)+affinity+opening+tempo+torque+
      (fresh===zone?-.61:.27)+(last && strikes[last]?.style===s.style?-.34:0)-
      (f.stamina-s.cost<9?1.55:0);
    const t=ticket(m,f,id,i+(kick?45:0),epoch,value,input.cpu,input.pressedAt);
    if(t<low){best=id;low=t;}
  }
  return best;
}

// Only chain a confirmed opener on the same rival. The second beat still
// needs a second press. An explicit combination keeps the authored route.
export function linkStrike(m,f,p,input,prefix,fallback) {
  const last=f.recentStrikes?.at(-1),prev=strikes[last];
  if(!prev || f.combo?.opener!==last || m.version<22 || m.options.mode==="training" || input.guard || input.run ||
     prefix.length!==1 || f.combo?.target!==p.slot || f.combo.until<m.tick ||
     f.outside!==p.outside || !["ready","stun","attack","taunt"].includes(p.mode) ||
     Math.max(Math.abs(input.x??0),Math.abs(input.z??0))>=.48)return fallback;
  const {d,drive,across,wall,closing}=situation(m,f,p,input);
  const weights=blendFor(f),first=contactZone(last);
  const epoch=61+f.chain+f.kicks*19+f.throws*139;
  let best=fallback,low=ticket(m,f,fallback,320,epoch,1.87,input.cpu,input.pressedAt);
  for(const [i,id] of pools[input.act].entries()) {
    const next=strikes[id],move=moves[id];
    if(next.since>m.version || id===last || f.stamina<next.cost || next.wind>21 || (wall && Math.abs(next.coil)>.32) ||
       d<move.minimumRange || d>Math.min(move.maximumRange,reachLimit(move)+.32))continue;
    const zone=contactZone(id);
    // Reward a counter-rotation or a change of level. A retreating rival
    // shortens the available window and favors the quicker return.
    const turn=prev.coil*next.coil<0?.87:-.43;
    const level=first!==zone?.72:-.52;
    const score=intentBias(f,move,zone,d)+turn+level+Math.log(weights[next.style]/5)+
      (prev.style===next.style?.73:0)+2*across*Math.sign(next.coil)+
      .26*drive+(16-next.wind)*(closing<0?.19:.072);
    const bid=ticket(m,f,id,330+i+(input.act==="kick"?46:0),epoch,score,input.cpu,input.pressedAt);
    if(bid<low){best=id;low=bid;}
  }
  return best;
}

export function castShape(id) {
  const profile=throws[id];
  if(!profile)return;
  const arch=/suplex|gutwrench/.test(id), turn=/side|whirl/.test(id);
  return {turn:(arch?Math.PI:turn?1.72:0)+profile.angle,reach:profile.reach};
}

// A front tie can use the open floor, feed the near side or turn toward
// scenery. Score the actual endpoint used by the room, including its rim.
export function chooseThrow(m,f,p,input,fallback) {
  if(m.version<22 || m.options.mode==="training" || input.guard || input.run ||
     Math.max(Math.abs(input.x??0),Math.abs(input.z??0))>=.48)return fallback;
  const {across,drive,wall,side}=situation(m,f,p,input);
  const brawl=m.version>=27 && m.options.format==="brawl";
  const chainFinish=m.version>=28 && f.gripLink==="inside";
  const discipline=f.slot===0?m.options.discipline:f.cornerStyle;
  if(discipline==null && !brawl && !chainFinish && !f.throws && !wall && !across && !drive && input.act!=="action")return fallback;
  const v=venues[m.options.venue],extra=f.outside?2.6:0;
  const weights=blendFor(f),epoch=31+f.throws*109+f.chain+3*f.kicks;
  let best=fallback,low=m.version>=39 && moves[fallback].staminaCost>f.stamina?Infinity:
    ticket(m,f,fallback,200,epoch,1.53,input.cpu,input.pressedAt);
  for(const [i,id] of casts.entries()) {
    const s=throws[id], shape=castShape(id);
    if(m.version>=39 && moves[id].staminaCost>f.stamina)continue;
    if((discipline!=null && s.style!==discipline) || s.since>m.version || id===f.recentThrows?.at(-1) || (f.stamina<12 && s.ticks>50))continue;
    const yaw=f.angle+shape.turn;
    const x=f.x+shape.reach*Math.sin(yaw),z=f.z+shape.reach*Math.cos(yaw);
    if(Math.abs(x)>v.x+extra-.14 || Math.abs(z)>v.z+extra-.14 ||
      (f.outside && Math.abs(x)<v.x+.18 && Math.abs(z)<v.z+.18))continue;
    const lands=landingAt(m,x,z,p.outside,yaw+Math.PI);
    const intent=drive*Math.cos(shape.turn)+across*Math.sin(shape.turn);
    const fit=input.act==="kick"?s.grip==="sleeve"||s.grip==="bridge":
      input.act==="punch"?s.grip==="collar"||s.grip==="waist":s.ticks>=50;
    const release=m.version>=28 && s.since===28?(chainFinish?2.4:1.1):0;
    const value=release+(discipline!=null?8:2*Math.log(weights[s.style]/5))+intent*3+.48*s.side*side+
      (lands?(brawl?3.8:2.65):0)+(brawl && s.damage>=18?.75:0)+(fit?1.02:0)+(p.poise<35 && s.damage>18?.65:0);
    const t=ticket(m,f,id,150+i,epoch,value,input.cpu,input.pressedAt);
    if(t<low){best=id;low=t;}
  }
  return best;
}

const fundamentals={
  punch:["jab","rail_cross","low_punch","high_punch","left_hook","right_hook","shovel_hook","uppercut","check_hook"],
  kick:["low_kick","side_kick","front_kick","calf_kick","high_kick","switch_kick","roundhouse","step_kick","arc_kick"]
};
// Keep the existing discipline selector as a candidate. Neutral repeats
// can also double up on a fast jab, change levels or exploit an open side.
// Use the tap sequence rather than the render clock as the random stream.
export function flurry(m,f,p,input,prefix,selected,called) {
  const key=input.act,last=f.recentStrikes?.at(-1);
  if(m.version<24 || !last || called || m.options.mode==="training" ||
    input.guard || input.run || Math.max(Math.abs(input.x),Math.abs(input.z))>=.48 ||
    f.outside!==p.outside || !["ready","attack","stun","taunt"].includes(p.mode))return selected;
  // Let the first two-button link teach the familiar signature pair.
  if(prefix.length===1 && f.chain+f.kicks===1 && selected!==last && !(m.version>=26 && p.guard))return selected;
  const hand=key==="punch";
  const {d,across,closing,wall,drive}=situation(m,f,p,input);
  const epoch=13*f.chain+23*f.kicks+3*p.blocks+71*f.throws;
  // Shadow-box on neutral presses beyond closing range. Select a different
  // short motion without changing the step, stamina or contact rules.
  if(m.version>=25 && d>2.25) {
    const options=hand?["jab","high_punch","left_hook","right_hook","brick_punch","swallow_high_cross","low_punch"]:
      ["calf_kick","front_kick","mirror_side_kick","low_kick","willow_low_kick","inside_calf_kick"];
    let chosen=selected,best=Infinity;
    for(const [i,id] of options.entries()) {
      const move=moves[id];
      if(id===last || move.staminaCost>f.stamina)continue;
      const bid=ticket(m,f,id,861+i,epoch,intentBias(f,move,contactZone(id),d),input.cpu,input.pressedAt);
      if(bid<best){best=bid;chosen=id;}
    }
    return chosen;
  }
  const favored=hand?f.chain%2?-1:1:f.kicks%2?-1:1;
  const changes=contactZone(last);
  const weights=blendFor(f);
  const cut=!!p.wear && p.wear[0]!==p.wear[1];
  const candidates=new Set([selected,...fundamentals[key]]);
  if(m.version>=26) {
    for(const id of pools[key]) {
      const s=strikes[id];
      if(!(s.since>m.version) && s.wind<=18 && weights[s.style]>=5 && (!wall || Math.abs(s.coil)<.36))candidates.add(id);
    }
  }
  let result=selected,min=Infinity,i=0;
  for(const id of candidates) {
    i++;
    const move=moves[id];
    if(prefix==="PPPP" && id==="uppercut")continue; // save the six-hit payoff
    if(id==="rail_cross" && !prefix)continue;
    if(!move || id===last || (m.version>=25 && d<move.minimumRange) || (move.animationKey==="kick")===hand || f.stamina<move.staminaCost ||
       d>Math.min(move.maximumRange,reachLimit(move)+(hand?.38:.55)))continue;
    const hook=id.includes("hook"),quick=id==="jab" || id==="rail_cross";
    const zone=contactZone(id), low=zone==="leg", high=zone==="head";
    const side=id==="left_hook"?-1:id==="right_hook"?1:favored;
    const near=d<.95, rush=p.mode==="attack" && !p.hit;
    const score=intentBias(f,move,zone,d)+(id===selected?2.25:0)+(zone!==changes?.43:-.22)+
      (quick?(rush?1.6:near?-.51:.64)+weights[0]*.08:0)+
      (hook?(near || wall?.79:-.39)+weights[3]*.075+.37*(side===favored)+side*across*2:0)+
      (id==="low_punch" || id==="shovel_hook"?weights[2]*.065+drive:0)+
      (high && cut && (p.wear[1]-p.wear[0])*side>0?.49:0)+
      (p.guard?high?-.98:low?1.1:.52:p.mode==="stun" && high?.91:0)+
      (low && p.speed>1?.72:0)+(prefix.length>=2 && move.damage>=10?.6:0)+
      (closing<-.2 || f.stamina<18 ? (11-move.staminaCost)*.27:0);
    const open=m.version>=26 && p.guard && contactZone(last)==="head" ? high?-1.45:1.65 : 0;
    const bid=ticket(m,f,id,511+i,epoch,score+open,input.cpu,input.pressedAt);
    if(bid<min){result=id;min=bid;}
  }
  return result;
}

// Rules 27. Estimate the gap on the contact frame, before either wrestler
// commits to anything new. Lateral motion and retreat have a short horizon.
// Physical collision, guard and dodge still resolve on the actual frame.
export function forecast(f,p,move,d,away,cross) {
  const wind=move.anticipationDuration;
  const kick=move.animationKey==="kick";
  const reach=Math.min(reachLimit(move),
    strikeEnvelope(move,wind,fighters[f.id].physics,false,p.guard));
  const stride=kick?.55:.38;
  const close=kick?reachLimit(move)<1?.81:.99:/uppercut|head_bop/.test(move.id)?.73:
    ["jab","rail_cross","high_punch"].includes(move.id)?1.05:.86;
  const step=d<=move.maximumRange?Math.max(0,Math.min(stride,d-close)):0;
  const horizon=Math.min(.18,wind)*.66;
  const lateral=Math.abs(cross*horizon);
  const separation=Math.hypot(Math.max(.12,d-step+away*horizon),lateral);
  return {wind,reach,margin:Math.min(reach-separation,.62-lateral,move.maximumRange-d)};
}

// In a rapid neutral burst prefer a compact, affordable return instead of
// exhausting the fighter on long, unconfirmed swings. Normal contact, guard,
// stamina, knockdown and explicit recipe rules still apply to every attempt.
const lightKicks=["heel_calf_kick","curb_low_kick","pearl_side_kick","sparrow_low_kick","rattle_calf_kick"];
function continuousKick(m,f,p,input,d,discipline) {
  const practice=m.options.mode==="training" && m.options.drill==="ten";
  if(input.act!=="kick" || input.pressedAt==null || input.guard || input.run ||
     Math.hypot(input.x,input.z)>=.48 || f.outside!==p.outside ||
     (!practice && (m.options.mode==="training" || !p.guard && d<=2.25 ||
       f.kicks===0 || input.pressedAt===m.tick && f.read?.pace<.22)))return;
  const ids=discipline!=null?quickStrikes[discipline].slice(2).map(row=>row[0]):lightKicks;
  for(let i=0;i<ids.length;i++) {
    const id=ids[(i+f.kicks)%ids.length];
    if(moves[id].staminaCost<=f.stamina && id!==f.recentStrikes?.at(-1))return id;
  }
}
export function assistedStrike(m,f,p,input,prefix,base,booked) {
  const discipline=f.slot===0?m.options.discipline:f.cornerStyle;
  const close=closingStrike(m,f,p,input,prefix,booked,discipline);
  if(close) {
    candidate(m,f,close,0,input.pressedAt);
    return close;
  }
  if(m.version>=31 && !booked) {
    const light=continuousKick(m,f,p,input,Math.hypot(p.x-f.x,p.z-f.z),discipline);
    if(light) {
      // The compact route is deterministic. Keep its original press
      // visible to the local decision trace, including a queued follow-up.
      candidate(m,f,light,0,input.pressedAt);
      return light;
    }
  }
  if(m.options.mode==="training" || input.guard || input.run || booked ||
     Math.max(Math.abs(input.x??0),Math.abs(input.z??0))>=.48 ||
     f.outside!==p.outside || !["ready","stun","taunt","attack"].includes(p.mode))return base;
  const {d,drive,across,wall,side}=situation(m,f,p,input);
  const hand=input.act==="punch",last=f.recentStrikes?.at(-1);
  const blend=blendFor(f);
  const ux=(p.x-f.x)/d,uz=(p.z-f.z)/d;
  const away=p.vx*ux+p.vz*uz,cross=p.vx*uz-p.vz*ux;
  const brawl=m.options.format==="brawl";
  const count=f.chain+f.kicks;
  const fast=p.mode==="attack" && !p.hit;
  const reply=opening(m,f,p);
  const quiet=!reply && !p.guard && !fast && !wall && !brawl && Math.hypot(p.vx,p.vz)<.48;
  const affordable=moves[base]?.staminaCost<=f.stamina;
  // Preserve the familiar opening pair and allow a distant practice swing.
  const immediate=m.version>=31 && input.pressedAt!=null && d<=2.25;
  // Respect the practised stationary jab and deliberately delayed second
  // beat. Bursts entered during startup go through the fast path below.
  if(discipline==null && immediate && affordable && !fast && !reply && !wall && !brawl) {
    if(!count && f.speed<.3 && p.mode==="ready" && d>=.96 && d<=1.32 &&
       moves[base].anticipationDuration<=.185)return base;
    if(quiet && count===1 && prefix.length===1 && (input.pressedAt>(p.reaction?.t??m.tick) ||
       last==="jab" && base==="rail_cross") &&
       moves[base].anticipationDuration<=.30)return base;
  }
  if(discipline==null && !immediate && quiet && affordable && ((!count && d>=.96 && f.speed<.3 && p.mode==="ready" && d<=1.32) ||
     (count===1 && prefix.length===1 && last!==base)))return base;
  if(d>2.25)return flurry(m,f,p,input,prefix,base,false);
  const prior=pressure(m,f,p);
  const previous=m.events.findLast(e=>e.attacker===f.slot && e.defender===p.slot && e.outcome);
  const blocked=previous?.outcome==="block" && m.tick-previous.t<95;
  const level=prior?.zone ?? (blocked?contactZone(previous.move):last && contactZone(last));
  const epoch=23*count+71*f.throws+11*p.slot;
  const menu=new Set([base,...fundamentals[input.act],...pools[input.act]]);
  const pocket=d<1.04;
  const committed=fast?Math.ceil(((m.version>=33?moveAt(p.action,m.version):moves[p.action])?.anticipationDuration??.3)*60)-p.age:Infinity;
  const choice=[];
  let bestMargin=-Infinity;
  for(const id of menu) {
    const a=m.version>=33?moveAt(id,m.version):moves[id],s=strikes[id];
    if(!a || s?.since>m.version || a.staminaCost>f.stamina ||
       (a.animationKey==="kick")===hand || d<a.minimumRange ||
       (!prefix && id==="rail_cross") || (prefix==="PPPP" && id==="uppercut"))continue;
    const {margin,wind}=m.version>=28?leadStep(m,f,p,a,d):forecast(f,p,a,d,away,cross);
    const zone=contactZone(id),ticks=wind*60;
    const broad=ticks>20 || Math.abs(s?.coil??0)>.41;
    if(broad && (wall || d<.88 || f.stamina<a.staminaCost+4))continue;
    const quick=Math.min(1,(16-ticks)/6);
    const compact=/hook|uppercut|low_punch|palm|calf|shin/.test(id);
    const heavy=a.damage>=12;
    const closeOut=p.poise<30 || p.mode==="stun" && p.duration-p.age>=ticks;
    const style=s?1.65*Math.log(blend[s.style]/5):.38;
    const bias=s?[drive*.72+.4*quick,Math.abs(across)*2+Math.abs(cross)*.14,
      (p.guard?.54:0)+(pocket?.53:0),Number(wall)*.82+Number(brawl)*.82+Number(pocket)*.51][s.style]:0;
    const turn=id==="left_hook"?-1:id==="right_hook"?1:Math.sign(s?.coil??0);
    const aims=turn*(across*2.3+.54*side+.12*cross);
    const pace=fast?(ticks<=committed?1.3:0)+quick*.83:quick*(away>.55?.94:.18);
    const follow=prior?.pressure===2 && level!==zone?1.85:0;
    const fresh=zone===level?(blocked?-2:-.67):.3;
    const cost=Math.max(0,12-f.stamina+a.staminaCost)*.27;
    const impact=(heavy?1:-.25)*((closeOut?.88:0)+(brawl?.52:0)+(wall?.32:0));
    const counter=reply && ticks<=reply.ticks ? 1.4+quick*.6:0;
    const change=m.version>=28 && prior && level!==zone ? 1.12:0;
    const risk=m.version>=28 ? Math.max(0,.155-margin)*5.6+
      Math.max(0,wind-.2)*Math.min(10,3+Math.abs(cross)*3+Math.max(0,away)*3):0;
    // Keep conventional left and right hooks in the close rotation next
    // to the short style-specific attacks, without changing their reach.
    const classic=m.version>=38 && pocket && !fast && !reply && /^(left_hook|right_hook|low_punch|high_punch)$/.test(id)?
      1.7+(turn && turn!==Math.sign(strikes[last]?.coil??0)?1.42:0):0;
    const score=classic+counter+change-risk+style+bias+aims+pace+follow+fresh+impact-cost+intentBias(f,a,zone,d)+
      (pocket && compact?.69:0)+(id===base?1.65:0)+(p.guard && zone!=="head"?.76:0)+
      (pocket && id.includes("hook")?.53:0)+(s?.since>=27?.75:0);
    bestMargin=Math.max(bestMargin,margin);
    choice.push({id,score,margin,zone,ticks});
  }
  // Avoid dropping a tired player's input if only the last move is legal.
  const inRange=choice.filter(c=>c.margin>=(bestMargin>=0?0:bestMargin-.035));
  // A live reply should use the remaining clock, even when another
  // strike has a higher style score. A firm direction still wins.
  const timely=m.version>=29 && reply ? inRange.filter(c=>c.margin>=0 &&
    Math.ceil(moves[c.id].anticipationDuration*60)<=reply.ticks):[];
  // On a real block or whiff, prefer a legal same-button answer that
  // arrives before the attacker is free to move. Never extend the window.
  const early=kinetic(m) && timely.length && p.mode==="attack" ?
    timely.filter(c=>Math.ceil(moves[c.id].anticipationDuration*60)<p.duration-p.age):[];
  const eligible=early.length?early:timely.length?timely:inRange;
  const contested=fast || reply;
  // Keep the long straight-punch route light enough to reach its sixth
  // button. A player can still steer into a power move at any time.
  const depth=contested?0:(p.guard || /^PP+$/.test(prefix))?Math.min(2,count):count;
  const family=discipline==null?null:eligible.filter(c=>strikes[c.id]?.style===discipline);
  const available=family?.length?family:eligible;
  // Repeated neutral hands mean combination punches. A quick startup alone
  // does not make an uppercut light: its full impulse can end the string
  // before the next physical press. Keep compact setup blows in rotation;
  // a called direction, live counter or earned recipe still chooses power.
  const setup=m.version>=39 && hand && !contested && /^PPP+$/.test(prefix)
    ?available.filter(c=>moves[c.id].damage<=8 && moves[c.id].knockdownStrength<=.3):[];
  // Read the same mass, fatigue and balance model as contact. This preview
  // never changes the rival: an interruption, block or escape still resolves
  // at impact, and a deliberate power call bypasses this neutral assistance.
  const heldLine=setup.filter(c=>!hitBalance(f,{...p},moves[c.id],m.tick,m.version).fall);
  const compact=heldLine.length?heldLine:setup.length?setup:available;
  const viable=immediate?quickChoice(compact,hand,depth,p.guard):compact;
  // Switch height on a confirmed neutral link when an affordable route
  // can connect. A recipe, held modifier or directed call already won above.
  const switchHeight=m.version>=28 && prior && viable.some(c=>c.zone!==level && c.id!==last);
  const alternate=viable.some(c=>c.id!==last);
  let result=base,low=Infinity;
  for(const {id,score,margin,zone} of viable) {
    if(switchHeight && zone===level)continue;
    if(alternate && id===last)continue;
    const bid=ticket(m,f,id,0,epoch,score+Math.min(.15,margin)*2,input.cpu,input.pressedAt);
    if(bid<low){result=id;low=bid;}
  }
  return result;
}

// Rules 28. Plan once at commitment. A short read of velocity or the
// remaining recoil is bounded by the existing step and contact volumes.
// No retargeting, extra reach or home-in after a dodge.
export function leadStep(m,f,p,move,d=Math.hypot(p.x-f.x,p.z-f.z)) {
  const wind=move.anticipationDuration;
  const kick=move.animationKey==="kick";
  const reach=Math.min(reachLimit(move),
    strikeEnvelope(move,wind,fighters[f.id].physics,false,p.guard));
  const ux=(p.x-f.x)/(d||1),uz=(p.z-f.z)/(d||1);
  const horizon=Math.min(.21,wind)*.84;
  let x=p.vx*horizon,z=p.vz*horizon;
  const h=p.reaction;
  if(p.mode==="stun" && h && m.tick-h.t<h.duration) {
    const remaining=h.travel*clamp(1-(m.tick-h.t)/h.duration)**3;
    x=remaining*Math.sin(h.angle);
    z=remaining*Math.cos(h.angle);
  }
  const v=venues[m.options.venue],edge=f.outside?2.6:-.22;
  const bound=(value,axis)=>Math.min(v[axis]+edge,Math.max(-v[axis]-edge,value));
  x=bound(p.x+x,"x")-p.x;
  z=bound(p.z+z,"z")-p.z;
  const along=x*ux+z*uz,across=x*uz-z*ux;
  const angle=Math.atan2(ux,uz);
  const yaw=Math.max(-.145,Math.min(.145,Math.atan2(across,Math.max(.65,d+along))));
  const close=/knee|wizard/.test(move.id)?.69:kick?reachLimit(move)<1?.81:.99:
    /headbutt|uppercut|head_bop/.test(move.id)?.73:["jab","rail_cross","high_punch"].includes(move.id)?1.05:.86;
  const stride=m.version>=35 && m.options.mode!=="training" && d<=1.5;
  const travel=!stride && d>move.maximumRange?0:Math.max(0,Math.min(stride?kick?.68:.62:kick?.55:.38,
    d+Math.max(-.13,Math.min(.24,along))-Math.min(close,reach-.102)));
  const lateral=across*Math.cos(yaw)-(d+along)*Math.sin(yaw);
  const forward=(d+along)*Math.cos(yaw)+across*Math.sin(yaw)-travel;
  const margin=Math.min(reach-Math.hypot(forward,lateral),.62-Math.abs(lateral),
    move.maximumRange-d,forward-.12);
  return {travel,angle:angle+yaw,margin,wind};
}

export function commitStep(m,f,p,input,running) {
  if(m.version<28 || m.options.mode==="training" || running || input.guard || input.run ||
     Math.max(Math.abs(input.x),Math.abs(input.z))>=.48 || f.outside!==p.outside ||
     !["ready","stun","taunt","attack"].includes(p.mode))return;
  const move=m.version>=33?moveAt(f.action,m.version):moves[f.action];
  if(!["quick","heavy"].includes(move.category) || move.id==="prop")return;
  const {travel,angle}=leadStep(m,f,p,move);
  f.angle=angle;
  f.stepIn={travel:kinetic(m)?plantedTravel(f,travel):travel,angle};
}
