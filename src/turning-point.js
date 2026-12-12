// src/turning-point.js
import { step, HZ } from "./simulation.js";

// Stand both players on their own feet before the handoff. Keep a short
// list of possible moments instead of keeping a second copy of the match.
export class TurningPoints {
  samples=[];
  observe(m) {
    if(m.tick%6 || m.tick<8*HZ || m.options.mode!=="singles" || m.options.format!=="standard" ||
       m.phase!=="live" || m.lock || m.pin || m.intermission || m.standCount)return;
    const [a,b]=m.players;
    if(a.mode!=="ready" || b.mode!=="ready" || a.outside!==b.outside ||
       a.stamina<18 || a.buffer || a.guard || a.guardStart!=null || Math.hypot(a.x-b.x,a.z-b.z)>3.35)return;
    const last=this.samples.at(-1);
    if(last && m.tick-last.at<HZ)return;
    this.samples.push({at:m.tick,hp:[a.hp,b.hp].map(Math.ceil)});
  }
  select(m) {
    // Prefer a chance to recover from a deficit, with enough time to act.
    const eligible=this.samples.filter(p=>p.at<=m.tick-6*HZ);
    return eligible.findLast(p=>p.at>=m.tick-24*HZ && p.hp[0]+5<p.hp[1]) ?? eligible.at(-1) ?? null;
  }
}

// Only replay a bounded prefix of the original inputs. No client-provided
// coordinates, damage values, scores or AI state are ever loaded.
export function resumeAt(m,point,changes) {
  if(m.tick!==0 || m.options.mode!=="singles" || m.options.format!=="standard" ||
      !Number.isSafeInteger(point?.at) || point.at<1 || point.at>=Math.min(300*HZ,m.limit))
    throw Error("Invalid match point");
  let cursor=0,cmd={};
  while(m.tick<point.at && m.phase==="live") {
    if(changes) {
      while(cursor<changes.length && changes[cursor][0]===m.tick)cmd=changes[cursor++][1];
      step(m,{0:cmd});
    } else step(m);
  }
  if(m.phase!=="live" || m.players.some((p,i)=>p.mode!=="ready" || Math.ceil(p.hp)!==point.hp[i]))
    throw Error("This finish has changed. Start a new card.");
}
