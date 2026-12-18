// dump-rules-state.mjs — save in the FRWF2 repo root, run: node dump-rules-state.mjs [rules] [seed]
// Replicates tests/intent26.test.js's authority-snapshot scenario exactly and
// writes the full match state + its sha256 to dump-<rules>-<seed>.json / stdout.
import { createMatch, step } from "./src/simulation.js";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";

const rules = Number(process.argv[2] ?? 15), seed = Number(process.argv[3] ?? 17);
const m = createMatch({ rules, seed, ids: ["chad", "dale"], mode: "singles" });
for (let tick = 0; tick < 540 && !m.result; tick++) {
  const cycle = tick % 90, cmd = { x: tick < 60 ? 1 : 0, z: 0, guard: cycle >= 60 && cycle < 70, run: tick < 30,
    act: cycle === 0 ? "punch" : cycle === 6 ? "kick" : cycle === 24 ? "grapple" : cycle === 40 ? "action" : cycle === 78 ? "jump" : null };
  step(m, tick < 360 ? [cmd, {}] : {});
}
const json = JSON.stringify(m);
const out = `dump-${rules}-${seed}.json`;
writeFileSync(out, json);
console.log("rules", rules, "seed", seed, "sha256", createHash("sha256").update(json).digest("hex"), "->", out);
