// tools/check-difficulty-table.mjs
// The promotion gate for difficulty tables (docs/ai-combat-pass.md).
// A proposed table — from telemetry analysis or by hand — becomes the
// live table only by being committed as a new registry version after
// this check passes AND a balance-harness run has been reviewed.
//
//   node tools/check-difficulty-table.mjs [table.json]
//   node tools/balance-harness.mjs --gate
//
// With no argument it validates every shipped registry version and the
// drift between consecutive versions (each parameter may move at most
// ±25% between adjacent versions, so no single promotion can lurch).
import { readFileSync } from "node:fs";
import { DIFFICULTY_TABLES, DECISION_PARAMETERS, validateDifficultyTable } from "../src/cpu-difficulty-table.js";

let failures = 0;
const check = (label, table) => {
  const problems = validateDifficultyTable(table);
  if (problems.length) {
    console.error(`FAIL ${label}: ${problems.join("; ")}`);
    failures++;
  } else console.log(`ok ${label}`);
};

const file = process.argv[2];
if (file) {
  check(file, JSON.parse(readFileSync(file, "utf8")));
} else {
  const versions = Object.keys(DIFFICULTY_TABLES);
  for (const v of versions) check(v, DIFFICULTY_TABLES[v]);
  for (let i = 1; i < versions.length; i++) {
    const a = DIFFICULTY_TABLES[versions[i - 1]], b = DIFFICULTY_TABLES[versions[i]];
    for (const tier of Object.keys(b.tiers))
      for (const key of DECISION_PARAMETERS) {
        const from = a.tiers[tier]?.[key], to = b.tiers[tier][key];
        if (Number.isFinite(from) && from > 0 && Math.abs(to - from) / from > .25) {
          console.error(`FAIL drift ${versions[i - 1]} -> ${versions[i]}: ${tier}.${key} ${from} -> ${to} exceeds ±25%`);
          failures++;
        }
      }
  }
  if (!failures) console.log("ok version drift within ±25% per parameter");
}
process.exit(failures ? 1 : 0);
