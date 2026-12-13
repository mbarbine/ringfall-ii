// tests/physical.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { Matrix4, Vector3, Scene, Object3D, Group } from "three";
import { createMatch, step } from "../src/simulation.js";
import { deckHeight, deckResponse } from "../src/deck.js";
import { pinPrompt } from "../src/controls.js";
import { planPress, enterPress } from "../src/pin.js";
import { canFeint } from "../src/rhythm.js";
import { venues, moves } from "../src/league.js";
import { clearOfficial } from "../src/framing.js";
import { supportsAR, tableTransform, Tabletop } from "../src/tabletop.js";

const idle = [{}, {}];
function cover(seat, rules = 6) {
  const m = createMatch({rules});
  const a = m.players[seat], d = m.players[1 - seat];
  Object.assign(a, { x: seat ? 0.6 : -0.6 });
  Object.assign(d, { mode: "down", x: -a.x, age: 21, duration: 170, landed: true });
  const x = a.x;
  step(m, { [seat]: {act:"action"}, [1-seat]: {} });
  assert.ok(m.pin);
  if (rules === 6) assert.ok(Math.abs(a.x - x) < 1e-6);
  return m;
}

test("a cover costs travel time and only counts once the shoulder line is reached", () => {
  for (const seat of [0, 1]) {
    const m = cover(seat), n = m.pin.path.duration;
    assert.ok(n >= 29 && n < 80);
    for (let i = 0; i < n; i++) {
      step(m, [{act:"action"}, {act:"action"}]);
      assert.equal(m.pin.age, 0);
      assert.equal(m.pin.kicks, 0);
      assert.equal(m.events.at(-1).type, i + 1 === n ? "cover" : "press");
    }
    for (let i = 0; i < 180; i++) step(m, idle);
    assert.deepEqual(m.events.filter(e => e.type === "count").map(e => e.t), [61+n,121+n,181+n]);
    assert.equal(m.result.winner, seat);
    assert.equal(m.result.method, "Pinfall");
  }
  assert.equal(cover(0, 5).pin.path, undefined);
});

test("late escape requires two distinct beats and both bodies recover", () => {
  const m = cover(0);
  m.players[1].hp = 27;
  for (let i = 0; i < 300 && m.pin; i++) {
    const beat = m.pin.age % 60;
    step(m, [{}, beat >= 38 && beat <= 52 ? {act:"action"} : {}]);
    if (m.pin?.age === 54) assert.equal(m.pin.kicks, 1);
  }
  assert.equal(m.pin, null);
  assert.deepEqual(m.players.map(p => p.mode), ["peel","kickout"]);
  for (let i = 0; i < 32; i++) step(m, idle);
  assert.deepEqual(m.players.map(p => p.mode), ["ready","ready"]);
});

test("both cover sides stay continuous at every corner and heading", () => {
  const v = venues.dome;
  const sides = new Set();
  for (const sx of [-1,1]) for (const sz of [-1,1]) for (let i=0; i<32; i++) {
    const d = { id:"atlas", x:sx*(v.x-.33), z:sz*(v.z-.33), angle: i*Math.PI/16 };
    const a = { id:"chelsea", x:d.x-sx, z:d.z-.42*sz, angle:-d.angle, distance:0 };
    const path = planPress(a,d,"dome");
    sides.add(path.side);
    const pin = { entry:0, path };
    while (pin.entry < path.duration) {
      const prior = [a.x,a.z,d.x,d.z,a.angle];
      enterPress(pin,a,d);
      assert.ok(Math.hypot(a.x-prior[0], a.z-prior[1]) < .17);
      assert.ok(Math.hypot(d.x-prior[2], d.z-prior[3]) < .14);
      assert.ok(Math.abs(a.angle-prior[4]) < .23);
    }
    for (const p of [a,d]) assert.ok(Math.abs(p.x) < v.x && Math.abs(p.z) < v.z);
  }
  assert.equal(sides.size, 2);
});

