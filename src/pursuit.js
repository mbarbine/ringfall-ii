// src/pursuit.js
// The second press buys one planted step along the original approach.
// The opponent's controls and future frame are never consulted.
import { moves } from "./league.js";
import { easeInOut } from "./rhythm.js";
import { tableOnFloor, cutsTable } from "./table.js";
import { sample } from "./initiative.js";
import { runnerRead } from "./runner-read.js";

export const chaseCost=4;
export const chaseLesson=m=>m.version>=29 && m.options.mode==="training" && m.options.drill==="pursuit";
export const winding=f=>f?.mode==="attack" && !f.hit && f.action?.startsWith("signature_");

// A fast double tap can arrive one tick before the first movement update.
export function initialApproach(f,p,move) {
  const d=Math.hypot(p.x-f.x,p.z-f.z);
  return {travel:d<=move.maximumRange && f.outside===p.outside?
    Math.max(0,Math.min(1.18,d-.86)):0,angle:f.angle};
}

export function chaseWindow(m,f) {
  if(m.version<29 || !winding(f) || f.stepIn?.drive || f.stamina<chaseCost ||
    m.phase!=="live" || m.intermission || m.pin || m.lock || m.standCount)return;
  const p=m.players[f.target];
  if(!p || p.eliminated || p.outside!==f.outside ||
    !["ready","stun","taunt","attack"].includes(p.mode))return;
  const wind=Math.round(moves[f.action].anticipationDuration*60);
  const left=wind-f.age;
  if(left<12 || tableOnFloor(m,f) && cutsTable(m.table,f,p))return;
  const plan=f.stepIn??initialApproach(f,p,moves[f.action]);
  const ux=Math.sin(plan.angle),uz=Math.cos(plan.angle);
  const dx=p.x-f.x,dz=p.z-f.z;
  const along=ux*dx+uz*dz,side=uz*dx-ux*dz;
  if(along<=.72 || Math.abs(side)>.57)return;
  const room=1.18-plan.travel;
  if(room<.05)return;
  return {wind,left,along,room,plan,away:p.vx*ux+p.vz*uz};
}

export function bookChase(m,f) {
  const gap=chaseWindow(m,f);
  if(!gap)return false;
  const start=Math.max(f.age,Math.floor(gap.wind*.33));
  const drive={t:m.tick,start,end:gap.wind,travel:Math.min(.34,gap.room)};
  f.stepIn={...gap.plan,drive};
  f.stamina-=chaseCost;
  return true;
}

export function chaseDistance(drive,age) {
  return drive.travel*easeInOut((age-drive.start)/(drive.end-drive.start));
}

export function advanceChase(m,f,p) {
  const drive=f.stepIn?.drive;
  if(!drive || f.age<=drive.start || f.age>drive.end || !p || f.outside!==p.outside)return;
  const ux=Math.sin(f.stepIn.angle),uz=Math.cos(f.stepIn.angle);
  // Never shove the receiver through a rail or walk the pair through a table.
  const available=Math.max(0,(p.x-f.x)*ux+(p.z-f.z)*uz-.78);
  const step=Math.min(available,chaseDistance(drive,f.age)-chaseDistance(drive,f.age-1));
  if(step<=0)return;
  const end={x:f.x+step*ux,z:f.z+step*uz};
  if(tableOnFloor(m,f) && cutsTable(m.table,f,end,.27))return;
  f.x=end.x;f.z=end.z;f.distance+=step;
}

export function chaseIntent(m,f) {
  const gap=chaseWindow(m,f);
  if(!gap || gap.left>Math.round(gap.wind*.58) || f.age%4!==0)return;
  const chance={rookie:.23,normal:.55,hard:.83}[m.options.difficulty];
  if(sample(m,f,m.tick-f.age,3813)>chance)return;
  const base=gap.plan.travel,phase=f.age/gap.wind;
  const remaining=base*(1-phase*phase*(3-2*phase));
  const backstep=gap.along-remaining+Math.min(.26,Math.max(0,gap.away)*.16);
  const p=m.players[f.target];
  if(backstep>1.005 || (!p.guard && p.mode==="ready" && gap.left<=21 && gap.along>.87))
    return {act:"action"};
}

export function chaseCue(m,f,p) {
  if(m.version<29 || m.pin || m.lock || m.intermission || m.standCount || m.result)return;
  if(winding(f)) {
    const drive=f.stepIn?.drive;
    if(drive && f.age<=drive.end)return {word:"Set",cue:"Step committed · Watch the lift"};
    const gap=chaseWindow(m,f);
    if(gap)return {word:"Pursue",cue:"Tap Action again · Pursue",fill:(gap.left-11)/(gap.wind-11)};
  }
  if(p?.target===f.slot && winding(p) && p.stepIn?.drive && f.mode==="ready") {
    const {end,t}=p.stepIn.drive;
    const remaining=end-p.age;
    if(remaining>0 && m.tick>=t)return {cue:"They stepped in · Guard or dodge",defend:true,
      fill:remaining/(remaining+m.tick-t)};
  }
}

export function runnerReadCue(m,f,p) {
  return runnerRead(m,f,p,point=>tableOnFloor(m,f) && cutsTable(m.table,f,point,.18));
}
