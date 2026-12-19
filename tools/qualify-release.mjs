// tools/qualify-release.mjs
// The release qualification pipeline (program tranche I-1): one entry
// point that runs the §3A gate end-to-end on a full checkout, then the
// Unleashed gate accounting, then assembles the release-evidence receipt
// set for the exact revision. It changes nothing about what the gates
// check — assembly, not new standards.
//
// Stages, in order:
//   1. npm test                 (the §3A full suite + seeded card)
//   2. npm run test:legacy      (historical rules compatibility)
//   3. npm run test:rooms       (room integration against a fresh build)
//   4. npm run test:browser     (Playwright specs)
//   5. tools/check-unleashed-gates.mjs --revision <sha>
//   6. release evidence         (entry-asset manifest for the built dist)
//
// The pipeline stops at the first failing stage and writes a failure
// record naming that stage; a run that reaches the end writes the
// milestone receipt set. Both land in docs/evidence/ as
// qualification-<short-sha>.json, tied to the exact revision — a
// pipeline that has only ever reported success is not qualified itself.
//
// Usage: node tools/qualify-release.mjs [--revision <full-sha>]
// Without --revision, the checkout's HEAD is the candidate revision.
import { spawnSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { readReleaseAssets } from "./release-evidence.mjs";

export const QUALIFY_STAGES = Object.freeze([
  { id: "modern-boundary", label: "modern runtime source boundary", command: ["npm", "run", "check:modern"] },
  { id: "suite", label: "§3A full suite", command: ["npm", "test"] },
  { id: "legacy", label: "legacy rules compatibility", command: ["npm", "run", "test:legacy"] },
  { id: "rooms", label: "room integration", command: ["npm", "run", "test:rooms"] },
  { id: "browser", label: "browser specs", command: ["npm", "run", "test:browser"] },
  { id: "gates", label: "Unleashed gate accounting", command: ["node", "tools/check-unleashed-gates.mjs"] },
]);

function runStage(stage, extraArgs = []) {
  const started = Date.now();
  const [bin, ...args] = stage.command;
  const result = spawnSync(bin, [...args, ...extraArgs], {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  return {
    id: stage.id,
    label: stage.label,
    command: [...stage.command, ...extraArgs].join(" "),
    exitCode: result.status ?? 1,
    durationMs: Date.now() - started,
    status: result.status === 0 ? "pass" : "fail",
  };
}

function candidateRevision(explicit) {
  if (explicit) return explicit;
  const result = spawnSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" });
  if (result.status !== 0) throw Error("Supply --revision <full-sha> (git rev-parse HEAD failed)");
  return result.stdout.trim();
}

const isMain =
  process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isMain) {
  const revArg = process.argv.indexOf("--revision");
  const revision = candidateRevision(revArg >= 0 ? process.argv[revArg + 1] : null);
  if (!/^[0-9a-f]{40}$/.test(revision))
    throw Error("The candidate revision must be the full lowercase commit SHA");
  const record = {
    schema: 1,
    kind: "release-qualification",
    revision,
    node: process.version,
    startedAt: new Date().toISOString(),
    stages: [],
    outcome: "incomplete",
    failedStage: null,
    evidence: null,
  };
  let failed = null;
  for (const stage of QUALIFY_STAGES) {
    console.log(`\n== qualify ${stage.id}: ${stage.label}`);
    const extra = stage.id === "gates" ? ["--revision", revision] : [];
    const result = runStage(stage, extra);
    record.stages.push(result);
    if (result.status !== "pass") { failed = stage.id; break; }
  }
  if (!failed) {
    // Release evidence: the built entry-asset manifest for this revision.
    // test:rooms has just rebuilt dist; hash exactly what it produced.
    try {
      const { pages, assets } = await readReleaseAssets("dist");
      record.evidence = {
        pages,
        assets: [...assets.entries()].map(([path, v]) => ({ path, ...v })),
      };
      record.outcome = "qualified";
    } catch (error) {
      record.outcome = "failed";
      record.failedStage = "evidence";
      record.evidenceError = error.message;
      failed = "evidence";
    }
  } else {
    record.outcome = "failed";
    record.failedStage = failed;
  }
  record.finishedAt = new Date().toISOString();
  await mkdir("docs/evidence", { recursive: true });
  const file = `docs/evidence/qualification-${revision.slice(0, 12)}.json`;
  await writeFile(file, JSON.stringify(record, null, 2) + "\n");
  console.log(
    `\nqualification ${record.outcome} · ${revision} · record: ${file}` +
      (failed ? ` · stopped at stage: ${failed}` : ""),
  );
  process.exit(record.outcome === "qualified" ? 0 : 1);
}
