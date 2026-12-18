import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {throwTicks} from "../src/movebook.js";
import {powerbombRecoil} from "../src/powerbomb-recoil.js";

test("the staged Powerbomb accent is tied to a real authoritative landing and never changes it",()=>{
  const m=createMatch({rules:39,ids:["chad","dale"],closeStart:true});
  const [carrier,receiver]=m.players,duration=throwTicks("powerbomb");
  // Stage an already selected lift, then let normal rules own contact and recovery.
  Object.assign(carrier,{mode:"throw",action:"powerbomb",duration,target:1,x:0,z:-.5,angle:0});
  Object.assign(receiver,{mode:"thrown",action:"powerbomb",duration,target:0,x:0,z:.5,angle:Math.PI});
  const read=new Map();
  for(let i=0;i<duration+22;i++){
    const before=JSON.stringify(m);
    read.set(m.tick,powerbombRecoil(carrier,m));
    assert.equal(JSON.stringify(m),before);
    step(m,[{},{}]);
  }
  const contact=m.events.find(e=>e.type==="throw"&&e.move==="powerbomb"&&e.outcome==="hit");
  assert.ok(contact);
  assert.ok(read.get(contact.t-1)>.9);
  assert.equal(read.get(contact.t),1);
  assert.ok(read.get(contact.t+5)>.5);
  assert.ok(read.get(contact.t+13)<-.1);
  assert.equal(read.get(contact.t+19),0);
});
