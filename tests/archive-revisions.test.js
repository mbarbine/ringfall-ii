// tests/archive-revisions.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {snapshotRules,snapshotRevision,historicalAuthorityRevision,historicalCallRevision,historicalGuidanceRevision,historicalTrainingRevision} from "../src/archive/revisions.js";
test("one explicit routing boundary maps each archived authority and keeps modern rules out",()=>{
 for(let rules=1;rules<=38;rules++){
  assert.equal(historicalAuthorityRevision(rules),rules<30?38:rules);
  assert.equal(snapshotRevision(rules),rules<30?null:rules);
  assert.equal(historicalGuidanceRevision(rules),rules<30?null:rules);
  assert.equal(historicalCallRevision(rules),rules<31?null:rules);
  assert.equal(historicalTrainingRevision(rules),rules>=30&&rules<=32?rules:null);
 }
 for(const value of [0,-1,39,40,NaN,Infinity,"38",38.5,undefined,null]){
  assert.equal(historicalAuthorityRevision(value),null);
  assert.equal(snapshotRevision(value),null);
 }
 assert.equal(snapshotRules.length,9);
});
