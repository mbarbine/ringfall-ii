// tools/check-legacy.mjs
// Regression sample against the checked-in public rules 38 authority. Hash
// both AI and recorded press paths for every earlier ruleset.
import {createHash} from "node:crypto";
import {createMatch,step} from "../src/simulation.js";
import {createMatch as archivedMatch,step as archivedStep} from "../src/legacy/rules38/src/simulation.js";
import assert from "node:assert/strict";
for(let rules=1;rules<=37;rules++){
 const digest=createHash("sha256"),baseline=createHash("sha256");
 for(const manual of [false,true]){
 const options={rules,seed:31337,venue:"dome",ids:["chad","dale"]};
 const m=createMatch(options),archived=archivedMatch(options);
 for(let i=0;i<1250&&!m.result;i++){
 const input=manual?{0:{x:i%150<55?1:-.2,act:i%19?null:["punch","kick","grapple","action"][i%4]}}:{};
 step(m,structuredClone(input));archivedStep(archived,structuredClone(input));
 if(i%59===0){digest.update(JSON.stringify(m));baseline.update(JSON.stringify(archived));}
 }
 }
 assert.equal(digest.digest("hex"),baseline.digest("hex"),"Divergence in rules "+rules);
}
console.log("Both sample paths match the public rules 38 archive under rules 1 through 37.");
