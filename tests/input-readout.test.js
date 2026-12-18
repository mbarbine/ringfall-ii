import test from "node:test";
import assert from "node:assert/strict";
import {inputOverflowCaption,recentInputSummary,PoseLatencySamples} from "../src/input-readout.js";

test("room and local overflow are distinct and expire",()=>{
  assert.match(inputOverflowCaption({reason:"capture-full",at:100},101),/^Room/);
  assert.match(inputOverflowCaption({reason:"queue-full",at:100},101),/^Input/);
  assert.equal(inputOverflowCaption({reason:"queue-full",at:100},750),"");
  assert.equal(inputOverflowCaption({reason:"not-authoritative",at:100},101),"");
  assert.equal(inputOverflowCaption({reason:"queue-full",at:100},99),"");
  assert.equal(inputOverflowCaption(null,100),"");
});

test("dispatch is not counted as a move and long-past inputs are ignored",()=>{
  const receipts=[
    {at:1000,status:"dispatched",authority:{status:"started"}},
    {at:1000,status:"dispatched",authority:{status:"queued"}},
    {at:1000,status:"dispatched"},
    {at:1000,status:"dispatched",authority:{status:"expired"}},
    {at:1000,status:"rejected"},
    {at:0,status:"rejected"},
    {at:5200,status:"captured"},
  ];
  assert.equal(recentInputSummary(receipts,5100)," · Input (5s): 1 started, 1 waiting, 1 sent, unconfirmed, 2 stopped");
  assert.equal(recentInputSummary(receipts,11000),"");
});


test("press-to-pose p95 is bounded, local, and withheld for tiny samples",()=>{
  const window=new PoseLatencySamples();
  window.observe(undefined,20);
  window.observe(100,90);
  assert.equal(window.summary(),null);
  window.observe(10,11.9);
  assert.deepEqual(window.summary(),{last:2,count:1,p95:null});
  for(let delay=2;delay<=65;delay++)window.observe(100,100+delay);
  assert.deepEqual(window.summary(),{last:65,count:60,p95:62});
  window.reset();
  assert.equal(window.summary(),null);
});
