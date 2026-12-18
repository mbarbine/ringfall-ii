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

// The general sample misses the three historical snapshot failures. Compare
// those exact paths too. Archive agreement cannot replace the independent pins.
const historicalCases=[
  ...Array.from({length:6},(_,i)=>({
    options:{rules:15+i,seed:17,ids:["chad","dale"],mode:"singles"},limit:540,
    input(tick){
      if(tick>=360)return {};
      const cycle=tick%90;
      const act=({0:"punch",6:"kick",24:"grapple",40:"action",78:"jump"})[cycle]??null;
      return [{x:tick<60?1:0,z:0,guard:cycle>=60&&cycle<70,run:tick<30,act},{}];
    }
  })),
  ...[[3831,"dome"],[9002,"yard"]].map(([seed,venue])=>({options:{rules:25,seed,venue},limit:18000})),
  ...["standard","brawl"].map(format=>({options:{rules:28,seed:98312,format,venue:"yard",difficulty:"hard"},limit:54000}))
];
for(const {options,limit,input} of historicalCases){
  const live=createMatch(options),reference=archivedMatch(options);
  const label=JSON.stringify(options);
  assert.deepStrictEqual(live,reference,label+" diverged at setup");
  for(let tick=0;tick<limit && !live.result;tick++){
    const commands=input?.(tick);
    step(live,structuredClone(commands));
    archivedStep(reference,commands);
    assert.deepStrictEqual(live,reference,label+" diverged at tick "+live.tick);
  }
  // Snapshot pins also depend on property insertion order.
  assert.equal(JSON.stringify(live),JSON.stringify(reference),label+" serialized differently");
}
console.log("Ten historical snapshot scenarios also agree with the rules 38 archive.");
