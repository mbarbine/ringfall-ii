// src/wear.js
import {flightRate} from "./flight-response.js";
import {diveProfile} from "./aerial-response.js";
// A fighter carries a bounded list of real impacts. Rewind, mirror and room
// snapshots can share old lists because each write replaces the array.
export function leaveMark(m,p,side,strength) {
  const dx=Math.sin(p.angle),dz=Math.cos(p.angle);
  const dab={t:m.tick,x:p.x+.13*dx+.09*dz*side,z:p.z+.13*dz-.09*dx*side,
    angle:p.angle+side*.56, load:strength, outside:p.outside};
  if(m.version>=22) {
    dab.delay=p.mode==="grounded"?12:34;
    dab.angle=p.angle+Math.PI+side*.64;
    dab.x=p.x+Math.sin(dab.angle)*.43;
    dab.z=p.z+Math.cos(dab.angle)*.43;
  }
  m.spots=[...(m.spots??[]).slice(m.version>=38?-31:-11),dab];
}
export function stressKit(f,amount) {
  f.fabric=Math.min(1,(f.fabric??0)+amount);
}

// Only settled hits can change a wrestler's appearance. Keep each side's
// injury and its most recent onset so a later hit cannot move an old cut.
export function recordDamage(m,serial) {
  if(m.version<38 || m.serial===serial || m.options.mode==="training")return;
  for(const e of m.events) {
    if(e.n<=serial || e.outcome!=="hit" || !(e.loss>0))continue;
    const p=m.players[e.defender];
    if(!p)continue;
    const slam=e.type==="signature" || e.type==="throw" || e.type==="dive-hit";
    const side=(e.legSide??e.side??e.branchSide??p.sell?.side??(e.n%2?1:-1))>0?1:0;
    const zone=e.zone==="head"?"head":e.zone==="leg"?"leg":"body";
    const old=p.damageMap??{},levels=[...(old[zone]??[0,0])];
    const gravity=Math.min(1.7,(e.impulse??.68)+.38*(1-p.hp/100));
    const load=Math.min(.52,.045+.106*gravity+.013*e.loss+(slam?.10:0));
    levels[side]=Math.min(1,levels[side]+load);
    const fresh=[...(old.fresh??[-10000,-10000])];
    if(zone==="head")fresh[side]=m.tick;
    if(slam){
      e.slamPower=Math.min(1.75,.7+.4*gravity+.015*e.loss+(e.branch?.18:0));
      stressKit(p,.75*load);
      if(e.deck)e.deck[2]=e.slamPower;
    } else if(zone==="leg")stressKit(p,.27*load);
    const bleed=Math.max(...(p.wear??[0,0]));
    if(slam && bleed>.52) {
      // Only transfer blood that was already present to the landing.
      e.mark=true;
      leaveMark(m,p,side?1:-1,bleed*gravity);
    }
    if(e.mark)e.bleed=Math.min(1,bleed*(.53+.54*gravity));
    p.damageMap={...old,[zone]:levels,t:m.tick,fresh};
  }
}

// A short local ramp after the reversal window ends. It changes presentation
// time only. Inputs, replays, room clocks and damage still run in fixed ticks.
export function slamRate(m,reduced) {
  if(reduced || !m || m.version<38 || m.phase!=="live" ||
     ["training","online"].includes(m.options.mode))return 1;
  const lift=m.players.find(f=>f.mode==="throw" && f.duration>=50 &&
    !f.releaseMove?.escape && !f.missedLift && f.duration-f.age<=12);
  if(lift) {
    const u=(lift.duration-lift.age)/12;
    return .31+.69*u*u;
  }
  const hit=m.events.findLast(e=>e.slamPower && e.t<=m.tick && m.tick-e.t<10);
  if(!hit){
    if(m.version<39)return 1;
    const dive=m.events.findLast(e=>e.t<=m.tick&&m.tick-e.t<8&&diveProfile(e));
    if(!dive){
      const rush=m.events.findLast(e=>e.t<=m.tick&&m.tick-e.t<6&&flightRate(e)<1);
      return rush?1-(1-flightRate(rush))*(1-(m.tick-rush.t)/6)**2:1;
    }
    const u=(m.tick-dive.t)/8;
    return 1-(1-diveProfile(dive).rate)*(1-u)**2;
  }
  const u=(m.tick-hit.t)/10;
  return .39+.61*u*(2-u);
}
