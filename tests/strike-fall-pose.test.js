import test from "node:test";
import assert from "node:assert/strict";
import {Group,Quaternion,Vector3} from "three";
import {matBody,matPhase} from "../src/matwork.js";
import {strikeFall} from "../src/strike-fall.js";

const style={height:.025,lead:1,lean:.13,recovery:"roll",recoveryTicks:32};
const up=new Vector3(0,1,0);
function sample(f,rules,hip){
  const actor={rules,hipBind:new Vector3(0,hip,0),pivot:new Group()};
  const k=matPhase(f,style);
  matBody(actor,f,k,style);
  return {q:actor.pivot.quaternion,position:actor.pivot.position,brace:k.directionalBrace??0};
}
function model(facing,lane){
  const a={x:-Math.sin(facing+lane),z:-Math.cos(facing+lane),angle:0};
  const p={x:0,z:0,angle:facing,stamina:6,poise:4};
  return strikeFall(a,p,{id:"roundhouse",knockdownStrength:1,category:"heavy"},"head",45,0);
}
test("directed falls retain incoming world heading and arrive at the normal mat pose",()=>{
  let samples=0;
  for(const facing of [.2,1.3,2.9,-1.2])for(const lane of [0,Math.PI/2,-Math.PI/2,Math.PI])
    for(const duration of [63,85,116])for(const hip of [.85,1.03]){
      const plan=model(facing,lane);
      assert.equal(plan.kind,"fall");
      let previous;
      for(let age=0;age<=39;age+=.125){
        const f={mode:"down",duration,age,downStrikeFall:plan,landed:false};
        const {q,position,brace}=sample(f,39,hip);
        assert.ok([...q.toArray(),...position.toArray()].every(Number.isFinite));
        if(previous)assert.ok(Math.abs(q.dot(previous))>.995);
        previous=q;
        if(age===0){
          const baseline=sample({...f,downStrikeFall:undefined},39,hip);
          const actual=new Quaternion().setFromAxisAngle(up,plan.groundFacing).multiply(q);
          const expected=new Quaternion().setFromAxisAngle(up,plan.facing).multiply(baseline.q);
          assert.ok(Math.abs(actual.dot(expected))>.9999999);
        }
        if(age===20 && plan.direction!=="backward")assert.ok(brace>.75);
        if(age>=36){
          const baseline=sample({...f,downStrikeFall:undefined},39,hip);
          assert.ok(Math.abs(q.dot(baseline.q))>.9999999);
          assert.ok(position.distanceTo(baseline.position)<1e-8);
        }
        samples++;
      }
    }
  assert.equal(samples,30048);
});
test("historical and already-landed throws retain their authored mat pose",()=>{
  const plan=model(0,0);
  for(const [rules,landed] of [[38,false],[39,true]]){
    const f={mode:"down",duration:103,age:20,downStrikeFall:plan,landed};
    const scoped=sample(f,rules,1), before=sample({...f,downStrikeFall:undefined},rules,1);
    assert.ok(Math.abs(scoped.q.dot(before.q))>.9999999);
    assert.deepEqual(scoped.position.toArray(),before.position.toArray());
    assert.equal(scoped.brace,0);
  }
});

test("queued get-up cannot snap a forward or side fall to the default back pose",()=>{
 for(const facing of [.2,1.3,-2.9])for(const lane of [0,Math.PI/2,-Math.PI/2])
  for(const duration of [63,84,116]){
    const plan=model(facing,lane);
    for(let age=0;age<36;age+=.25){
      const f={mode:"down",duration,age,downStrikeFall:plan,landed:false};
      const normal=sample(f,39,1), queued=sample({...f,wake:{start:24,x:0,z:0}},39,1);
      assert.ok(Math.abs(normal.q.dot(queued.q))>.9999999,`orientation at ${age}`);
      assert.ok(normal.position.distanceTo(queued.position)<1e-8,`position at ${age}`);
      assert.equal(normal.brace,queued.brace);
    }
  }
});
