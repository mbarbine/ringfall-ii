// src/wild-card.js
// Keep the card in the replay. Only the match desk draws a new opponent.
// Counting happens after both players have resolved the current tick.
export const targets={
  flight:{name:"Air show",goal:3,task:"Land 3 aerial strikes",color:0x69d8ff},
  casts:{name:"Throwdown",goal:2,task:"Land 2 different throws",color:0xff8d52},
  arsenal:{name:"Showtime",goal:6,task:"Land 6 different moves",color:0xfece64},
  levels:{name:"Change levels",goal:3,task:"Hit head, body and leg",color:0xb493ff},
  canvas:{name:"Hard landing",goal:4,task:"Score 4 knockdowns",color:0xe66581},
};
export const rivalNames=["Kick specialist","High flyer","Grappler","Brawler"];

export function deal(card,roster,venues,previous={}) {
  const pick=(list,exclude,shift)=>{
    const options=list.filter(key=>!exclude.includes(key));
    const bank=options.length?options:list;
    return bank[(card.seed>>>shift)%bank.length];
  };
  const player=card.ids[0],rivals=roster.map(f=>f.id).filter(id=>id!==player);
  const recent=Array.isArray(previous?.rivals)?previous.rivals.slice(-3):[];
  const rival=pick(rivals,recent,0);
  const venue=pick(Object.keys(venues),[previous?.venue],8);
  const contract=pick(Object.keys(targets),[previous?.contract],16);
  const history={rivals:[...recent,rival],venue,contract};
  return {history,options:{...card,ids:[player,rival],designs:[card.designs[0],null],
    opening:contract==="flight"?"space":venues[venue].ring && contract==="casts"?"rail":"pocket",
    contract,venue,format:venues[venue].ring?"standard":"brawl",closeStart:true}};
}

export function startCard(m,contract) {
  if(typeof contract!=="string" || !Object.hasOwn(targets,contract))return;
  m.options.contract=contract;
  m.race={scores:[0,0],seen:[[],[]],last:[-99,-99]};
}

export function scoreCard(m,end,zone) {
  const {scores,seen,last}=m.race,key=m.options.contract;
  const {name,goal}=targets[key];
  if(key==="canvas") {
    for(let i=0;i<2;i++) {
      const falls=m.players[1-i].falls;
      if(falls>scores[i])last[i]=m.tick;
      scores[i]=falls;
    }
  } else for(let i=m.events.length-1;i>=0;i--) {
    const e=m.events[i];
    if(e.t!==m.tick)break;
    const who=e.attacker;
    if(e.outcome!=="hit" || !e.move || !seen[who])continue;
    const cast=e.type==="throw" || e.type==="signature";
    const aerial=e.flight || ["aerial_elbow","aerial","aerial_kick","frog_splash",
      "leg_drop","head_plunge","elbow_drop","jumping_knee"].includes(e.move);
    if(key==="casts" && !cast || key==="flight" && !aerial ||
       key==="levels" && !["kick","punch"].includes(e.type))continue;
    const tag=key==="levels"?zone(e.move):e.move;
    if(key!=="flight") {
      if(seen[who].includes(tag))continue;
      seen[who].push(tag);
    }
    scores[who]++;
    last[who]=m.tick;
  }
  // A trade that reaches the target together leaves the next point live.
  if(m.phase!=="live" || m.pin || m.standCount || m.lock ||
     Math.max(...scores)<goal || scores[0]===scores[1])return;
  end(m,m.players[scores[0]>scores[1]?0:1],name+" · "+scores.join("–"));
}

// Substitute an attack only after the opponent has independently chosen
// to enter. Preserve evasion, planned counters and earned combination links.
export function specialty(m,f,p,draw) {
  const style=f.cornerStyle,contract=m.options.contract;
  if(style==null)return;
  const d=Math.hypot(p.x-f.x,p.z-f.z),last=f.recentStrikes?.at(-1)??"";
  const pressured=m.race && m.race.scores[f.slot]<m.race.scores[p.slot];
  const chance=pressured?.60:.39;
  if(contract==="levels" && draw<chance) {
    const hit=m.race.seen[f.slot];
    if(!hit.includes("leg"))return {act:"kung",z:1};
    if(!hit.includes("head"))return {act:"kung",z:-1};
    if(!hit.includes("body"))return {act:"kung",x:1};
  }
  if((contract==="casts" || style===2 || p.guard) && d<1.16 &&
     f.stamina>=21 && draw<(contract==="casts"?.52:p.guard?.42:.30))return {act:"slam"};
  if((contract==="flight" || style===1 || d>1.28) && f.stamina>=20 && !p.guard &&
     draw<(contract==="flight"?.62:style===1?.38:.14) && !last.startsWith("skywheel"))return {act:"fly"};
  if(draw>chance || d>1.19)return;
  if(style===0 || p.guard)return {act:"kung",z:p.guard?1:0};
  if(style===1)return {act:"kung",x:last==="halo_crescent_kick"?1:-1};
  if(style===3 && d<.98 && last!=="headbutt")return {act:"headbutt"};
  return {act:"smack"};
}
