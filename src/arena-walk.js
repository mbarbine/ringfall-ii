// src/arena-walk.js — a bounded walk-around state for the FRWF Arena floor and
// ringside, entered from the Match Desk outside a live match. It reuses the
// showground walker's movement contract, the simulation's own ringside clamp
// and apron entrance spot, and the exploring posture and follow camera the
// arena renderer already gives a showground fighter. Traversal reuses the
// game's own ring-crossing vocabulary from running.js: crossingPlan plans a
// ring-in or ring-out at the ropes and crossStep advances it, posed by the
// actors' rope-travel branch and crossingHeight. Presentation only: the
// match it builds is never stepped by the simulation.
import { venues } from "./league.js";
import { createMatch, clamp, DT } from "./simulation.js";
import { crossingPlan, crossStep } from "./running.js";

export const ARENA_WALK_VENUE = "dome";
// The ring platform (canvas, apron and skirt) spans the venue rect; a body
// margin keeps the plain walker from clipping its edge while circling it.
// The crossing path itself passes over the apron.
const RING_MARGIN = 0.32;
// How close to the ring the walker must stand before Action offers the match.
const RING_REACH = 1.15;
// The simulation's own crossing duration, in ticks (simulation.js sets the
// ring-in / ring-out states to 38).
const CROSS_TICKS = 38;
// Inside the ring the walker stays this far off the ropes; the crossing is
// the only way through them, in either direction.
const ROPE_MARGIN = 0.38;

export function arenaWalkBounds(venueId = ARENA_WALK_VENUE) {
  const v = venues[venueId];
  // The same clamp the simulation applies to a wrestler fighting outside the
  // ring: the arena floor and ringside area, no further.
  return {
    minX: -v.x - 2.6,
    maxX: v.x + 2.6,
    minZ: -v.z - 2.6,
    maxZ: v.z + 2.6,
  };
}

export function obstructsArenaWalk(x, z, venueId = ARENA_WALK_VENUE) {
  const v = venues[venueId];
  if (!v.ring) return false;
  return Math.abs(x) < v.x + RING_MARGIN && Math.abs(z) < v.z + RING_MARGIN;
}

// Distance from a floor position to the ring platform's edge (0 inside it).
// The walk state is deliberately a small set of pure spatial queries like
// this one, so later out-of-ring interaction can reason about the same
// regions instead of re-deriving them.
export function arenaWalkRingDistance(x, z, venueId = ARENA_WALK_VENUE) {
  const v = venues[venueId];
  const dx = Math.max(Math.abs(x) - (v.x + RING_MARGIN), 0);
  const dz = Math.max(Math.abs(z) - (v.z + RING_MARGIN), 0);
  return Math.hypot(dx, dz);
}

// Which region of the walkable volume a position belongs to: the ring
// itself, the ringside floor around it, or outside the volume entirely.
export function arenaWalkRegion(x, z, venueId = ARENA_WALK_VENUE) {
  const v = venues[venueId];
  const b = arenaWalkBounds(venueId);
  if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) return null;
  return Math.abs(x) <= v.x && Math.abs(z) <= v.z ? "ring" : "ringside";
}

export async function openArenaWalk(arena, id, design = null, isCurrent = () => true) {
  await arena.setCard([id], ARENA_WALK_VENUE, [design]);
  if (!isCurrent()) return null;
  const venue = venues[ARENA_WALK_VENUE];
  const m = createMatch({ ids: [id, "dale"], venue: ARENA_WALK_VENUE });
  m.showground = true;
  // Marks the bounded-room walk for the renderer's follow camera, which
  // keeps its lens in front of the home-end seats; the open concourse
  // (showground without this mark) keeps the full standoff.
  m.arenaWalk = true;
  m.players.length = 1;
  const f = m.players[0];
  // The simulation's apron entrance spot is on the floor west of the ring at
  // x -6.18; the walker starts a step down the same aisle so the ring's
  // Action prompt is a short approach, not the first frame. Already flagged
  // outside so the actor stands at floor height.
  f.x = -7.6;
  f.z = 0;
  f.angle = Math.PI / 2;
  f.outside = true;
  f.exploring = true;
  const { minX, maxX, minZ, maxZ } = arenaWalkBounds();
  const nearRing = () => arenaWalkRingDistance(f.x, f.z) < RING_REACH;
  const crossingNow = () => f.mode === "ring-in" || f.mode === "ring-out";
  const beginCrossing = (plan) => {
    f.cross = plan;
    f.mode = f.outside ? "ring-in" : "ring-out";
    f.duration = CROSS_TICKS;
    f.age = 0;
    f.angle = plan.angle;
    f.speed = 0;
  };
  return {
    m,
    near: null,
    get direction() {
      if (f.mode === "ring-in") return "Sliding back in · Clearing the ropes";
      if (f.mode === "ring-out") return "Under the ropes · Back to ringside";
      if (!f.outside) return "FRWF Arena · In the ring · Action: start the match · Push out through the ropes to leave";
      return nearRing()
        ? "FRWF Arena · At the ring · Action: start the match · Push into the ropes to climb in"
        : "FRWF Arena · Walk the floor and ringside · Push into the ropes to climb in · Pause for the Match desk";
    },
    move(c) {
      m.tick++;
      if (crossingNow()) {
        // crossStep owns the position until the crossing completes; the
        // walker's input resumes on the other side of the ropes.
        f.age++;
        if (crossStep(f)) {
          f.mode = "ready";
          f.cross = null;
        }
        return null;
      }
      const mag = Math.hypot(c.x, c.z);
      f.speed = mag ? (c.run ? 5.7 : 3) : 0;
      if (mag) {
        // The ropes cross only when the player is actually pushing through
        // them, not strolling past: the plan must point roughly where the
        // input points.
        const plan = crossingPlan(f, venue, { x: c.x, z: c.z });
        if (plan) {
          const dirAngle = Math.atan2(plan.tx - f.x, plan.tz - f.z);
          const inAngle = Math.atan2(c.x, c.z);
          const diff = Math.abs(Math.atan2(Math.sin(dirAngle - inAngle), Math.cos(dirAngle - inAngle)));
          if (diff < 0.6) {
            // An exit opposite the announce table uses the open section of
            // apron, as the simulation's own crossing does.
            if (!f.outside && plan.tx > venue.x && Math.abs(plan.tz) < 1.04)
              plan.tz = (Math.sign(plan.tz) || 1) * 1.04;
            beginCrossing(plan);
            return null;
          }
        }
        const d = f.speed * DT;
        const sx = (c.x / mag) * d,
          sz = (c.z / mag) * d;
        // The showground walker's refusal contract, resolved per axis so the
        // walker slides along the apron (or the ropes, inside) instead of
        // sticking to it.
        const blocked = f.outside
          ? (nx, nz) => obstructsArenaWalk(nx, nz)
          : (nx, nz) => Math.abs(nx) > venue.x - ROPE_MARGIN || Math.abs(nz) > venue.z - ROPE_MARGIN;
        const step = (mx, mz) => {
          const nx = clamp(f.x + mx, minX, maxX),
            nz = clamp(f.z + mz, minZ, maxZ);
          if (blocked(nx, nz)) return false;
          f.x = nx;
          f.z = nz;
          return true;
        };
        if (step(sx, sz) || step(sx, 0) || step(0, sz)) f.distance += d;
        const turn = Math.atan2(c.x, c.z) - f.angle;
        f.angle += clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -0.21, 0.21);
      }
      if (c.act !== "action") return null;
      return !f.outside || nearRing() ? "arena:enter" : null;
    },
    close() {},
  };
}
