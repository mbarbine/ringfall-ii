// src/recorder.js
import { createMatch, step, HZ } from "./simulation.js";

// A spectator can revisit any moment they have actually seen. Recreate
// at most two seconds from a checkpoint, with no simulated future plays.
const highlight = new Set(["clutch","fan-in","fan-out","fan-ko","fan-aid","throw","signature","dive-hit","gear-break","break","rope","corner-hit",
  "parry","feint","near-fall","escape","reversal","combo","submission","cover","pad-crash"]);
export class Recorder {
  constructor(options) {
    this.match = createMatch(options);
    this.length = 0;
    this.moments = [];
    this.checkpoints = new Map([[0, structuredClone(this.match)]]);
  }
  advance() {
    const m = this.match;
    if (m.result) return;
    const serial = m.serial;
    step(m);
    const events = serial === m.serial ? [] : m.events.filter(e => e.n > serial);
    if (m.tick > this.length) {
      this.length = m.tick;
      if (m.tick % (2*HZ) === 0) this.checkpoints.set(m.tick, structuredClone(m));
      const mark = events.find(e=>e.pressure===3 || e.riposte) ?? events.find(e => highlight.has(e.type));
      if (mark) this.moments.push({ tick:m.tick, label:mark.type==="parry"?"Parry · "+mark.label:mark.label });
    }
    return events;
  }
  seek(tick) {
    if (!Number.isFinite(tick)) return this.match;
    tick = Math.max(0, Math.min(this.length, Math.floor(tick)));
    const frame = tick - tick % (2*HZ);
    if (tick < this.match.tick || this.match.tick < frame)
      this.match = structuredClone(this.checkpoints.get(frame));
    while (this.match.tick < tick) this.advance();
    return this.match;
  }
}
