// tools/check-legacy.mjs
// Regression sample. Hash both AI and recorded press paths for every released ruleset.
import {createHash} from "node:crypto";
import {createMatch,step} from "../src/simulation.js";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const expected=readFileSync(new URL("../docs/evidence/0.30.0-replay.sha256",import.meta.url),"utf8").trim().split(/\s+/);
expected.push("e2f77a4aecb004fec12688855ebb58f41d0772432e7443290a1e3792ad84f22f");
expected.push(...readFileSync(new URL("../docs/evidence/0.37.0-replay.sha256",import.meta.url),"utf8").trim().split(/\s+/));
expected.push('83530d69c7fa074fe8090a7b680155769599c4c3aee324896d3496cf2a4fa1ed');
for(let rules=1;rules<=37;rules++){
 const digest=createHash("sha256");
 for(const manual of [false,true]){
 const m=createMatch({rules,seed:31337,venue:"dome",ids:["chad","dale"]});
 for(let i=0;i<1250&&!m.result;i++){
 step(m,manual?{0:{x:i%150<55?1:-.2,act:i%19?null:["punch","kick","grapple","action"][i%4]}}:{});
 if(i%59===0)digest.update(JSON.stringify(m));
 }
 }
 assert.equal(digest.digest("hex"),expected[rules-1],"Divergence in rules "+rules);
}
console.log("Both sample paths match under rules 1 through 37.");
