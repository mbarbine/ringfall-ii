import assert from "node:assert/strict";
import test from "node:test";
import {Object3D,Vector3} from "three";
import {risingReleaseMove,risingUppercutRelease} from "../src/uppercut-release.js";
import {strikeContact} from "../src/contact.js";
import {createMatch,step} from "../src/simulation.js";

const worldPos = bone => bone.getWorldPosition(new Vector3());
function rig(side,planted=false) {
 const root=new Object3D(),pivot=new Object3D();root.add(pivot);
 const add=(parent,x,y,z)=>{const o=new Object3D();o.position.set(x,y,z);parent.add(o);return o;};
 const chest=add(pivot,0,1.46,0),head=add(chest,0,.23,0),bones={head,chest};
 const contacts=[-1,1].map(s=>{
  const upper=add(chest,s*.195,.01,0),lower=add(upper,0,-.27,.16),tip=add(lower,0,.04,.33);
  bones[s<0?"leftHand":"rightHand"]=tip;
  return {side:s,arm:{upper,lower,tip,first:lower.position.length(),second:tip.position.length(),limits:{min:.04,max:2.70}}};
 });
 return {root,pivot,bones,contacts,planted,rules:39,strikeSide:side,transition:{}};
}
function sync(actor,f,m) {
 actor.root.position.set(f.x,0,f.z);
 actor.root.rotation.y=f.angle;
 actor.transition={tick:m.tick,age:f.age,action:f.action};
 actor.pivot.position.set(0,0,0);
 for(const {arm} of actor.contacts)for(const b of [arm.upper,arm.lower,arm.tip])b.quaternion.identity();
 actor.root.updateMatrixWorld(true);
}
test("rising finish is zero at the point of impact and keeps the mirrored lane",()=>{
  for(const name of ["uppercut","running_uppercut","corkscrew_uppercut"]){
    assert.equal(risingReleaseMove(name),true);
    for(const side of [-1,1]){
      const p=new Vector3(0,1,0),impact=risingUppercutRelease(p.clone(),.024,0,side,name);
      assert.ok(p.equals(impact));
      const next=risingUppercutRelease(p.clone(),.1,0,side,name);
      assert.ok(next.y-p.y>.19 && next.y-p.y<.24);
      assert.ok(next.x*side>.05 && next.x*side<.12);
    }
  }
  assert.equal(risingReleaseMove("shovel_hook"),false);
});
test("production uppercut fit leaves the frozen contact on a rising wrist path without altering the match",()=>{
 for(const side of [-1,1]) {
  const m=createMatch({rules:39,ids:["chad","dale"],closeStart:true}),[f,p]=m.players;
  Object.assign(f,{x:0,z:0,angle:0});Object.assign(p,{x:0,z:.57,angle:Math.PI});
  const a=rig(side,true),b=rig(-side);
  step(m,[{act:"punch",z:-1,pressId:1},{}]);assert.equal(f.action,"uppercut");
  const chain=a.contacts[side<0?0:1].arm;
  let yAtImpact,earlyRise,cached;
  for(let i=0;i<60&&f.mode==="attack";i++){
    sync(a,f,m);sync(b,p,m);
    const before=JSON.stringify(m);
    strikeContact(a,f,b,p);
    assert.equal(JSON.stringify(m),before);
    for(const {arm} of a.contacts) {
      assert.ok(Math.abs(worldPos(arm.upper).distanceTo(worldPos(arm.lower))-arm.first)<1e-6);
      assert.ok(Math.abs(worldPos(arm.lower).distanceTo(worldPos(arm.tip))-arm.second)<1e-6);
    }
    if(f.confirmed && a.impactMark){
      const y=worldPos(chain.tip).y;
      if(yAtImpact==null){yAtImpact=y;cached=a.impactMark.point.clone();}
      else assert.ok(a.impactMark.point.equals(cached),"moving defender cannot drag the contact");
      if(m.tick-a.impactMark.tick===4)earlyRise=y-yAtImpact;
    }
    step(m,[{},{}]);
  }
  assert.ok(m.events.some(e=>e.move==="uppercut"&&e.outcome==="hit"));
  assert.ok(Number.isFinite(earlyRise) && earlyRise>.10,`wrist rises ${earlyRise}m`);
 }
});
