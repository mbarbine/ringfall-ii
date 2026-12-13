// tests/body-clearance.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {equipment,heldPiece} from "../src/environment.js";
import {fighters,venues} from "../src/league.js";
import {landingPath} from "../src/carry.js";

const quiet=[{},{}];
const gap=(f,o)=>Math.hypot(Math.max(0,Math.abs(f.x-o.x)-equipment[o.kind].rx),
  Math.max(0,Math.abs(f.z-o.z)-equipment[o.kind].rz));
const radius=f=>Math.max(.32,Math.min(.4,fighters[f.id].physics.shoulderWidthM/2+.055));
function stage(rules=21,venue="backstage") {
  const m=createMatch({rules,venue});
  m.table.broken=true;
  Object.assign(m.players[1],{x:-4,z:3});
  return m;
}

test("real walking and running stop at each intact prop on its own floor without damage",()=>{
  for(const venue of ["backstage","dome"])for(const kind of Object.keys(equipment)) {
    const m=stage(21,venue),f=m.players[0],object=m.objects.find(o=>o.kind===kind);
    if(!object)continue;
    m.objects=[object];
    Object.assign(f,{x:object.x,z:object.z+1.6,outside:object.outside});
    for(let i=0;i<95;i++) {
      step(m,[{z:-1,run:i>=20},{}]);
      assert.ok(gap(f,object)>=radius(f)-1e-6,venue+" "+kind);
    }
    assert.equal(f.hp,100);
    if(Math.abs(f.x-object.x)<1e-6)assert.equal(f.speed,0,venue+" "+kind);
    assert.equal(object.brokenAt,null);assert.equal(m.marks.length,0);
    assert.equal(m.events.some(e=>e.outcome==="hit"||e.type==="break"),false);
  }
  const old=stage(20),f=old.players[0],bin=old.objects.find(o=>o.kind==="bin");
  Object.assign(f,{x:bin.x,z:bin.z+1.2});
  let crossed=false;
  for(let i=0;i<55;i++){step(old,[{z:-1},{}]);crossed ||= gap(f,bin)<.1;}
  assert.ok(crossed,"the archived replay retains its original unconstrained path");
});

test("a diagonal input slides around a bin and the replay takes exactly the same path",()=>{
  const m=stage(),f=m.players[0],bin=m.objects.find(o=>o.kind==="bin");
  m.objects=[bin];Object.assign(f,{x:bin.x,z:bin.z+1.3});
  const replay=structuredClone(m);
  for(let i=0;i<80;i++) {
    const command=[i<25?{z:-1,run:true}:{x:1,z:-1,run:true},{}];
    step(m,command);step(replay,command);
    assert.ok(gap(f,bin)>=radius(f)-1e-6);
  }
  assert.ok(f.x>bin.x+1.5);assert.ok(f.z<bin.z);
  assert.deepEqual(replay,m);
});

test("broken, held, flying and other-floor gear do not become invisible walls",()=>{
  for(const changes of [{brokenAt:0},{owner:0},{outside:true},
    {flight:{t:0,duration:160,slot:0,x:2,z:.95,toX:2,toZ:.95}}]) {
    const m=stage(),f=m.players[0],bin=m.objects.find(o=>o.kind==="bin");
    Object.assign(bin,changes);m.objects=[bin];
    Object.assign(f,{x:bin.x,z:bin.z+1.2});
    let crossed=false;
    for(let i=0;i<55;i++){step(m,[{z:-1},{}]);crossed ||= gap(f,m.objects[0])<.1;}
    assert.ok(crossed,JSON.stringify(changes));
  }
});

test("a front tie straddling a bin moves together and keeps its short-hook contact",()=>{
  const m=stage(),[a,b]=m.players,bin=m.objects.find(o=>o.kind==="bin");
  m.objects=[bin];Object.assign(bin,{x:0,z:0});
  Object.assign(a,{x:-.5,z:0});Object.assign(b,{x:.5,z:0});
  step(m,[{act:"grapple"},{}]);
  assert.deepEqual([a.mode,b.mode],["grip","held"]);
  assert.ok(Math.abs(b.x-a.x-1)<1e-8);assert.ok(Math.abs(a.z-b.z)<1e-8);
  assert.ok(gap(a,bin)>=radius(a)-1e-6);assert.ok(gap(b,bin)>=radius(b)-1e-6);
  step(m,[{act:"punch",guard:true},{}]);
  for(let i=0;i<15;i++)step(m,quiet);
  assert.equal(m.events.filter(e=>e.move==="short_hook"&&e.outcome==="hit").length,1);
  assert.equal(a.target,b.slot);assert.equal(b.target,a.slot);
  assert.equal(bin.brokenAt,null);
});

