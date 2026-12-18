import test from "node:test";
import assert from "node:assert/strict";
import {auditOpenings,observeOpening} from "../tools/fight-lab-roster-openings.mjs";
const roster=[{id:"a",name:"A"},{id:"b",name:"B"},{id:"c",name:"C"}];
const fixtures=[{venue:"dome",seed:31,opponent:"a",arc:"ring"}];
function measure(o,seat) {
  const p=o.ids[seat];
  return {counts:Object.fromEntries(["punch","kick","throw","signature","dive-hit","press","whip","counter",
   "grip","reversal","switch"].map(k=>[k,k===(p==="b"?"punch":"kick")?2:0])),firstAction:p==="b"?"punch":"kick",
   firstContact:1,opening:["test"]};
}
test("pairs both orientations using identical fixture contexts without self bouts",()=>{
  const calls=[];
  const result=auditOpenings(roster,(o,seat)=>{calls.push([o.ids,seat]);return measure(o,seat)},39,fixtures);
  assert.deepEqual(calls,[[["b","a"],0],[["a","b"],1],[["c","a"],0],[["a","c"],1]]);
  assert.equal(result.bouts,4);
  assert.equal(result.comparisonPairs,1);
  assert.equal(result.closest[0].distance,1);
  assert.equal(result.profiles[1].seatDistance,0);
  assert.equal(result.profiles[0].seatDistance,null);
});
test("invalid or absent clean contact cannot silently create a fake observation",()=>{
  const noContact=(o,s)=>({...measure(o,s),firstContact:null,firstAction:null,opening:[]});
  const r=auditOpenings(roster,noContact,39,fixtures);
  assert.equal(r.profiles[1].seats[0].meanFirstContact,null);
  assert.equal(r.profiles[1].seats[0].noCleanContact,1);
  assert.throws(()=>auditOpenings(roster,(o,s)=>({...measure(o,s),firstContact:13}),39,fixtures),/Invalid opening receipt/);
});
test("observer ignores old events and the other seat; verifies actual selected fixture",()=>{
  const options={ids:["b","a"],rules:39,seed:31,venue:"dome",format:"standard",strategy:"classic"};
  const createMatch=o=>({options:o,version:o.rules,tick:0,serial:0,events:[]});
  const step=m=>{
    m.tick++;
    if(m.tick===1)for(const e of [{attacker:1,type:"kick"},{attacker:0,type:"punch",outcome:"hit",move:"jab"},
      {attacker:0,type:"noise"},{slot:0,type:"grip"},{slot:1,type:"reversal"},
      {attacker:1,slot:0,type:"switch"}])m.events.push({...e,n:++m.serial});
    if(m.tick===2)m.result={};
  };
  const receipt=observeOpening({createMatch,step,HZ:1},options,0);
  assert.deepEqual(receipt.opening,["jab"]);
  assert.equal(receipt.counts.punch,1);
  assert.equal(receipt.counts.kick,0);
  assert.equal(receipt.counts.grip,1);
  assert.equal(receipt.counts.reversal,0);
  assert.equal(receipt.counts.switch,0);
  assert.equal(receipt.firstContact,1);
  assert.throws(()=>observeOpening({createMatch:o=>createMatch({...o,venue:"yard"}),step,HZ:1},options,0),/normalized/);
});
