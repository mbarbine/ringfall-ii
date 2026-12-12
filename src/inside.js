// src/inside.js
import { stressKit } from "./wear.js";
import { resolveStrike } from "./exchange.js";
import { moves } from "./league.js";

export const insideTiming = {
  short_hook: { contact:12, release:25, cost:6 },
  tie_knee: { contact:16, release:31, cost:9 },
};

// One short attack per front tie-up. Keep the original grip state so a
// reversal, interruption or room disconnect never strands the other seat.
export function insideCommand(m, f, p, input) {
  if (f.inside) {
    if (m.tick-f.inside.t < insideTiming[f.inside.id].release) {
      if (input.act && !(input.guard && ["punch","kick"].includes(input.act)))
        f.inside = {...f.inside, next:input};
      return true;
    }
    return false;
  }
  if (f.rear || f.gripSpent || !input.guard || input.run ||
      !["punch","kick"].includes(input.act) || Math.hypot(input.x,input.z) >= .48) return false;
  const id = input.act === "kick" ? "tie_knee" : "short_hook";
  const timing = insideTiming[id];
  if (f.stamina < timing.cost || p.mode !== "held" || f.target !== p.slot) return false;
  f.stamina -= timing.cost;
  f.gripSpent = true;
  f.inside = {id, t:m.tick, side:(f.hits+f.throws+f.slot)%2 ? -1 : 1};
  const time = timing.release + 23;
  f.duration = Math.max(f.duration,f.age+time);
  p.duration = Math.max(p.duration,p.age+time);
  return true;
}

export function resolveInside(m,inputs,emit,damage) {
  for (const f of m.players) {
    const beat = f.inside;
    if (!beat || f.mode !== "grip") continue;
    const p = m.players[f.target];
    if (!p || p.mode !== "held" || p.target !== f.slot) continue;
    const guard = inputs[p.slot].guard && p.stamina>=4;
    if (beat.outcome) continue;
    if (beat.cover !== guard) f.inside = {...beat, cover:guard};
    if (m.tick-beat.t !== insideTiming[beat.id].contact) continue;
    const knee = beat.id === "tie_knee";
    const move = moves[beat.id];
    const before = p.hp;
    const gap = Math.hypot(f.x-p.x,f.z-p.z);
    const out = gap > 1.41 || f.outside !== p.outside;
    const kind = out ? "miss" : guard ? "block" : knee ? "kick" : "punch";
    if (!out && guard) {
      p.blocks++;
      p.stamina -= 4;
    } else if (!out) {
      p.hp = Math.max(1,p.hp-damage(m,f,p,move,kind));
      p.poise = Math.max(4,p.poise-(knee?13:9));
      if(m.version>=11) stressKit(p,knee?.115:.074);
      f.hits++;
      f.hype = Math.min(100,f.hype+6);
    }
    const event = guard && !out ? emit(m,kind,p,f,move.displayName) : emit(m,kind,f,p,move.displayName);
    resolveStrike(event,f,p,out ? "short" : guard ? "block" : "hit",before);
    Object.assign(event,{move:beat.id,zone:guard?"guard":"body",side:beat.side,impulse:guard?.43:knee?.85:.62});
    f.inside = {...beat,cover:guard,outcome:event.outcome};
  }
}
