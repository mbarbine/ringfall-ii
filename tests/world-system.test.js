// tests/world-system.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {
  createWorld, recordMatchOutcome, finishWorldFromMatch, advanceWorld,
  rerouteVenue, venuePath, worldLine, serializeWorld, readWorld, venueGraph,
} from "../src/world-system.js";
import { createEnvironmentState, applyEnvironmentImpact } from "../src/environment-system.js";
import { loadWorld, saveWorld, memoryStorage, WORLD_KEY } from "../src/world-store.js";

test("the world graph connects every node and paths walk it", () => {
  assert.deepEqual(Object.keys(venueGraph).sort(),
    ["backstage", "cup", "dome", "gym", "turkey_dome", "underground", "yard"]);
  for (const [id, node] of Object.entries(venueGraph))
    for (const edge of node.edges) assert.ok(venueGraph[edge].edges.includes(id), `${id}<->${edge}`);
  assert.deepEqual(venuePath("dome", "dome"), ["dome"]);
  const path = venuePath("cup", "dome");
  assert.equal(path[0], "cup");
  assert.equal(path[path.length - 1], "dome");
  assert.ok(path.length >= 3 && path.length <= 5);
  assert.equal(venuePath("dome", "nowhere"), null);
});

test("a damaging match changes the venue the next show inherits", () => {
  const world = createWorld();
  const env = createEnvironmentState("yard");
  for (let tick = 0; tick < 30; tick++) applyEnvironmentImpact(env, "lampLeft", 1.18, tick);
  recordMatchOutcome(world, { venue: "yard", winner: "chad", loser: "dale", envState: env, day: 1 });
  const yard = world.venues.yard;
  assert.equal(yard.shows, 1);
  assert.ok(yard.condition < 100);
  assert.ok(yard.breaks >= 1);
  assert.equal(world.fighters.chad.venueWins.yard, 1);
  assert.ok(world.events.some((e) => e.type === "break" && e.venue === "yard"));
  // The next match at this venue starts worn by exactly this debt.
  const next = createEnvironmentState("yard", { wear: 100 - yard.condition });
  assert.ok(next.pieces.some((p) => p.condition < 100));
});

test("a wrecked venue closes, reroutes to a neighbour, and repairs over time", () => {
  const world = createWorld();
  for (let i = 0; i < 6; i++)
    recordMatchOutcome(world, { venue: "underground", winner: "chad", loser: "dale", damageDebt: 90, broken: ["chair", "bin"] });
  assert.equal(world.venues.underground.closed, true);
  const rerouted = rerouteVenue(world, "underground");
  assert.ok(rerouted && rerouted !== "underground");
  assert.equal(world.venues[rerouted].closed, false);
  advanceWorld(world, 1);
  assert.equal(world.venues.underground.closed, false);
  assert.equal(world.venues.underground.condition, 70);
  assert.equal(world.venues.underground.repairs, 1);
  assert.ok(world.events.some((e) => e.type === "repair" && e.venue === "underground"));
  assert.equal(rerouteVenue(world, "underground"), "underground");
});

test("venue mastery unlocks after three wins at one venue", () => {
  const world = createWorld();
  for (let i = 0; i < 3; i++)
    recordMatchOutcome(world, { venue: "dome", winner: "chad", loser: "dale" });
  assert.deepEqual(world.fighters.chad.mastered, ["dome"]);
  assert.ok(world.fighters.chad.reputation > world.fighters.dale.reputation);
  assert.ok(world.events.some((e) => e.type === "mastery"));
  assert.match(worldLine(world), /3 shows/);
});

test("finishWorldFromMatch folds a finished match and ignores unfinished ones", () => {
  const world = createWorld();
  const m = { result: { winner: 0 }, options: { venue: "dome" },
    players: [{ id: "chad" }, { id: "dale" }],
    objects: [{ kind: "chair", brokenAt: 40 }, { kind: "bin", brokenAt: null }],
    table: { broken: true } };
  finishWorldFromMatch(world, m);
  assert.equal(world.venues.dome.shows, 1);
  assert.equal(world.venues.dome.breaks, 2);
  const before = serializeWorld(world);
  finishWorldFromMatch(world, { result: null, options: { venue: "dome" }, players: m.players });
  assert.deepEqual(serializeWorld(world), before);
});

test("world records round-trip, sanitise, and persist through the store seam", async () => {
  const world = createWorld();
  recordMatchOutcome(world, { venue: "yard", winner: "chad", loser: "dale", damageDebt: 40, broken: ["pallet"] });
  const back = readWorld(serializeWorld(world));
  assert.deepEqual(back.venues.yard, world.venues.yard);
  assert.deepEqual(back.fighters.chad.mastered, []);
  const dirty = readWorld({ venues: { nowhere: { condition: 1 }, yard: { condition: "x" } },
    fighters: { nobody: { reputation: 50 } }, events: [{ venue: "yard", text: "ok" }, { venue: "nope", text: "drop" }] });
  assert.equal(dirty.venues.yard.condition, 100);
  assert.equal(dirty.fighters.nobody, undefined);
  assert.equal(dirty.events.length, 1);

  const storage = memoryStorage();
  assert.equal((await loadWorld(storage)).venues.yard.shows, 0);
  assert.equal(await saveWorld(storage, world), true);
  assert.ok(storage._map.has(WORLD_KEY));
  const loaded = await loadWorld(storage);
  assert.equal(loaded.venues.yard.shows, 1);
  assert.equal(await saveWorld(null, world), false);
});
