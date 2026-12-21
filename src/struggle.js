// src/struggle.js
import {enteringCover,canKickOut} from "./pin.js";
import {sample} from "./initiative.js";
import {hasReserve,reserveTicks} from "./endurance.js";
import {beatOpen,gripTicks} from "./chain.js";
import {inputReceipt} from "./command-queue.js";

export const liveStruggle=m=>m.version>=24 && (m.options.mode!=="training" || m.options.drill==="breakout" || m.version>=26 && m.options.drill==="clutch");
const tapKeys=new Set(["punch","kick","grapple","action","jump","dodge"]);
export function resistance(m,f,kind) {
  const opponent=m.players[f.target];
  const spent=Math.max(0,1-f.stamina/72),winded=Math.max(0,1-f.poise/80);
  const damage=1-f.hp/100;
  const fatigue=.52*damage+.25*spent+.14*winded+.09*Math.min(1,f.falls/5);
  const leverage=((opponent?.stats.power??80)-f.stats.technique)/150;
  const pinned=kind==="pin",tie=kind==="grip";
  // Freeze the target when the hold is secured. Damage or stamina ticks
  // during the count cannot move the finish line after a successful tap.
  const out=reserveTicks(m)===0 && (f.hp<=0 || (f.hp<8 && (spent>.72 || winded>.85 || f.falls>=4)));
  const need=tie ? Math.max(3,Math.round(3+3*fatigue+leverage+(f.rear?.5:0))) :
    Math.max(5,Math.round((pinned?5:7)+10*fatigue+2*leverage));
  return {kind,need,out,points:0,last:-99};
}
export function struggle(m,f,kind,input,beat=false) {
  const initial=f.breakout?.kind===kind?f.breakout:resistance(m,f,kind);
  f.breakout=initial;
  const tap=tapKeys.has(input.act) || m.version>=31 && ["headbutt","throw"].includes(input.act);
  if(initial.out || !tap || m.tick-initial.last<3) {
    if(m.version>=31 && input.act)inputReceipt(f,m.tick,input,"rejected",
      initial.out?"exhausted":!tap?"unavailable":"too-fast");
    return false;
  }
  const bonus=beat && m.tick-(initial.bonus??-99)>18;
  // Paced input harvests up to two elapsed slots. The first press earns one.
  // Mixing styles or tapping early can never spend the same three ticks twice.
  const slots=m.version>=26 && input.paced && initial.points && m.tick-initial.last>=6?2:1;
  const points=Math.min(initial.need,initial.points+slots+Number(bonus));
  f.breakout={...initial,points,last:m.tick,...(bonus?{bonus:m.tick}:{})};
  if(m.version>=31)inputReceipt(f,m.tick,input,"started",points>=initial.need?"escaped":"struggle",
    {move:"escape-effort",points,required:initial.need});
  return points>=initial.need;
}
export function struggleBot(m,f,kind,age) {
  const skill={rookie:-1,normal:0,hard:1}[m.options.difficulty]??0;
  const start=m.tick-age;
  const timing=sample(m,f,start,18913);
  const tie=kind==="grip";
  const gap=tie?6-skill:Math.round(12-skill*2+timing*5-f.stats.technique*.036);
  const delay=tie?5+Math.floor(timing*6):16+Math.floor(timing*19);
  if(age<delay || (age-delay)%gap)return {};
  const attempt=sample(m,f,start,903);
  if(tie && attempt>.24+skill*.12+.14*f.hp/100)return {};
  // Use the actual clutch reserve. A fatigued defender at 51 HP should not
  // receive every possible CPU tap when a person in that seat could submit.
  const protectedCount=m.version>=26 && kind==="lock"?reserveTicks(m)>0:hasReserve(m,f);
  if(!tie && !protectedCount) {
    // A tired CPU has uneven tap cadence under sustained pressure. Keep
    // the same escape target and beat bonuses as the human defender.
    const spent=Math.max(0,1-f.poise/70);
    const chance=m.version>=26 && kind==="lock" ?
      .16+.0029*f.hp+.0015*f.stamina+.07*skill+.12*sample(m,f,start,716)-.095*spent:
      m.version>=25 && kind==="lock" ?
      .23+.0032*f.hp+.0012*f.stamina+.065*skill+.135*sample(m,f,start,716):
      .49+.0048*f.hp+.09*skill;
    if(sample(m,f,m.tick,217)>chance)return {};
  }
  return {act:kind==="pin"?"action":"grapple"};
}
export function breakoutCue(m,f) {
  if(!liveStruggle(m))return;
  const kind=f.mode==="held"?"grip":m.lock?.defender===f.slot?"lock":
    m.pin?.defender===f.slot?"pin":null;
  if(!kind || kind==="pin" && enteringCover(m.pin))return;
  const b=f.breakout??resistance(m,f,kind);
  const title=kind==="pin"?"Kick out":kind==="lock"?"Break hold":"Break grip";
  const owner=m.players[f.target];
  const remaining=kind==="grip" && owner?.claspAt!=null ?
    Math.max(0,owner.claspAt+gripTicks(m)-m.tick):null;
  return {...b,title,remaining,beat:kind==="lock"?beatOpen(m.lock.age+1):
    kind==="pin" && !b.out && m.tick+1-b.last>=3 &&
    m.tick+1-(b.bonus??-99)>18 && canKickOut(m.pin,m.version,Math.floor(m.pin.age)+1)};
}
