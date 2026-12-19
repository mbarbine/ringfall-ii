// tools/check-modern-boundary.mjs
// Fail fast when current entrypoints import historical implementation
// directly or reintroduce legacy setup/command scheduling branches.
import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";
const current=[
 "src/simulation.js","src/context-command.js","src/controls.js","src/call-pad.js",
 "src/main.js","src/arena-runtime.js","src/preserved.js","edge/worker.js","src/impact.js"
];
for(const file of current){
 const source=await readFile(new URL("../"+file,import.meta.url),"utf8");
 assert.ok(!/(?:from\s+|import\s*\(\s*)["'][^"']*\/legacy\//.test(source),file+" directly imports legacy implementation");
}
const sim=await readFile(new URL("../src/simulation.js",import.meta.url),"utf8");
const constructor=sim.slice(sim.indexOf("export function createMatch("),sim.indexOf("function random(m)"));
const scheduler=sim.slice(sim.indexOf("const inputs = m.players.map((f) => {",sim.indexOf("function advanceMatch(")),sim.indexOf("releaseChoice(m,inputs,commands,emit);",sim.indexOf("function advanceMatch(")));
assert.match(constructor,/historicalMatchAuthority\(options.rules\)/);
assert.match(constructor,/const rules = currentRules;/);
assert.doesNotMatch(constructor,/\brules\s*[<>]=?\s*\d/);
assert.doesNotMatch(scheduler,/m\.version\s*[<>]=?\s*\d/);
assert.match(sim,/if\(m.version!==currentRules\)throw new RangeError/);
console.log("Modern runtime boundary OK: "+current.length+" entrypoints, current-only constructor and input scheduler.");

const actionPipeline=await readFile(new URL("../src/live-action-pipeline.js",import.meta.url),"utf8");
assert.doesNotMatch(actionPipeline,/\b(?:m\.version|f\.rules)\s*(?:[<>]=?|===|!==)\s*\d/);
assert.match(sim,/dispatchLiveAction\(m,f,p,input,human,liveActionAPI\)/);
assert.match(sim,/resolveLiveMat\(m,inputs,freeMount,liveMatAPI\)/);

const matAuthority=await readFile(new URL("../src/mat-exchange.js",import.meta.url),"utf8");
const matMutation=matAuthority.slice(matAuthority.indexOf("function start(m,f,p,cmd,id,"));
assert.doesNotMatch(matMutation,/\bm\.version\s*>=\s*\d/);
assert.match(matMutation,/Historical mat authority must use its archive/);
