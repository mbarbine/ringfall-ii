import assert from "node:assert/strict";
import test from "node:test";
import {createMatch,step} from "../src/simulation.js";
import {contactZone} from "../src/impact.js";
import {checkedShinTarget} from "../src/checked-shin-target.js";

class Point {
 constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;}
 lerp(p,t){this.x+=(p.x-this.x)*t;this.y+=(p.y-this.y)*t;this.z+=(p.z-this.z)*t;return this;}
}
const bone=(x,y,z)=>({getWorldPosition(out){Object.assign(out,{x,y,z});return out;}});

test("a real checked low kick selects the shin segment on either mirrored defender",()=>{
 for(const seat of [0,1])for(const x of [0,.8]){
  const m=createMatch({rules:39,ids:["chad","dale"],closeStart:true});
  const a=m.players[seat],d=m.players[1-seat];
  Object.assign(a,{x:0,z:0,angle:0});
  Object.assign(d,{x:0,z:.62,angle:Math.PI});
  step(m,{[seat]:{act:"kick",x,z:x?.8:1,pressId:1},[1-seat]:{guard:true}});
  const move=a.action;
  for(let i=0;i<50 && !m.events.some(e=>e.move===move&&e.outcome);i++)
    step(m,{[seat]:{},[1-seat]:{guard:true}});
  const event=m.events.find(e=>e.attacker===seat&&e.defender===1-seat&&e.move===move);
  assert.equal(event?.outcome,"block");
  assert.equal(contactZone(move),"leg");
  const before=JSON.stringify(m),out=new Point(),scratch=new Point();
  const side=seat===0?1:-1,knee=bone(.15*side,.62,.32),ankle=bone(.29*side,.23,.49);
  const visible={lower:knee,tip:ankle},context={rules:m.version,kick:true,guarded:true,zone:contactZone(move)};
  assert.equal(checkedShinTarget(out,scratch,visible,context),true);
  assert.ok(out.y<.54 && out.y>.42 && out.z>.35 && out.x*side>.18);
  assert.equal(JSON.stringify(m),before);
 }
});
test("non-checks, missing rigs and legacy paths keep the original fallback target",()=>{
 const out=new Point(.1,.2,.3),scratch=new Point(),visible={lower:bone(0,.6,0),tip:bone(0,.2,0)};
 const context={rules:39,kick:true,guarded:true,zone:"leg"};
 for(const change of [{rules:38},{kick:false},{guarded:false},{zone:"body"},{zone:"head"}]){
  assert.equal(checkedShinTarget(out,scratch,visible,{...context,...change}),false);
  assert.deepEqual(out,new Point(.1,.2,.3));
 }
 assert.equal(checkedShinTarget(out,scratch,null,context),false);
 assert.deepEqual(out,new Point(.1,.2,.3));
});
