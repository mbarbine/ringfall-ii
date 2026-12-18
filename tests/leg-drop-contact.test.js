import test from "node:test";
import assert from "node:assert/strict";
import {Object3D,Vector3} from "three";
import {createMatch,step} from "../src/simulation.js";
import {legDropContact,fitLegDrop} from "../src/leg-drop-contact.js";

function run(outcome) {
  const m=createMatch({rules:39,ids:["chad","dale"],closeStart:true}),[f,p]=m.players;
  Object.assign(f,{x:0,z:-1.35,angle:0});
  Object.assign(p,{mode:"down",age:30,duration:150,landed:true,x:0,z:.55,angle:0});
  step(m,[{act:"kick"},{}]);
  assert.equal(f.action,"leg_drop");
  let event;
  for(let i=0;i<65;i++) {
    step(m,[{},outcome==="block"?{guard:true}:outcome==="evade"&&i===8?{act:"dodge",x:1}:{}]);
    event=m.events.find(e=>e.mat&&e.move==="leg_drop"&&e.outcome);
    if(event&&m.tick-event.t===3)break;
  }
  assert.equal(event?.outcome,outcome);
  return {m,f,p,event};
}
function actor() {
  const root=new Object3D(), pivot=new Object3D();root.add(pivot);
  const add=(parent,x,y,z)=>{const o=new Object3D();o.position.set(x,y,z);parent.add(o);return o;};
  const bones={pelvis:add(pivot,0,.43,.08),chest:add(pivot,0,.45,.42)};
  const contacts=[-1,1].map(side=>{
    const upper=add(pivot,side*.15,.55,0),lower=add(upper,0,-.1,.4),tip=add(lower,0,-.35,.18);
    const armTip=add(pivot,side*.18,.64,.35);
    return {side,leg:{upper,lower,tip,first:lower.position.length(),second:tip.position.length(),limits:{min:.04,max:2.62}},ankle:{y:.10},arm:{tip:armTip}};
  });
  root.updateMatrixWorld(true);return {root,pivot,bones,contacts};
}

test("real grounded Kick settles through fitted contact, only for hits and guards",()=>{
  for(const outcome of ["hit","block","evade"]){
    const {m,f,p,event}=run(outcome);
    const phase=legDropContact(f,p,m),source=JSON.stringify(m);
    if(outcome!=="evade") {
      assert.equal(phase.weight,1);
      assert.equal(phase.blocked,outcome==="block");
      const a=actor(),b=actor(),receiverBefore=b.pivot.position.clone();
      fitLegDrop(a,f,b,p,m);
      assert.ok(a.pivot.position.length()>.01 && a.pivot.position.length()<=.1850001);
      assert.ok(b.pivot.position.equals(receiverBefore));
      const pos=x=>x.getWorldPosition(new Vector3());
      for(const c of a.contacts){
        const {upper,lower,tip,first,second}=c.leg;
        assert.ok(Math.abs(pos(upper).distanceTo(pos(lower))-first)<1e-6);
        assert.ok(Math.abs(pos(lower).distanceTo(pos(tip))-second)<1e-6);
        assert.ok(pos(tip).y>=c.ankle.y-1e-6);
      }
      assert.equal(legDropContact(f,p,{...m,tick:event.t-1}),null);
      const atContact=legDropContact(f,p,{...m,tick:event.t});
      if(outcome==="hit")assert.ok(atContact.weight>0 && atContact.weight<.2);
      else assert.equal(atContact,null);
      assert.equal(legDropContact(f,p,{...m,tick:event.t+16}),null);
      assert.equal(legDropContact(f,p,{...m,version:38}),null);
    }else {
      assert.equal(phase,null);
      const a=actor();fitLegDrop(a,f,actor(),p,m);assert.equal(a.pivot.position.length(),0);
    }
    assert.equal(JSON.stringify(m),source);
  }
});