test("rear-control anchors follow shared clearance through the pivot",()=>{
  const m=stage(),[a,b]=m.players,bin=m.objects.find(o=>o.kind==="bin");
  m.objects=[bin];Object.assign(bin,{x:0,z:0});
  Object.assign(a,{x:-.5,z:.8});Object.assign(b,{x:.5,z:.8});
  step(m,[{act:"grapple"},{}]);step(m,[{act:"dodge"},{}]);
  for(let i=0;i<24;i++) {
    step(m,quiet);
    assert.equal(a.mode,"grip");assert.equal(b.mode,"held");
    assert.ok(Math.abs(a.turnStart.x-b.x)<1e-8);
    assert.ok(Math.abs(a.turnStart.z-b.z)<1e-8);
    assert.ok(gap(a,bin)>=radius(a)-1e-6);assert.ok(gap(b,bin)>=radius(b)-1e-6);
  }
  assert.ok(Math.abs(Math.hypot(a.x-b.x,a.z-b.z)-.52)<1e-8);
});

test("a carrier stops before the bin, keeps its rider attached, and can still break it on landing",()=>{
  const m=stage(),[a,b]=m.players,bin=m.objects.find(o=>o.kind==="bin");
  m.objects=[bin];Object.assign(a,{x:0,z:bin.z});Object.assign(b,{x:.9,z:bin.z});
  step(m,[{act:"grapple"},{}]);step(m,[{act:"prop"},{}]);
  assert.equal(a.mode,"carrier");
  for(let i=0;i<90;i++) {
    step(m,[{x:1},{}]);
    assert.ok(gap(a,bin)>=radius(a)-1e-6);
    if(a.age>=14)assert.ok(Math.abs(Math.hypot(a.x-b.x,a.z-b.z)-.36)<1e-8);
  }
  assert.equal(a.speed,0);assert.equal(bin.brokenAt,null);
  step(m,[{act:"punch"},{}]);const landing=landingPath(a);
  for(let i=0;i<85;i++)step(m,quiet);
  assert.equal(m.events.filter(e=>e.prop==="bin"&&e.type==="break").length,1);
  assert.equal(m.marks.length,1);assert.ok(m.objects[0].brokenAt>0);
  assert.ok(b.hp<100);assert.ok(Math.hypot(b.x-landing.x,b.z-landing.z)<1e-7);
});

test("the actual head, torso and boots of a downed body fit every rope and corner",()=>{
  const v=venues.dome;
  for(const id of ["sonny","chad","wrecking_ball"])for(const sx of [-1,1])for(const sz of [-1,1])
    for(let i=0;i<16;i++) {
      const m=createMatch({rules:21,ids:[id,"dale"]}),f=m.players[0];
      Object.assign(f,{x:sx*(v.x-.22),z:sz*(v.z-.22),angle:i*Math.PI/8,
        mode:"down",age:25,duration:160,landed:true});
      step(m,quiet);
      const h=fighters[id].physics.standingHeightM;
      for(const [back,width] of [[0,.23],[.79,radius(f)],[.95,.2]]) {
        assert.ok(Math.abs(f.x-Math.sin(f.angle)*h*back)+width<=v.x+1e-8,id+" x "+i);
        assert.ok(Math.abs(f.z-Math.cos(f.angle)*h*back)+width<=v.z+1e-8,id+" z "+i);
      }
      assert.equal(f.hp,100);assert.equal(f.mode,"down");assert.equal(m.marks.length,0);
    }
  const old=createMatch({rules:20}),f=old.players[0];
  Object.assign(f,{x:-v.x+.22,angle:Math.PI/2,mode:"down",age:25,duration:160,landed:true});
  step(old,quiet);
  assert.ok(f.x-fighters[f.id].physics.standingHeightM*.95 < -v.x);
});

test("rope clearance grows with a knockdown, including during the standing ten-count",()=>{
  for(const count of [false,true]) {
    const m=createMatch({rules:21}),f=m.players[0],v=venues.dome;
    Object.assign(f,{x:-v.x+.22,z:0,angle:Math.PI/2,mode:"down",age:0,duration:720,landed:false});
    if(count)m.standCount={attacker:1,defender:0,age:0,beats:0,lastBeat:-1};
    for(let i=0;i<28;i++) {
      const x=f.x;step(m,quiet);
      assert.ok(f.x-x>=-1e-8 && f.x-x<.14,"no late body-length teleport");
    }
    assert.ok(f.x-fighters[f.id].physics.standingHeightM*.95-.2>=-v.x-1e-8);
  }
});

test("prop clearance keeps portable gear reachable and preserves deliberate rope rebounds",()=>{
  const m=stage(),f=m.players[0],bin=m.objects.find(o=>o.kind==="bin");
  Object.assign(f,{x:bin.x,z:bin.z+1.2});
  for(let i=0;i<45;i++)step(m,[{z:-1},{}]);
  step(m,[{act:"prop"},{}]);
  assert.equal(heldPiece(m,0)?.kind,"bin");
  const ring=createMatch({rules:21});
  Object.assign(ring.players[0],{x:0,z:0});Object.assign(ring.players[1],{x:-3,z:0});
  for(let i=0;i<90;i++)step(ring,[{x:1,run:true},{}]);
  assert.ok(ring.events.some(e=>e.type==="rope"));
});
