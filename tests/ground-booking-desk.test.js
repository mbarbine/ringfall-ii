import test from "node:test";
import assert from "node:assert/strict";
import { bookingDesk, bookingDeskBrief, nearBookingDesk, obstructsBookingDesk } from "../src/ground-booking-desk.js";
import { groundPlan } from "../src/ground-route.js";
import { houseSpots } from "../src/house.js";

const drills = ["gym/switch", "gym/pressure", "gym/iron"];

test("booking desk tallies v1 venue progress and points to a real uncleared gate without changing the visit", () => {
  const visit = Object.freeze({ spots: Object.freeze(["yard", "yard", "future"]), drills: Object.freeze(["gym/switch"]), last: "yard", track: "backstage" });
  assert.deepEqual(bookingDeskBrief(visit, drills), {
    target: "backstage", houseTally: "1/5 House Spots", trainingTally: "1/3 mats cleared", crownTally: "No cup crown",
  });
  assert.equal(bookingDeskBrief(undefined, drills).target, "yard");
});

test("the desk does not recommend a locked cup, prioritizes the first Cup, and routes title holders to unfinished mats", () => {
  const spots = Object.keys(houseSpots);
  assert.equal(bookingDeskBrief({ spots: spots.slice(1), cups: 8 }, drills).target, "yard");
  assert.equal(bookingDeskBrief({ spots }, drills).target, "cup");
  assert.equal(bookingDeskBrief({ spots, cups: 1 }, drills).target, "gym");
  assert.equal(bookingDeskBrief({ spots, cups: 1, drills }, drills).target, "cup");
});

test("the stand is solid but its walk-up marker is reachable by the real Showground planner", () => {
  const { x, z } = bookingDesk;
  assert.ok(obstructsBookingDesk(x, z - 1.06));
  assert.ok(!obstructsBookingDesk(x, z));
  assert.ok(nearBookingDesk(x, z));
  assert.ok(!nearBookingDesk(x + 1.2, z));
  for (const from of [{ x: 0, z: 0 }, { x: x - 2, z: z - 1.06 }]) {
    const route = groundPlan(bookingDesk, obstructsBookingDesk)(from);
    assert.deepEqual(route.at(-1), bookingDesk);
  }
});
