// tests/fall-yaw-regression.test.js
// Regression for the production crash at rules 39, tick ~1083:
// pose() -> directedDown branch -> "Can't find variable: fallYaw".
// The scratch quaternion's declaration was lost in the PR #85/#86
// merge sequence while its use survived, so every directed strike
// fall (a downed fighter whose fall has a recorded direction) threw
// in the presentation path. The declaration is restored verbatim
// from the pre-merge source. Exercising the full pose path needs
// the GLB rigs (the rig suites do that on a full checkout); this
// test guards the exact failure mode that shipped — a declaration
// dropped while its use remains — plus a module load smoke check.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/actors.js", import.meta.url), "utf8");

test("actors.js declares the fall yaw scratch values before their use", () => {
  const declarations = source.match(
    /const fallYawAxis=new T\.Vector3\(0,1,0\), fallYaw=new T\.Quaternion\(\);/g,
  );
  assert.equal(declarations?.length, 1, "exactly one fallYaw declaration");
  const declaredAt = source.indexOf("const fallYawAxis=");
  const usedAt = source.indexOf("fallYaw.setFromAxisAngle(fallYawAxis");
  assert.ok(usedAt > declaredAt, "the use follows the declaration");
});

test("actors module loads and exposes the pose entry points", async () => {
  const actors = await import("../src/actors.js");
  assert.equal(typeof actors.pose, "function");
  assert.equal(typeof actors.buildActor, "function");
});
