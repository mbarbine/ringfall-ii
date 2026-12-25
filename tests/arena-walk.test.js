import test from "node:test";
import assert from "node:assert/strict";
import {
  openArenaWalk,
  arenaWalkBounds,
  arenaWalkRegion,
  arenaWalkRingDistance,
  obstructsArenaWalk,
} from "../src/arena-walk.js";

// The walk state needs no scene of its own: setCard builds the real arena.
// A recording stub stands in for it, and the real match constructor supplies
// the fighter, exactly as the showground navigation test drives its walker.
async function walkableArena() {
  const calls = [];
  const arena = {
    setCard: async (ids, venue, designs) => {
      calls.push({ ids, venue, designs });
    },
  };
  const walk = await openArenaWalk(arena, "dale", null);
  return { walk, f: walk.m.players[0], calls };
}
const hold = (walk, c, ticks) => {
  let result = null;
  for (let i = 0; i < ticks; i++) result = walk.move(c);
  return result;
};

test("Arena walk bounds are the simulation's own ringside clamp", () => {
  const b = arenaWalkBounds();
  assert.ok(Math.abs(b.maxX - 8.35) < 1e-9);
  assert.ok(Math.abs(b.minX + 8.35) < 1e-9);
  assert.ok(Math.abs(b.maxZ - 6.85) < 1e-9);
  assert.ok(Math.abs(b.minZ + 6.85) < 1e-9);
  assert.equal(obstructsArenaWalk(0, 0), true);
  assert.equal(obstructsArenaWalk(5.9, 0), true);
  assert.equal(obstructsArenaWalk(6.2, 0), false);
  assert.equal(obstructsArenaWalk(0, 4.4), true);
  assert.equal(obstructsArenaWalk(0, 4.7), false);
  assert.equal(arenaWalkRingDistance(0, 0), 0);
  assert.ok(arenaWalkRingDistance(-7.6, 0) > 1.15);
  assert.equal(arenaWalkRegion(0, 0), "ring");
  assert.equal(arenaWalkRegion(-7.6, 0), "ringside");
  assert.equal(arenaWalkRegion(-6.61, 0), "ringside");
  assert.equal(arenaWalkRegion(20, 0), null);
  assert.equal(arenaWalkRegion(0, -6.9), null);
});

test("Arena walk camera bound leaves a working standoff at the south edge", () => {
  // The renderer's walk clamp keeps the lens at z <= v.z + 5.1 (the
  // gallery home-end seats' front face). At the walker's own south
  // bound that still leaves the 2.5 m floor the clamp guarantees.
  const b = arenaWalkBounds();
  assert.ok(Math.abs(4.25 + 5.1 - b.maxZ - 2.5) < 1e-9);
});

test("Arena walk spawns an exploring fighter at the entrance aisle", async () => {
  const { walk, f, calls } = await walkableArena();
  assert.deepEqual(calls, [{ ids: ["dale"], venue: "dome", designs: [null] }]);
  assert.equal(walk.m.showground, true);
  // The bounded-room mark is what lets the follow camera keep its lens
  // in front of the home-end seats instead of over the south crowd.
  assert.equal(walk.m.arenaWalk, true);
  assert.equal(walk.m.players.length, 1);
  assert.equal(f.x, -7.6);
  assert.equal(f.z, 0);
  assert.equal(f.angle, Math.PI / 2);
  assert.equal(f.outside, true);
  assert.equal(f.exploring, true);
  assert.equal(walk.near, null);
  assert.match(walk.direction, /Walk the floor and ringside/);
  walk.close();
});

test("Arena walker slides along the apron and stops at the bounds", async () => {
  const { walk, f } = await walkableArena();
  // Approach the ring obliquely: too angled to cross, so the platform
  // refuses entry and the walker halts against it.
  hold(walk, { x: 1, z: -1 }, 100);
  assert.ok(f.x < -5.9 && f.x >= -6.15, `walker stops at the ring edge, got ${f.x}`);
  assert.ok(f.z < -3, `walker slid north along the apron, got ${f.z}`);
  // Diagonal pressure keeps sliding instead of sticking or crossing.
  const stoppedX = f.x, slidZ = f.z;
  hold(walk, { x: 1, z: -1 }, 20);
  assert.equal(f.x, stoppedX);
  assert.ok(f.z < slidZ, `walker keeps sliding, got ${f.z}`);
  assert.equal(f.outside, true);
  // The outer clamp is the ringside bound, on every side.
  hold(walk, { x: -1, z: 0 }, 600);
  assert.ok(Math.abs(f.x + 8.35) < 0.051, `west bound, got ${f.x}`);
  hold(walk, { x: 0, z: 1 }, 600);
  assert.ok(Math.abs(f.z - 6.85) < 0.051, `south bound, got ${f.z}`);
  // A full perimeter lap at the bounds never enters the platform.
  for (const leg of [{ x: 0, z: -1 }, { x: 1, z: 0 }, { x: 0, z: 1 }, { x: -1, z: 0 }]) {
    for (let i = 0; i < 400; i++) {
      walk.move(leg);
      assert.equal(obstructsArenaWalk(f.x, f.z), false);
      assert.equal(f.outside, true);
    }
  }
  walk.close();
});

