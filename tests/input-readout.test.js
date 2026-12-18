import test from "node:test";
import assert from "node:assert/strict";
import {inputOverflowCaption,recentInputSummary} from "../src/input-readout.js";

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
