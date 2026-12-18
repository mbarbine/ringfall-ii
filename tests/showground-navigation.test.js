import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { openGround, obstructsGround } from "../src/showground.js";
import { groundPlan } from "../src/ground-route.js";
import { bookingDesk } from "../src/ground-booking-desk.js";
import { stations } from "../src/gym.js";
import { houseSpots } from "../src/house.js";

test("Showground walker routes to Desk, preserves v1 track, and guides a champion to the next unfinished mat", async (t) => {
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
  const visit = Object.freeze({
    last: "yard",
    track: "backstage",
    spots: Object.freeze(Object.keys(houseSpots)),
    wins: Object.freeze(["yard"]),
    drills: Object.freeze(["gym/switch", "gym/pressure"]),
    cups: 1,
  });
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

  assert.equal(ground.route, "backstage", "restore the saved v1 track");
  assert.deepEqual([f.x, f.z], [12, 1.5], "restore the v1 entrance spawn");
  events.pointerdown({ clientX: 111 + bookingDesk.x * 5, clientY: 92 + bookingDesk.z * 4.7 });
  assert.match(ground.direction, /^Booking Desk · \d+ m on foot/);
  assert.equal(ground.route, "backstage", "a Desk waypoint must not leak into v1 track");
  act("grapple");
  assert.equal(ground.route, "dome", "Grab cycles back from the Desk to a real gate");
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
