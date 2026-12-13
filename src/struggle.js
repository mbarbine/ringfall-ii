// src/struggle.js
import {sample} from "./initiative.js";
import {hasReserve,reserveTicks} from "./endurance.js";
import {beatOpen} from "./chain.js";

export const liveStruggle=m=>m.version>=24 && (m.options.mode!=="training" || m.options.drill==="breakout");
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
  if(initial.out || !tapKeys.has(input.act) || m.tick-initial.last<3)return false;
  const bonus=beat && m.tick-(initial.bonus??-99)>18;
  const points=Math.min(initial.need,initial.points+(bonus?2:1));
  f.breakout={...initial,points,last:m.tick,...(bonus?{bonus:m.tick}:{})};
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
  if(!tie && !hasReserve(m,f)) {
    // A tired CPU has uneven tap cadence under sustained pressure. Keep
    // the same escape target and beat bonuses as the human defender.
    const chance=m.version>=25 && kind==="lock" ?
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
  if(!kind)return;
  const b=f.breakout??resistance(m,f,kind);
  const title=kind==="pin"?"Kick out":kind==="lock"?"Break hold":"Break grip";
  return {...b,title,beat:kind==="lock"?beatOpen(m.lock.age+1):
    kind==="pin" && (m.pin.age+1)%60>=39 && (m.pin.age+1)%60<54};
}
