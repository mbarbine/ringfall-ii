import test from "node:test";
import assert from "node:assert/strict";
import { nextGroundWaypoint, pickGroundWaypoint } from "../src/ground-map-picker.js";

const cup = { id: "cup", x: 28, z: 12 };
const post = { gate: cup, x: 10, z: 12 };
const arena = { id: "arena", x: 37, z: 12 };
const desk = { id: "desk", x: 75, z: 12 };
const points = [cup, arena, desk, post];
const coordinate = value => value;
const pick = (x, y, open) =>
  pickGroundWaypoint(x, y, points, coordinate, coordinate, point => point !== cup || open);

test("a locked map target remains distinct from its information post and neighboring gate", () => {
  assert.equal(pick(28, 12, false), null);
  assert.equal(pick(29, 12, false), null, "do not fall through to an available nearby marker");
  assert.equal(pick(28, 12, true), cup);
  assert.equal(pick(10, 12, false), post, "locked Cup information remains available");
  assert.equal(pick(38, 12, false), arena);
  assert.equal(pick(52, 44, true), null);
  assert.equal(pick(NaN, 12, true), null);
});

test("Grab traverses the bookable gates and info waypoints, then wraps without visiting the locked gate", () => {
  const stops = [arena, desk, post];
  assert.equal(nextGroundWaypoint(arena, stops), desk);
  assert.equal(nextGroundWaypoint(desk, stops), post);
  assert.equal(nextGroundWaypoint(post, stops), arena);
  assert.equal(nextGroundWaypoint(cup, stops), arena);
});
