// tests/world-checkpoint-clearance.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {worldCheckpoint,checkpointChanged} from "../src/world-checkpoint.js";
import {landmarkLift} from "../src/fall-clearance.js";
test("world checkpoints reject corrupt and obstructed locations",()=>{
 const blocked=(x,z)=>x===2&&z===3;
 assert.deepEqual(worldCheckpoint({x:1.12345,z:-2,angle:0},blocked),{x:1.123,z:-2,angle:0});
 for(const p of [{x:100,z:0,angle:0},{x:0,z:0,angle:Infinity},{x:2,z:3,angle:0},null])
  assert.equal(worldCheckpoint(p,blocked),null);
 assert.equal(checkpointChanged({x:0,z:0,angle:Math.PI},{x:0,z:0,angle:-Math.PI}),false);
 assert.equal(checkpointChanged({x:0,z:0,angle:0},{x:.3,z:0,angle:0}),true);
 assert.equal(checkpointChanged({},{x:0,z:0,angle:0}),true);
});
test("proximal correction uses worst contact, is bounded and respects fade",()=>{
 const p=[{y:.01,radius:.115},{y:.09,radius:.135}];
 assert.ok(Math.abs(landmarkLift(p,0,1)-.105)<1e-9);
 assert.ok(Math.abs(landmarkLift(p,0,.5)-.0525)<1e-9);
 assert.equal(landmarkLift(p,0,0),0);
 assert.equal(landmarkLift([{y:-100,radius:.1}],0,1),.16);
});
