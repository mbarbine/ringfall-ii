// tests/object-combat.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch} from "../src/simulation.js";
import {heldPiece,updatePiece} from "../src/environment.js";
import {objectAction,objectTick,objectArc,objectStyle,sweptObjectContact,sweptObjectBox,sampleObjectFrames}
  from "../src/object-combat.js";

function fixture() {
  const m=createMatch({venue:"yard",mode:"singles",seed:419});m.version=39;
  const [f,p]=m.players;
  Object.assign(f,{x:0,z:0,angle:0,mode:"ready",stamina:100,outside:false});
  Object.assign(p,{x:0,z:3.2,angle:Math.PI,mode:"ready",guard:false,outside:false,poise:100});
  m.objects=m.objects.filter(o=>o.kind==="chair");
  Object.assign(m.objects[0],{x:.5,z:0,outside:false});
  const state=(f,mode,duration=0,action=null,target=null)=>Object.assign(f,{mode,duration,action,target,age:0});
  const events=[];
  const hooks={state,ready:f=>state(f,"ready"),startMove:(f,id,p)=>{
    state(f,"attack",73,id,p.slot);return true;
  },emit:(m,type,source,target,label)=>{const event={type,t:m.tick,slot:source?.slot,target:target?.slot,label};events.push(event);return event;},
  terminal:()=>{},knockdown:(m,f,d)=>{state(f,"down",d*60);f.falls++;f.landed=false;},
  observeHit:(m,f,p,a,type)=>{p.hp-=a.damage;f.hits++;return hooks.emit(m,type,f,p,a.displayName);}};
  return {m,f,p,hooks,events};
}

test("pickup is exclusive, completes after a reach and cancels on interruption",()=>{
  const {m,f,p,hooks}=fixture();
  assert.equal(objectAction(m,f,p,{act:"prop"},hooks),true);
  assert.equal(heldPiece(m,f.slot),undefined);
  assert.equal(m.objects[0].pickup.slot,f.slot);
  for(m.tick=1;m.tick<15;m.tick++)objectTick(m,hooks);
  assert.equal(heldPiece(m,f.slot),undefined);
  objectTick(m,hooks);
  assert.equal(heldPiece(m,f.slot).kind,"chair");
  const next=fixture();
  objectAction(next.m,next.f,next.p,{act:"prop"},next.hooks);
  next.f.mode="stun";next.m.tick=10;objectTick(next.m,next.hooks);
  assert.equal(next.m.objects[0].pickup,null);
  assert.equal(heldPiece(next.m,next.f.slot),undefined);
});

test("throw windup retains the object, direction is committed and one projectile hits once",()=>{
  const {m,f,p,hooks,events}=fixture();
  updatePiece(m,"chair",{owner:f.slot});
  objectAction(m,f,p,{act:"kick",x:0,z:0},hooks);
  for(m.tick=1;m.tick<9;m.tick++)objectTick(m,hooks);
  assert.equal(heldPiece(m,f.slot).kind,"chair");
  objectTick(m,hooks);
  assert.equal(heldPiece(m,f.slot),undefined);
  assert.equal(m.objects[0].flight.physical,true);
  const initial=m.objects[0].flight;
  assert.equal(initial.vx,0);
  assert.ok(initial.vz>0);
  f.angle=Math.PI/2;
  for(m.tick=10;m.tick<100;m.tick++)objectTick(m,hooks);
  assert.equal(events.filter(e=>e.type==="gear-hit").length,1);
  assert.equal(p.hp,86);
  assert.equal(m.objects[0].uses,2);
  assert.equal(m.objects[0].flight,null);
  assert.equal(m.objects[0].settle,null);
});

test("guard blocks a visible projectile and an interrupted windup never launches",()=>{
  const {m,f,p,hooks,events}=fixture();p.guard=true;
  updatePiece(m,"chair",{owner:f.slot});
  objectAction(m,f,p,{act:"kick",x:0,z:0},hooks);
  for(m.tick=1;m.tick<100;m.tick++)objectTick(m,hooks);
  assert.equal(events.filter(e=>e.type==="block").length,1);
  assert.equal(events.filter(e=>e.type==="gear-hit").length,0);
  assert.equal(p.hp,100);
  const second=fixture();updatePiece(second.m,"chair",{owner:second.f.slot});
  objectAction(second.m,second.f,second.p,{act:"kick"},second.hooks);
  second.f.mode="stun";
  for(second.m.tick=1;second.m.tick<30;second.m.tick++)objectTick(second.m,second.hooks);
  assert.equal(second.events.filter(e=>e.type==="gear-throw").length,0);
  assert.equal(second.m.objects[0].uses,3);
});

test("a real fixture occludes the projectile before an opponent behind it",()=>{
  const {m,f,p,hooks,events}=fixture();
  m.objects.push({kind:"speakerLeft",x:0,z:1.5,outside:false,owner:null,brokenAt:null});
  updatePiece(m,"chair",{owner:f.slot});
  objectAction(m,f,p,{act:"kick"},hooks);
  for(m.tick=1;m.tick<100;m.tick++)objectTick(m,hooks);
  assert.equal(events.filter(e=>e.type==="gear-clang").length,1);
  assert.equal(events.filter(e=>e.type==="gear-hit").length,0);
  assert.equal(p.hp,100);
});

test("sweeps respect height, fast crossings and a committed ballistic path",()=>{
  const f={x:0,z:0,mode:"ready",angle:0,outside:false};
  assert.ok(sweptObjectContact({x:0,y:1,z:-3},{x:0,y:1,z:3},f,.3));
  assert.equal(sweptObjectContact({x:0,y:3,z:-3},{x:0,y:3,z:3},f,.3),null);
  assert.equal(sweptObjectContact({x:0,y:1.5,z:-3},{x:0,y:1.5,z:3},{...f,mode:"down"},.3),null);
  assert.ok(sweptObjectBox({x:-4,y:1,z:0},{x:4,y:1,z:0},
    {min:{x:-.1,y:0,z:-.1},max:{x:.1,y:2,z:.1}},.3));
  const arc={t:0,x:0,y:1,z:0,vx:0,vz:6,vy:2};
  assert.deepEqual(objectArc(arc,30),{x:0,y:.7749999999999999,z:3});
});

test("a falling projectile meets the table instead of crossing its top",()=>{
  const {m,f,p,hooks,events}=fixture();
  p.z=7;
  Object.assign(m.table,{x:0,z:5,broken:false});
  updatePiece(m,"chair",{owner:f.slot});
  objectAction(m,f,p,{act:"kick"},hooks);
  for(m.tick=1;m.tick<100;m.tick++)objectTick(m,hooks);
  assert.ok(events.some(event=>event.type==="gear-clang" && event.prop==="table"));
  assert.equal(p.hp,100);
  assert.equal(m.objects[0].flight,null);
});

test("object styles and packet ownership have distinct, truthful boundaries",()=>{
  assert.equal(new Set([objectStyle("chair",false),objectStyle("chair",true),
    objectStyle("bin",false),objectStyle("bin",true)]).size,4);
  const old={kind:"chair",owner:0,x:0,z:0,windup:{at:9,t:0}};
  const next={...old,owner:null,windup:null,flight:{physical:true,t:9}};
  assert.equal(sampleObjectFrames([old],[next],8.9,.5)[0].owner,0);
  assert.equal(sampleObjectFrames([old],[next],9,.5)[0].owner,null);
});
