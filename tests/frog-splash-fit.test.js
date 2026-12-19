import assert from "node:assert/strict";
import test from "node:test";
import {Object3D,Vector3} from "three";
import {createMatch,step} from "../src/simulation.js";
import {fitFrogSplash} from "../src/aerial-contact.js";

function rig(receiver=false){
 const root=new Object3D(),pivot=new Object3D();root.add(pivot);
 const bone=(x,y,z)=>{const o=new Object3D();o.position.set(x,y,z);pivot.add(o);return o;};
 const chest=bone(0,receiver?.238:.78,.18),pelvis=bone(0,receiver?.18:.725,-.19),head=bone(0,receiver?.18:.54,.39);
 return {root,pivot,bones:{chest,pelvis,head},rules:39};
}
const world=b=>b.getWorldPosition(new Vector3());
function launch(seat){
 const m=createMatch({rules:39,ids:["chad","dale"],closeStart:true}),a=m.players[seat],p=m.players[1-seat];
 Object.assign(a,{mode:"perched",age:25,duration:120,x:0,z:-1.26,angle:0,stamina:100});
 Object.assign(p,{mode:"down",age:29,duration:160,landed:true,x:0,z:.72,angle:0,hp:100});
 const tick=attack=>step(m,{[seat]:attack??{},[1-seat]:{}});
 tick({act:"grapple",pressId:1});assert.equal(a.action,"frog_splash");
 return {m,a,p,tick};
}
test("a real frog splash settles onto the receiving torso without moving authority or the receiver",()=>{
 for(const seat of [0,1]){
  const {m,a,p,tick}=launch(seat),actor=rig(),receiver=rig(true);
  // Intentionally create a mismatched posed pair. The landing fit must
  // close the hover even though the geometry is not at its bind height.
  const sync=()=>{actor.root.position.set(a.x,0,a.z);receiver.root.position.set(p.x,0,p.z-1.18);actor.pivot.position.set(0,0,0);};
  sync();
  fitFrogSplash(actor,a,receiver,p);
  assert.equal(actor.pivot.position.length(),0);
  for(let n=0;n<100&&!a.airFrom?.connected;n++)tick();
  assert.ok(a.airFrom?.connected);
  assert.ok(m.events.some(e=>e.attacker===seat&&e.defender===1-seat&&e.move==="frog_splash"&&e.outcome==="hit"));
  for(let n=0;n<4;n++)tick();
  sync();
  const receiverBefore=world(receiver.bones.chest),height=world(actor.bones.chest).y,before=JSON.stringify(m);
  fitFrogSplash(actor,a,receiver,p);
  assert.equal(JSON.stringify(m),before);
  assert.ok(world(receiver.bones.chest).equals(receiverBefore));
  assert.ok(height-world(actor.bones.chest).y>.16);
  assert.ok(height-world(actor.bones.chest).y<=.22+1e-8);
  assert.ok(world(actor.bones.head).y>=.12);
  assert.ok(Math.hypot(actor.pivot.position.x,actor.pivot.position.z)<=.16+1e-8);
  sync();
  fitFrogSplash(actor,{...a,airFrom:{...a.airFrom,miss:true}},receiver,p);
  fitFrogSplash(actor,a,receiver,{...p,mode:"ready"});
  assert.equal(actor.pivot.position.length(),0);
  receiver.root.position.x+=2;
  fitFrogSplash(actor,a,receiver,p);
  assert.equal(actor.pivot.position.length(),0);
  sync();
  receiver.mat={rise:.22};
  fitFrogSplash(actor,a,receiver,p);
  assert.equal(actor.pivot.position.length(),0);
  receiver.mat=null;
  actor.rules=38;
  fitFrogSplash(actor,a,receiver,p);
  assert.equal(actor.pivot.position.length(),0);
 }
});
