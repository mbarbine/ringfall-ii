// src/daily.js
import {roster,unlocked,venues} from "./league.js";

const rivals=roster.filter(f=>unlocked(f)).map(f=>f.id);
const sites=Object.keys(venues);
export const utcDay=(now=Date.now())=>Math.floor(now/86400000);
const safe=n=>Number.isSafeInteger(n)&&n>0?n:0;

// The day identifies a booking, not a new rule set. Keep the same seed
// across attempts so players can learn how today's opponent reacts.
export function dailyCard(player,day=utcDay()) {
  const i=day%rivals.length;
  const rival=rivals[i]===player?rivals[(i+1)%rivals.length]:rivals[i];
  const goals=[6+day%4,2+day%2,1];
  return {day,rival,venue:sites[day%sites.length],goals,seed:Math.imul(day,0x9e3779b1)>>>0};
}
export function readDaily(data,day) {
  const same=data?.day===day;
  return {day,attempts:same?safe(data.attempts):0,
    best:[0,1,2].map(i=>same?safe(data.best?.[i]):0),
    cleared:safe(data?.cleared),streak:data?.cleared>=day-1?safe(data.streak):0,
    record:safe(data?.record),crowns:safe(data?.crowns)};
}
export function stars(card,progress) {
  return card.goals.map((goal,i)=>progress.best[i]>=goal);
}
export function finishDaily(data,card,m) {
  if(!m.result || m.options.mode!=="singles" || m.options.format!=="standard" ||
     m.options.seed!==card.seed || m.options.ids[1]!==card.rival ||
     m.options.venue!==card.venue || data?.day>card.day)return data;
  const next=readDaily(data,card.day),p=m.players[0];
  next.attempts++;
  next.best=next.best.map((n,i)=>Math.max(n,[p.hits,p.blocks,Number(m.result.winner===0)][i]));
  if(next.cleared!==card.day && stars(card,next).every(Boolean)) {
    next.streak=next.cleared===card.day-1?next.streak+1:1;
    next.cleared=card.day;
    next.crowns++;
    next.record=Math.max(next.record,next.streak);
  }
  return next;
}
export function progressLine(card,progress,player) {
  const top=progress.best;
  const goals=card.goals;
  const current=[Math.max(top[0],player?.hits??0),Math.max(top[1],player?.blocks??0),top[2]];
  return ["hits","blocks","win"].map((name,i)=>current[i]>=goals[i]?"✓ "+name:
    i===2?"Win":Math.min(current[i],goals[i])+"/"+goals[i]+" "+name).join(" · ");
}
