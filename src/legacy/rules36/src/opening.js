// src/opening.js
import { sample } from "./initiative.js";
import { tactic } from "./chain.js";
import { venues } from "./league.js";

// Change the approach at the bell without locking either wrestler into
// an animation. Each entry only proposes footwork for one decision.
// The normal defense, strike and grapple rules still have the last word.
const preferences={
  "Power wrestler":["rush","rush","cut","check","angle"],
  "Mat technician":["cut","angle","check","cut","press"],
  "Counter striker":["check","angle","draw","draw","rush"],
  "All-rounder":["rush","cut","angle","draw","press"],
};
const house={
  dome:"press", turkey_dome:"rush", yard:"angle", backstage:"cut", underground:"check"
};

export function openingPlan(m,f) {
  const venue=m.options.venue;
  const card=preferences[tactic(f.stats)];
  const roll=sample(m,f,0,4427);
  const kind=roll<.25 ? house[venue] : card[Math.floor((roll-.25)*card.length/.75)];
  const direction=sample(m,f,0,4411)<.5?-1:1;
  return {kind,direction};
}

export function openingStep(m,f,p,range,dx,dz) {
  if(m.version<18 || m.tick>132 || m.players.length!==2 || f.hits || p.hits ||
     f.throws || p.throws || f.outside || p.outside || f.rebound || f.stamina<25 ||
     p.mode!=="ready" || range<=1.38 || range>4.9 || f.runTicks>14)return;
  const {kind,direction}=openingPlan(m,f);
  const venue=venues[m.options.venue];
  const space=Math.min(venue.x-Math.abs(f.x),venue.z-Math.abs(f.z));
  if(space<1.25)return;
  // Draw the opponent in for a beat. A stationary opponent or an early
  // rush shortens the pause. Never inspect the other seat's command.
  const closing=-(dx*p.vx+dz*p.vz);
  const flank=dx*p.vz-dz*p.vx;
  const room=venue.ring?.74:1;
  let forward=1, lateral=0, run=false, guard=false;
  switch(kind) {
    case "angle":
      forward=range>2.35?.5:.86;
      lateral=direction*room*(range>2.35?.92:.43);
      break;
    case "draw":
      if(m.tick<28 && range>2.1 && closing<3){
        forward=p.speed>.2?-.12:.28;
        lateral=direction*.68;
      } else {
        lateral=-direction*.31;
        run=range>2.42;
      }
      break;
    case "check":
      guard=m.tick<33 && range>1.8 && !p.guard;
      forward=guard?.58:1;
      lateral=direction*(guard?.6:-.18);
      break;
    case "cut":
      // Take away the lane the opponent was moving into last tick.
      lateral=Math.abs(flank)>.52 ? Math.max(-.8,Math.min(.8,flank*.38)) : direction*.46;
      run=closing<.5 && range>2.45;
      break;
    case "rush":
      run=!p.guard && range>1.55;
      lateral=direction*(p.guard?.5:.09);
      break;
    case "press":
      // Step through a short hesitation behind a high guard.
      guard=m.tick>=10 && m.tick<24 && closing<2.6;
      forward=guard?.35:1;
      break;
  }
  return {x:dx*forward-dz*lateral,z:dz*forward+dx*lateral,run,guard};
}