test("a taunt can be interrupted into a paid strike, guarded or evaded", () => {
  for (const defense of ["guard","dodge","none","old"]) {
    const m = createMatch({rules: defense==="old"?5:6});
    const [a,b] = m.players;
    a.x=-.53; b.x=.53;
    step(m,[{act:"taunt"},{}]);
    for(let i=0;i<12;i++) step(m,idle);
    assert.ok(canFeint(a));
    const cost = a.stamina;
    step(m,[{act:"punch",x:-1}, defense==="dodge"?{act:"dodge"}:{}]);
    if (defense==="old") {
      assert.equal(a.mode,"taunt");
      continue;
    }
    assert.equal(a.action,"left_hook");
    assert.ok(cost - a.stamina >= moves.left_hook.staminaCost + 3.9);
    for (let i=0;i<14;i++) step(m,[{},{guard:defense==="guard"}]);
    assert.ok(m.events.some(e=>e.type==="feint"));
    if (defense==="guard") assert.equal(b.blocks,1);
    if (defense==="none") assert.ok(b.hp<100);
    if (defense==="dodge") assert.equal(b.hp,100);
  }
});

test("canvas deflection is local, pinned at its edges and decays, with a motion opt-out", () => {
  const v = venues.dome, e = [{ t:1, deck:[2,1,1] }];
  const h = (x,z,t) => deckHeight(v,deckResponse(v,e,t,false),x,z);
  assert.ok(h(2,1,4) < -.01);
  assert.ok(Math.abs(h(2,1,4)) > Math.abs(h(-2,-1,4)));
  assert.ok(Math.abs(h(2,1,38)) < .001);
  for (const x of [-v.x,v.x]) assert.ok(Math.abs(h(x,1,4)) < 1e-8);
  assert.deepEqual(deckResponse(v,e,4,true),[0,0,0,0]);
  assert.deepEqual(deckResponse(venues.yard,e,4,false),[0,0,0,0]);
});

test("the official clears the backstage table and drops that constraint after breakage", () => {
  const m=createMatch({venue:"backstage"});
  const mark = new Vector3(0,0,-3.44);
  assert.ok(clearOfficial(mark.clone(),m).distanceTo(mark) > .6);
  m.table.broken=true;
  assert.deepEqual(clearOfficial(mark.clone(),m),mark);
});

test("AR requires a secure, supported session and a horizontal surface, with no persistent scene scaling",async()=>{
  let requests=0;
  const xr={isSessionSupported:async mode=>mode==="immersive-ar",requestSession:()=>requests++};
  assert.equal(await supportsAR(xr,false),false);
  assert.equal(await supportsAR(xr,true),true);
  assert.equal(await supportsAR(undefined,true),false);
  assert.equal(await supportsAR({isSessionSupported:async()=>{throw Error()}},true),false);
  assert.equal(requests,0);
  assert.equal(tableTransform(null,venues.dome),null);
  assert.equal(tableTransform(new Matrix4().makeRotationX(1).elements,venues.dome),null);
  const hit=new Matrix4().makeTranslation(1,2,3);
  const t=tableTransform(hit.elements,venues.dome);
  const p=x=>new Vector3(x,-.76,0).applyMatrix4(t);
  assert.ok(p(0).distanceTo(new Vector3(1,2,3))<1e-7);
  assert.ok(Math.abs(p(-5.75).distanceTo(p(5.75))-.8)<1e-7);
  const scene=new Scene(),venue=new Group(),wall=new Object3D(), ring=new Object3D();
  scene.add(venue);venue.add(wall,ring);ring.userData.ring=true;
  const arena={scene,venue,deck:[],renderer:{render(){
    assert.equal(wall.visible,false);assert.equal(ring.visible,true);
    assert.ok(scene.matrix.equals(t));throw Error("context lost");
  }}};
  const table=new Tabletop(arena);
  table.placement=t;
  assert.throws(()=>table.present(arena),/context lost/);
  assert.equal(wall.visible,true);
  assert.ok(scene.matrix.equals(new Matrix4()));
  assert.ok(scene.matrixAutoUpdate);
});

test("a dodge that outlasts extension stays clean through the catalog's longer active window",()=>{
  const m = createMatch();
  const [a,b] = m.players;
  Object.assign(a,{mode:"attack", action:"side_kick", target:1, age:11, duration:50, x:-.55});
  Object.assign(b,{mode:"dodge",duration:15,age:0,x:.55});
  for (let i=0;i<26;i++) step(m,idle);
  assert.equal(b.hp,100);
  assert.equal(a.hits,0);
});

