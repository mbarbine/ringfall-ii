import assert from "node:assert/strict";
import test from "node:test";
import {Object3D,Quaternion,Vector3} from "three";
import {guideRaisedGuard,supportKickGuard} from "../src/guard-pole.js";

const up=new Vector3(0,1,0);
function armAt(x,y,z){
  const upper=new Object3D();
  upper.position.set(x,y,z);
  return {upper,first:.31};
}

test("a raised wrist retains its exact target as the forearm crosses the old bend axis",()=>{
  for(const side of [-1,1]){
    const arm=armAt(.2*side,1.45,.11);
    const original=new Vector3(side*.34,-.82,-.24);
    const ray=original.clone().normalize().negate();
    const directions=[];
    for(const dx of [-.001,0,.001]){
      const axis=ray.clone().add(new Vector3(dx,0,0)).normalize();
      const target=arm.upper.position.clone().addScaledVector(axis,.26);
      const before=target.clone(),pole=original.clone();
      guideRaisedGuard(arm,target,pole);
      assert.deepEqual(target,before);
      assert.equal(pole.x,original.x);
      assert.equal(pole.y,original.y);
      const bend=pole.addScaledVector(axis,-pole.dot(axis));
      assert(bend.length()>.5,"well-defined bend at the former singularity");
      directions.push(bend.normalize());
    }
    assert(directions[0].dot(directions[2])>.999);
    const low=original.clone();
    guideRaisedGuard(arm,arm.upper.position.clone().addScaledVector(up,-.1),low);
    assert.deepEqual(low,original);
  }
});

test("the balancing wrist correction is lateral, bounded and independent of ring orientation",()=>{
  for(const side of [-1,1])for(const yaw of [0,-.45,Math.PI/2,2.57]){
    const arm=armAt(.17*side,1.31,-.35);
    const root=new Quaternion().setFromAxisAngle(up,yaw);
    const point=(out,y,z)=>new Vector3(side*out,y,z).applyQuaternion(root).add(arm.upper.position);
    for(const y of [-.02,-.15]){
      const target=point(.15,y,.01),initial=target.clone();
      supportKickGuard(arm,target,side,root);
      const changed=target.clone().sub(initial).applyQuaternion(root.clone().invert());
      assert(Math.abs(changed.x)<1e-12&&Math.abs(changed.z)<1e-12);
      assert(changed.y>0&&changed.y<=arm.first/8+1e-12);
    }
    for(const initial of [point(.15,.08,0),point(-.1,-.03,0),point(.41,-.05,0),
      point(.05,-.05,.14),point(.05,-.05,-.14)]){
      const target=initial.clone();
      supportKickGuard(arm,target,side,root);
      assert.deepEqual(target,initial);
    }
  }
});
