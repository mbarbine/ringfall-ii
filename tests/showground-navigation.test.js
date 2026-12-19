import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { openGround, obstructsGround, scoutingPosts } from "../src/showground.js";
import { groundPlan } from "../src/ground-route.js";
import { bookingDesk } from "../src/ground-booking-desk.js";
import { stations } from "../src/gym.js";
import { federationCup, houseSpots } from "../src/house.js";
import { fighters } from "../src/league.js";
import { scoutingBrief } from "../src/ground-scouting.js";

async function walkableShowground(t, visit) {
  // Run the real walker, route planner, gate logic, Three scene graph, and match
  // constructor; substitute in-memory stand-ins for GLBs, camera and DOM canvas.
  t.mock.method(GLTFLoader.prototype, "loadAsync", async () => {
    const scene = new T.Group();
    scene.add(new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial()));
    return { scene, animations: [] };
  });
  const events = {};
  const noop = () => {};
  const pen = new Proxy({}, { get: (target, key) => target[key] ?? noop });
  const canvas = {
    setAttribute: noop,
    getContext: () => pen,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 222, height: 190 }),
    addEventListener: (key, fn) => { events[key] = fn; },
    remove: noop,
  };
  const originalDocument = globalThis.document;
  globalThis.document = {
    createElement: () => canvas,
    getElementById: () => ({ append: noop }),
  };
  t.after(() => {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  });
  const arena = {
    scene: new T.Group(),
    venue: new T.Group(),
    camera: { position: new T.Vector3(10, 8, 9) },
    minimizeMotion: { matches: true },
    texture: () => new T.Texture(),
    placard: () => new T.MeshBasicMaterial(),
    setCard: async () => {},
    mesh(geometry, material, x = 0, y = 0, z = 0) {
      const mesh = new T.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      this.venue.add(mesh);
      return mesh;
    },
    box(x, y, z, width, height, depth, material) {
      return this.mesh(new T.BoxGeometry(width, height, depth), material, x, y, z);
    },
  };
  const ground = await openGround(arena, "dale", null, visit);
  t.after(() => ground.close());
  const f = ground.m.players[0];
  const act = (action) => ground.move({ x: 0, z: 0, act: action });
  const walk = (target) => {
    const route = groundPlan(target, obstructsGround)(f);
    assert.ok(route, "target must be reachable using the existing walker");
    for (const point of route) {
      let steps = 0;
      while (Math.hypot(point.x - f.x, point.z - f.z) > .07 && steps++ < 760) {
        assert.equal(ground.move({ x: point.x - f.x, z: point.z - f.z }), null);
      }
      assert.ok(steps < 760, "route segment must be traversable in actual movement ticks");
    }
  };

  const tap = point => events.pointerdown({ clientX: 111 + point.x * 5, clientY: 92 + point.z * 4.7 });
  return { ground, f, act, walk, tap };
}

test("Showground walker routes to Desk, preserves v1 track, and guides a champion to the next unfinished mat", async (t) => {
  const visit = Object.freeze({
    last: "yard",
    track: "backstage",
    spots: Object.freeze(Object.keys(houseSpots)),
    wins: Object.freeze(["yard"]),
    drills: Object.freeze(["gym/switch", "gym/pressure"]),
    cups: 1,
  });
  const { ground, f, act, walk, tap } = await walkableShowground(t, visit);
  assert.equal(ground.route, "backstage", "restore the saved v1 track");
  assert.deepEqual([f.x, f.z], [12, 1.5], "restore the v1 entrance spawn");
  tap(bookingDesk);
  assert.match(ground.direction, /^Booking Desk · \d+ m on foot/);
  assert.equal(ground.route, "backstage", "a Desk waypoint must not leak into v1 track");
  for (const post of scoutingPosts) {
    act("grapple");
    assert.ok(ground.direction.startsWith(scoutingBrief("dale", post.gate, visit).title + " scouting post"));
    assert.equal(ground.checkpoint().track, "backstage", "scouting stays transient");
  }
  act("grapple");
  assert.equal(ground.route, "dome", "after scouting posts Grab cycles back to a real gate");
  for (let i = 0; i < 7; i++) act("grapple");
  assert.match(ground.direction, /^Booking Desk/);
  assert.equal(ground.route, "gym", "temporary Desk tracking retains the last real gate");

  walk(bookingDesk);
  assert.match(ground.direction, /Action: track Escape Mat/);
  assert.equal(act("action"), null, "reading a recommendation must never start a bout");
  assert.match(ground.direction, /Tracking Escape Mat/);
  assert.equal(ground.route, "gym");
  walk(stations.find(({ id }) => id === "gym/iron"));
  assert.match(ground.direction, /Next: Escape Mat/);
  assert.equal(act("action"), "gym/iron", "the real entrance retains the existing drill ID");
  assert.equal(visit.track, "backstage", "the walker does not write progression");
  assert.equal(visit.cups, 1);
});

test("scouting the Cup leaves it locked, while scouting a venue leads to its separate live entry", async (t) => {
  const visit = Object.freeze({
    last: "yard",
    track: "backstage",
    spots: Object.freeze(["yard", "yard", "other"]),
  });
  const { ground, act, walk, tap } = await walkableShowground(t, visit);
  const cup = scoutingPosts.find(({ gate }) => gate.id === "cup");
  const originalDirection = ground.direction;
  tap(cup.gate);
  assert.equal(ground.direction, originalDirection, "tapping the locked gate cannot pick another marker");
  tap(cup);
  assert.match(ground.direction, /^Federation Cup scouting post · \d+ m on foot/);
  assert.equal(ground.route, "backstage", "a scouting post must not be persisted as a track");
  walk(cup);
  assert.equal(ground.near, undefined, "standing at the scout ring is not gate proximity");
  assert.match(ground.direction, /Locked · 1\/5 House Spots earned/);
  assert.equal(act("action"), null);
  assert.equal(ground.route, "backstage", "scouting cannot track a locked booking");
  walk(cup.gate);
  assert.equal(act("action"), null, "scouting cannot bypass the actual Cup lock");

  const yard = scoutingPosts.find(({ gate }) => gate.id === "yard");
  tap(yard);
  assert.match(ground.direction, /scouting post/);
  walk(yard);
  assert.equal(ground.near, undefined);
  assert.match(ground.direction, /Last wrestler standing · rookie · House Spot earned/);
  assert.match(ground.direction, /Action: track gate/);
  assert.equal(act("action"), null, "scouting action must not launch a match");
  assert.match(ground.direction, /Gate tracked/);
  assert.equal(ground.route, "yard");
  walk(yard.gate);
  assert.equal(act("action"), "yard", "the same gate still starts the original booking");
  assert.equal(visit.track, "backstage", "only the existing save caller can persist routes");
});

test("all six scout rings are reachable and have independent solid signposts", () => {
  for (const post of scoutingPosts) {
    assert.equal(obstructsGround(post.x, post.z), false);
    assert.equal(obstructsGround(post.x, post.z - 1.05), true);
    assert.deepEqual(groundPlan(post, obstructsGround)(post.gate)?.at(-1), post);
  }
});

test("the Cup sign previews the actual qualified opponent rotation", () => {
  const cup = scoutingPosts.find(({ gate }) => gate.id === "cup").gate;
  for (const cups of [0, 1, 2]) {
    const visit = { spots: Object.keys(houseSpots), cups };
    const opponent = fighters[federationCup("dale", visit).ids[1]].name;
    assert.deepEqual(scoutingBrief("dale", cup, visit), {
      title: "Federation Cup",
      ready: true,
      line: opponent + " · Two out of three falls · hard · Cup challenge",
    });
  }
});