test("a sprint on each side physically reverses velocity, carries across the mat and can be braked",()=>{
  for (const axis of ["x","z"]) for(const sign of [-1,1]) {
    const m=createMatch(), [p,b]=m.players;
    const cmd={ [axis]:sign,run:true };
    p.x=p.z=0;
    b.x=b.z=2;
    for (let i=0;i<95&&!p.launch;i++) step(m,[cmd,{}]);
    assert.ok(p.launch);
    const edge = p[axis];
    assert.ok(m.events.some(e=>e.type==="rope"&&e.edge));
    for(let i=0;i<38;i++)step(m,[cmd,{}]);
    assert.ok((edge-p[axis])*sign>2.4);
    assert.ok(p["v"+axis]*sign < -4);
    step(m,[{guard:true},{}]);
    assert.equal(p.launch,null);
  }
});

test("exit and return from rest, moving outward and at corners use a continuous path",()=>{
  for (const [x,z] of [[5.45,0],[-5.45,0],[0,3.99],[0,-3.99],[-5.45,3.99]]) {
    const m=createMatch(), [p]=m.players;
    Object.assign(p,{x,z});
    for (const outside of [true,false]) {
      const command={act:"action",x:x&&z&&outside?-1:0};
      const before={x:p.x,z:p.z};
      step(m,[command,{}]);
      assert.equal(p.mode,outside?"ring-out":"ring-in");
      for(let i=0;i<38;i++) {
        step(m,idle);
        assert.ok(Math.hypot(p.x-before.x,p.z-before.z)<.16);
        before.x=p.x;before.z=p.z;
      }
      assert.equal(p.outside,outside);
      assert.equal(p.mode,"ready");
    }
  }
  const m=createMatch({venue:"yard"});
  // Keep this a floor/crossing check; Action can pick up nearby equipment.
  Object.assign(m.players[0],{x:0,z:3});
  Object.assign(m.players[1],{x:4,z:3});
  step(m,[{act:"action"},{}]);
  assert.equal(m.players[0].mode,"ready");
});

test("the kick-out cue predicts the very next button sample and honors the remapped key",()=>{
  for(const seat of [0,1]) {
    const m=cover(seat,12), keys={KeyQ:"action"};
    const defender=1-seat;
    m.tick=1850;
    m.players[defender].hp=26;
    while(m.pin.entry<m.pin.path.duration) step(m,idle);
    const input=[{},{}];
    input[defender]={act:"action"};
    for(let phase=0;phase<60;phase++) {
      const snapshot=structuredClone(m);
      const cue=pinPrompt(m,defender,keys,false);
      const touch=pinPrompt(m,defender,keys,true);
      assert.match(cue.cue,/Q \/ Y/);
      assert.match(touch.cue,/Tap Kick out/);
      assert.equal(cue.open,touch.open);
      assert.equal(pinPrompt(m,seat,keys,false).open,false);
      step(snapshot,input);
      assert.equal(cue.open,snapshot.pin.kicks===1,"incorrect hint at "+phase);
      step(m,idle);
    }
    while(m.pin.age<98) step(m,idle);
    step(m,input);
    assert.equal(m.pin.kicks,1);
    const now=pinPrompt(m,defender,keys,true);
    assert.equal(now.open,false);
    assert.equal(now.spent,true);
    assert.equal(now.count,1);
    assert.match(now.note,/1 beat left/);
    while(m.pin.age<158) step(m,idle);
    assert.ok(pinPrompt(m,defender,keys,false).open);
    step(m,input);
    assert.equal(m.pin,null);
    assert.equal(m.players[defender].mode,"kickout");
  }
});

test("the referee cannot be pushed back into the timber by the adjacent rail",()=>{
  const m=createMatch({venue:"yard",rules:12});
  const rail=m.objects.find(o=>o.kind==="rail");
  for(let x=1.25;x<1.75;x+=.03) {
    const mark=clearOfficial(new Vector3(x,0,-3.44),m);
    assert.ok(Math.abs(mark.x)>=1.56 || Math.abs(mark.z-m.table.z)>=.96);
    assert.ok(Math.abs(mark.x-rail.x)>=1.58 || Math.abs(mark.z-rail.z)>=.79);
  }
});
