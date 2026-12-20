// tests/target-ownership.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {committedOpponent,targetCandidate} from "../src/target-ownership.js";
const pairs=[["grip","held"],["throw","thrown"],["carrier","carried"],
  ["lock","trapped"],["mat","grounded"],["cover","covered"],["snare","caught"]];
function fixture(a,b,seat=0){
  const f={slot:seat,mode:a,target:1-seat,outside:false},p={slot:1-seat,mode:b,target:seat,outside:false};
  const decoy={slot:2,mode:"ready",target:null,outside:false};
  return {m:{options:{mode:"royale"},players:seat?[p,f,decoy]:[f,p,decoy]},f,p,decoy};
}
for(const [a,b] of pairs)test(`${a}/${b} retain reciprocal ownership in either seat and direction`,()=>{
  for(const seat of [0,1])for(const [left,right] of [[a,b],[b,a]]){
    const {m,f,p,decoy}=fixture(left,right,seat);
    f.intentTarget=decoy.slot;
    assert.equal(committedOpponent(m,f),p);
    p.outside=true;
    assert.equal(committedOpponent(m,f),p,"valid paired transition can straddle the ring boundary");
    p.target=decoy.slot;
    assert.equal(committedOpponent(m,f),null,"nonreciprocal pair cannot keep ownership");
    p.target=f.slot;p.mode="ready";
    assert.equal(committedOpponent(m,f),null);
  }
});
test("committed strike and rush do not silently retarget on legal same-surface motion",()=>{
  for(const mode of ["attack","rush"]){
    const {m,f,p,decoy}=fixture(mode,"ready");
    f.intentTarget=decoy.slot;
    assert.equal(committedOpponent(m,f),p);
    p.outside=true;assert.equal(committedOpponent(m,f),null);
    p.outside=false;
    for(const transit of ["over-rope","apron","climb-in","spilling","ropehang"]){
      p.mode=transit;assert.equal(committedOpponent(m,f),null);
    }
  }
});
test("ready recovery permits new selection; eliminated, self and teammates are invalid",()=>{
  const {m,f,p,decoy}=fixture("ready","ready");
  assert.equal(committedOpponent(m,f),null);
  f.mode="attack";p.eliminated=true;
  assert.equal(committedOpponent(m,f),null);
  f.target=f.slot;assert.equal(committedOpponent(m,f),null);
  m.options.mode="tag";f.target=decoy.slot;
  assert.equal(targetCandidate(m,f,decoy),false);
  assert.equal(committedOpponent(m,f),null);
  f.target=1;p.eliminated=false;assert.equal(committedOpponent(m,f),p);
  f.target=99;assert.equal(committedOpponent(m,f),null);
});
