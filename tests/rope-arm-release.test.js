import assert from "node:assert/strict";
import test from "node:test";
import {crossingPlan,crossStep,crossingHeight} from "../src/running.js";
import {ropeTravel,ropeArmVector} from "../src/rope-travel-pose.js";

const base=[.2,-.4,.38];
const pose=(phase,inward,side,lead,upper)=>ropeArmVector(ropeTravel(phase,inward,side),lead,upper,side,...base);
test("lead lets go while the trail arm still braces on entry and exit",()=>{
 for(const inward of [false,true])for(const sign of [-1,1])for(const upper of [false,true]){
   const mid=ropeTravel(.68,inward,sign);
   const lead=pose(.68,inward,sign,true,upper),trail=pose(.68,inward,-sign,false,upper);
   assert.ok(mid.leadRelease>.9 && mid.trailHand>.8);
   assert.ok(trail[2]-lead[2]>.18);
   const end=pose(1,inward,sign,true,upper);
   assert.deepEqual(end,base);
   assert.deepEqual(pose(1,inward,-sign,false,upper),base);
 }
});

test("arm returns sample the actual ring crossing clock and never change authoritative path",()=>{
 for(const inward of [false,true])for(const axis of ["x","z"])for(const side of [-1,1]){
  const venue={ring:true,x:4.8,z:4.2};
  const fighter={x:0,z:0,outside:inward,duration:40,age:0,
    mode:inward?"ring-in":"ring-out"};
  fighter[axis]=side*(venue[axis]+(inward?.86:-.65));
  const input={x:0,z:0};input[axis]=side;
  fighter.cross=crossingPlan(fighter,venue,input);
  assert.ok(fighter.cross);
  let prior;
  for(let tick=0;tick<=fighter.duration;tick++){
    fighter.age=tick;
    assert.equal(crossStep(fighter),tick===fighter.duration);
    const before=JSON.stringify(fighter);
    const rope=ropeTravel(fighter.age/fighter.duration,inward,side);
    const lead=ropeArmVector(rope,true,true,side,...base);
    const trail=ropeArmVector(rope,false,true,-side,...base);
    assert.ok([...lead,...trail,crossingHeight(fighter)].every(Number.isFinite));
    assert.equal(JSON.stringify(fighter),before);
    if(prior){
      for(const [i,v] of [...lead,...trail].entries())assert.ok(Math.abs(v-prior[i])<.31);
    }
    prior=[...lead,...trail];
  }
  assert.equal(fighter.outside,!inward);
 }
});
