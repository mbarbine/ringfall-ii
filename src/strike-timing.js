// src/strike-timing.js
// Watch the local drill after each simulation step. No timing data enters a replay or room.
import { moveAt } from "./league.js";
import { HZ } from "./simulation.js";

export class StrikeTiming {
  pace = 1;
  active = null;
  buffered = null;
  landed = [];
  misses = 0;
  cue = "";

  observe(match, command) {
    const mixed = match.options.drill === "alternate" || !!match.runway;
    const p = match.players[0];
    const tick = match.tick;
    const active = this.active;
    if (active) {
      const event = match.events.findLast((e) =>
        e.t === tick && (
          (e.slot === 0 && e.target === active.target && (e.type === active.kind || e.type === "miss")) ||
          (e.slot === active.target && e.target === 0 && e.type === "block")
        )
      );
      if (event?.type === "miss") {
        this.misses++;
        const reason = event.outcome === "short" ? "Close the distance" :
          event.outcome === "evade" ? "Opponent evaded" : "Reset and try again";
        this.cue = active.name + " missed · " + reason;
        this.active = null;
      } else if (event) {
        const delay = tick - active.start;
        const blocked = event.type === "block";
        if (!blocked) this.landed.push(delay);
        this.cue = active.name + (blocked ? " blocked" : " landed") + " in " + delay + " ticks";
        this.active = null;
      } else if (p.mode !== "attack" || p.action !== active.id || p.age === 0) {
        this.cue = active.name + " interrupted";
        this.active = null;
      } else if (p.age > active.lastTick) {
        this.misses++;
        this.cue = active.name + " missed · Close the distance";
        this.active = null;
      }
    }

    // A late press can be accepted during recovery and start several ticks later.
    if (p.mode === "attack" && p.age === 0 &&
        (p.strikeKey === "P" || (mixed && p.strikeKey === "K"))) {
      const move = moveAt(p.action,match.version);
      const kind = p.strikeKey === "P" ? "punch" : "kick";
      const start = !command.act && this.buffered?.input.act === kind ? this.buffered.start : tick - 1;
      this.active = {
        kind, id: p.action, name: move.displayName, target: p.target, start,
        lastTick: (move.anticipationDuration + move.activeDuration) * HZ,
      };
      this.cue = move.displayName + " · Wind-up";
    }
    if (p.buffer !== this.buffered?.input)
      this.buffered = (p.buffer?.act === "punch" || (mixed && p.buffer?.act === "kick")) ? { input: p.buffer, start: tick - 1 } : null;
  }

  summary() {
    if (!this.landed.length) return "";
    const sorted = this.landed.toSorted((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    const median = (sorted[middle] + sorted[(sorted.length - 1) >> 1]) / 2;
    return " · Median to contact " + median + " ticks (" +
      Math.round(median * 1000 / HZ) + " ms in game) · Misses " + this.misses;
  }
}
