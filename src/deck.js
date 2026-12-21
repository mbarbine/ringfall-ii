// src/deck.js
import {deckGain} from "./impact-accent.js";
import { Float32BufferAttribute } from "three";

// Four pinned-edge bending modes. The canvas and printed mark use identical
// world coordinates, so the ink rides the deck during an impact.
const modes = [[1, 1], [2, 1], [1, 2], [2, 2]];
const shape = (p, half, n) => Math.sin((p / half + 1) * n * Math.PI / 2);
function basis(v, x, z, [i, j]) {
  return shape(x, v.x, i) * shape(z, v.z, j);
}
export function deckGeometry(g, v) {
  const p = g.attributes.position;
  g.morphTargetsRelative = true;
  g.morphAttributes.position = modes.map(mode => {
    const offsets = new Float32Array(3 * p.count);
    for (let n = 0; n < p.count; n++)
      offsets[3 * n + 2] = basis(v, p.getX(n), -p.getY(n), mode);
    return new Float32BufferAttribute(offsets, 3);
  });
  return g;
}
export function deckResponse(v, events, tick, reduced, actors) {
  const q = [0, 0, 0, 0];
  if (reduced || !v.ring) return q;
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i], time = (tick - e.t) / 60;
    if (time > 0.65) break;
    if (time < 0 || !e.deck) continue;
    const [x, z, load] = e.deck;
    const impulse=load*deckGain(e,actors);
    for (let k = 0; k < q.length; k++) {
      const frequency = [29, 39, 46, 55][k];
      q[k] -= impulse * [0.038, 0.023, 0.021, 0.014][k] *
        basis(v, x, z, modes[k]) * Math.exp(-(8 + k) * time) * Math.sin(frequency * time);
    }
  }
  return q;
}
export function deckHeight(v, q, x, z) {
  let y = 0;
  for (let k = 0; k < q.length; k++) y += q[k] * basis(v, x, z, modes[k]);
  return y;
}