test("Pushing into the ropes crosses into the ring and back out", async () => {
  const { walk, f } = await walkableArena();
  // Walk straight at the ring: the crossing takes over mid-approach.
  let sawCrossing = false;
  for (let i = 0; i < 200; i++) {
    walk.move({ x: 1, z: 0 });
    if (f.mode === "ring-in") sawCrossing = true;
    if (sawCrossing && f.mode === "ready") break;
  }
  assert.equal(sawCrossing, true);
  assert.equal(f.mode, "ready");
  assert.equal(f.outside, false);
  assert.ok(Math.abs(f.x) < 5.75 && Math.abs(f.z) < 4.25, `inside the ring, got ${f.x},${f.z}`);
  assert.equal(arenaWalkRegion(f.x, f.z), "ring");
  assert.match(walk.direction, /In the ring/);
  // The canvas is walkable: a diagonal push slides along the ropes to
  // the corner instead of crossing, and the walker stays inside.
  hold(walk, { x: 1, z: 1 }, 400);
  assert.equal(f.outside, false);
  assert.ok(Math.abs(f.x) <= 5.75 - 0.38 + 0.051, `stays on the canvas, got ${f.x}`);
  assert.ok(Math.abs(f.z) <= 4.25 - 0.38 + 0.051, `stays on the canvas, got ${f.z}`);
  // Recentre, then push out through the west ropes to ringside.
  hold(walk, { x: 0, z: -1 }, 70);
  assert.equal(f.outside, false);
  assert.ok(Math.abs(f.z) < 0.5, `centred for the exit, got ${f.z}`);
  // Pushing out through the west ropes crosses back to ringside.
  let sawOut = false;
  for (let i = 0; i < 500; i++) {
    walk.move({ x: -1, z: 0 });
    if (f.mode === "ring-out") sawOut = true;
    if (sawOut && f.mode === "ready") break;
  }
  assert.equal(sawOut, true);
  assert.equal(f.outside, true);
  assert.equal(f.mode, "ready");
  assert.ok(f.x < -5.75 && f.x > -8.35, `back at ringside, got ${f.x}`);
  assert.equal(arenaWalkRegion(f.x, f.z), "ringside");
  walk.close();
});

test("Arena walk Action starts the match only at the ring", async () => {
  const { walk, f } = await walkableArena();
  assert.equal(walk.move({ x: 0, z: 0, act: "action" }), null);
  // Mid-crossing, Action is the ropes' business, not the match's.
  hold(walk, { x: 1, z: 0 }, 30);
  assert.equal(f.mode, "ring-in");
  assert.match(walk.direction, /Clearing the ropes/);
  assert.equal(walk.move({ x: 0, z: 0, act: "action" }), null);
  // Inside the ring, Action starts the match.
  hold(walk, { x: 1, z: 0 }, 60);
  assert.equal(f.outside, false);
  assert.match(walk.direction, /In the ring/);
  assert.equal(walk.move({ x: 0, z: 0, act: "action" }), "arena:enter");
  // Other commands never carry the intent.
  assert.equal(walk.move({ x: 0, z: 0, act: "grapple" }), null);
  walk.close();
});

test("Arena walker idles in place and reports walk and run speeds", async () => {
  const { walk, f } = await walkableArena();
  const tick = walk.m.tick;
  walk.move({ x: 0, z: 0 });
  assert.equal(walk.m.tick, tick + 1);
  assert.equal(f.speed, 0);
  assert.equal(f.x, -7.6);
  walk.move({ x: 0, z: 1 });
  assert.equal(f.speed, 3);
  walk.move({ x: 0, z: 1, run: true });
  assert.equal(f.speed, 5.7);
  walk.close();
});
