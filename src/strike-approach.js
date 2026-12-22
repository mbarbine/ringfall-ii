// src/strike-approach.js
import {fighters} from './league.js';
import {reachLimit} from './exchange.js';
import {easeInOut, strikeEnvelope} from './rhythm.js';

// Blend target tracking out beyond the scoring lane. Keep the authored
// swing on a miss. Only the simulation can confirm an impact.
export function strikeApproach(move,source,target){
  const physics=fighters[source.id]?.physics;
  if(!physics||source.flight||source.airFrom||move.category==='flight')return 1;
  const dx=target.x-source.x,dz=target.z-source.z;
  const forward=dx*Math.sin(source.angle)+dz*Math.cos(source.angle);
  const across=Math.abs(dx*Math.cos(source.angle)-dz*Math.sin(source.angle));
  const limit=Math.min(reachLimit(move),strikeEnvelope(move,move.anticipationDuration,
    physics,source.feint,target.guard));
  const gap=Math.max(Math.hypot(dx,dz)-limit,across-.62,.12-forward);
  return 1-easeInOut(gap/.12);
}
