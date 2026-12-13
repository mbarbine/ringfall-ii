// tests/trials.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { trial } from "../src/trials.js";
const baseline=()=>Array.from({length:8},(_,i)=>({ids:["chad","dale"],seed:120+i,
  venue:"dome",rules:20,difficulty:"hard",format:"standard",families:10,changes:9,
  distinct:16,share:.04,quiet:5,firstSeconds:1,issues:[]}));

test("a promoted CPU policy must improve two separate holdouts on identical seeds",()=>{
  const base=baseline(),seen=[];
  const result=trial(0,base,[],options=>{
    seen.push(options);
    return {...base.find(b=>b.seed===options.seed),distinct:18,changes:11};
  });
  assert.equal(result.decision,"promote");
  assert.equal(result.selected,"pressure");
  assert.deepEqual(seen.map(b=>b.seed),base.map(b=>b.seed));
  assert.deepEqual(result.pairs.map(p=>p.split),[
    "training","training","training","training","holdout-a","holdout-a","holdout-b","holdout-b"]);
  assert.ok(result.holdouts.every(n=>n>0));
});

test("training gains cannot hide a worse holdout, repetition, invalid result or duplicate seed",()=>{
  for(const flaw of ["holdout","repeat","invalid","duplicate"]) {
    const base=baseline();
    if(flaw==="duplicate")base[7].seed=base[6].seed;
    const result=trial(0,base,[],options=>{
      const b=base.find(b=>b.seed===options.seed),candidate={...b,changes:14};
      if(flaw==="holdout" && options.seed===127)candidate.changes=0;
      if(flaw==="repeat" && options.seed===126)candidate.share=.12;
      if(flaw==="invalid" && options.seed===122)candidate.quiet=NaN;
      return candidate;
    });
    assert.equal(result.decision,"retain",flaw);
    assert.equal(result.selected,"classic",flaw);
  }
});

test("a promoted policy falls back to baseline when held-out quality regresses",()=>{
  const base=baseline();
  const result=trial(0,base,[{trial:{selected:"pressure"}}],options=>{
    const b=base.find(b=>b.seed===options.seed);
    return {...b,changes:1,issues:["repeat"],share:.35};
  });
  assert.equal(result.incumbent,"pressure");
  assert.equal(result.decision,"rollback");
  assert.equal(result.selected,"classic");
});

test("a broken incumbent rolls back even when evaluation cannot complete",()=>{
  const result=trial(0,baseline(),[{trial:{selected:"variety"}}],()=>{
    throw Error("Candidate failed to finish");
  });
  assert.equal(result.gates.complete,false);
  assert.equal(result.failures.length,8);
  assert.equal(result.decision,"rollback");
  assert.equal(result.selected,"classic");
});

test("challenger failures cannot conceal measured incumbent regressions",()=>{
  const base=baseline();
  const result=trial(1,base,[{trial:{selected:"pressure"}}],options=>{
    if(options.strategy!=="pressure")throw Error("Challenger failed");
    return {...base.find(b=>b.seed===options.seed),changes:0,quiet:15};
  });
  assert.equal(result.pairs.length,0);
  assert.equal(result.incumbentChecks.length,8);
  assert.equal(result.decision,"rollback");
  assert.equal(result.selected,"classic");
});
