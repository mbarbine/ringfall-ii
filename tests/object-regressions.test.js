// tests/object-regressions.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {heldPiece,loosePiece,releasePiece,updatePiece} from "../src/environment.js";
import {objectAction,objectTick,objectArc,sampleObjectFrames,sweptObjectContact} from "../src/object-combat.js";

// Exercise the object authority directly while keeping unrelated AI and
// furniture out of these bounded collision and packet-boundary fixtures.
function fixture(venue="yard") {
  const m=createMatch({mode:"online",venue,seed:17});m.version=39;
  const [source,target]=m.players,events=[];
  Object.assign(source,{x:0,z:0,angle:0,mode:"ready",stamina:100,outside:false});
  Object.assign(target,{x:0,z:1.1,angle:Math.PI,mode:"ready",guard:false,outside:false,poise:100});
  m.objects=m.objects.filter(o=>o.kind==="chair");
  updatePiece(m,"chair",{owner:source.slot,x:0,z:0,outside:false});
  m.table.broken=true;
  const state=(f,mode,duration=0,action=null,target=null)=>Object.assign(f,{mode,duration,action,target,age:0});
  const hooks={state,ready:f=>state(f,"ready"),startMove:(f,id,p)=>{
    state(f,"attack",73,id,p.slot);return true;
  },emit:(_m,type,f,p,label)=>{const event={type,t:m.tick,slot:f?.slot,target:p?.slot,label};events.push(event);return event;},
  observeHit:(_m,f,p,move,type)=>{p.hp-=move.damage;return hooks.emit(m,type,f,p,move.displayName);},
  knockdown:(_m,f,seconds)=>{state(f,"down",seconds*60);f.landed=false;},terminal:()=>{}};
  const tick=at=>{m.tick=at;objectTick(m,hooks);};
  return {m,source,target,hooks,events,tick};
}

test("a low projectile impact keeps a prone receiver on the floor even with positive poise",()=>{
  const {m,source,target,hooks,events,tick}=fixture();
  Object.assign(source,{z:-3});
  Object.assign(target,{x:0,z:0,angle:0,mode:"down",landed:true,age:20,duration:30});
  updatePiece(m,"chair",{owner:null,flight:{physical:true,t:0,slot:source.slot,
    x:0,z:-1.2,y:.5,vx:0,vz:8.7,vy:0,radius:.3,angle:0,spin:1}});
  const hp=target.hp;
  tick(1);
  assert.equal(events.filter(e=>e.type==="gear-hit").length,1);
  assert.ok(target.hp<hp && target.poise>0);
  assert.equal(target.mode,"down","A floor hit must not select the standing stun pose");
  assert.equal(target.landed,true);
  assert.equal(target.reaction.mode,"ground");
  assert.ok(target.duration>=target.age+26);
  const after=structuredClone(m);
  objectTick(m,hooks);
  assert.deepEqual(m,after,"A repeated object pass at one tick cannot apply another contact");
});

test("an exhausted floor block cannot select a standing stun pose",()=>{
  const {m,source,target,events,tick}=fixture();
  source.z=-3;
  Object.assign(target,{x:0,z:0,angle:Math.PI,mode:"down",guard:true,stamina:8,
    landed:true,age:20,duration:90});
  updatePiece(m,"chair",{owner:null,flight:{physical:true,t:0,slot:source.slot,
    x:0,z:.7,y:.5,vx:0,vz:8.7,vy:0,radius:.3,angle:0,spin:1}});
  const hp=target.hp;
  tick(1);
  assert.equal(events.filter(e=>e.type==="block").length,1);
  assert.equal(target.stamina,0);
  assert.equal(target.hp,hp);
  assert.equal(target.mode,"down");
  assert.equal(target.landed,true);
});

test("settling across the apron changes the authority surface and pickup eligibility",()=>{
  const {m,source,tick}=fixture("dome");
  updatePiece(m,"chair",{owner:null,x:5.74,z:0,outside:false,
    settle:{t:0,x:5.74,z:0,y:0,vx:1,vz:0,vy:0,angle:0,spin:0}});
  for(let at=1;at<=40;at++)tick(at);
  const chair=m.objects[0];
  assert.ok(chair.x>5.75,"Fixture crosses the ring edge");
  assert.equal(chair.outside,true);
  Object.assign(source,{x:6.3,z:0,outside:true});
  assert.equal(loosePiece(m,source)?.kind,"chair","The nearby ringside player can reach the prop");
  source.outside=false;
  assert.equal(loosePiece(m,source),null,"A canvas-side search cannot claim a ringside prop");
});

test("a release and impact inside one packet retain the intervening flight",()=>{
  const {m,source,target,hooks,tick}=fixture();
  assert.equal(objectAction(m,source,target,{act:"kick"},hooks),true);
  for(let at=1;at<=8;at++)tick(at);
  const previous=structuredClone(m.objects);
  tick(9);
  const released=structuredClone(m.objects[0].flight);
  assert.equal(heldPiece(m,source.slot),undefined);
  tick(10);tick(11);tick(12);
  const next=structuredClone(m.objects),snapshot=structuredClone(next);
  assert.equal(next[0].settle.t,10);
  assert.equal(sampleObjectFrames(previous,next,8.99,.2475)[0].owner,source.slot);
  const airborne=sampleObjectFrames(previous,next,9.5,.375)[0];
  assert.equal(airborne.owner,null);
  assert.deepEqual(airborne.flight,released);
  assert.equal(airborne.settle,null);
  assert.equal(airborne.brokenAt,null);
  const impacted=sampleObjectFrames(previous,next,10,.5)[0];
  assert.equal(impacted.owner,null);
  assert.equal(impacted.flight,null);
  assert.equal(impacted.settle.t,10);
  assert.deepEqual(next,snapshot,"Sampling must not modify the authoritative next frame");
});

test("an interrupted release drops ownership at its recorded tick without a late throw",()=>{
  const {m,source,target,hooks,events,tick}=fixture();
  objectAction(m,source,target,{act:"kick"},hooks);
  tick(7);
  const previous=structuredClone(m.objects);
  m.tick=8;releasePiece(m,source);hooks.state(source,"stun",26);
  tick(9);tick(10);
  const next=structuredClone(m.objects);
  assert.equal(next[0].releasedAt,8);
  assert.equal(next[0].releasedFrom,source.slot);
  assert.equal(next[0].releasedFlight,null);
  assert.equal(sampleObjectFrames(previous,next,7.99,.33)[0].owner,source.slot);
  assert.equal(sampleObjectFrames(previous,next,8,1/3)[0].owner,null);
  assert.equal(next[0].flight??null,null);
  assert.equal(events.some(e=>e.type==="gear-throw"),false);
});

test("a descending one-tick sweep detects a prone-height intersection away from closest XZ approach",()=>{
  const down={x:0,z:.9,angle:0,mode:"down",outside:false};
  const a={x:.75,y:.75,z:0},b={x:.895,y:.68,z:0},mid={x:.8225,y:.715,z:0};
  assert.ok(sweptObjectContact(mid,mid,down,.3),"The segment midpoint is inside the contact volume");
  const contact=sweptObjectContact(a,b,down,.3);
  assert.ok(contact,"A sweep cannot miss a point it passes through");
  assert.ok(contact.k>0 && contact.k<.5,"Return first entry, not closest horizontal approach");
  assert.ok(Math.abs(contact.y-.73)<1e-10);
  const miss=sweptObjectContact({...a,y:1.75},{...b,y:1.68},down,.3);
  assert.equal(miss,null,"The same horizontal path still misses above the prone body");
});

test("normal rules27 throw input cannot lift a downed receiver into standing stun",()=>{
  const m=createMatch({mode:"online",venue:"yard",rules:39,seed:17});
  assert.equal(m.version,39);
  const [source,target]=m.players;
  Object.assign(source,{x:0,z:0,angle:0,mode:"ready",stamina:100});
  Object.assign(target,{x:.9,z:6.2,angle:Math.PI/2,mode:"down",landed:true,
    age:30,duration:600,poise:100,hp:90});
  m.objects=m.objects.filter(o=>o.kind==="chair");
  updatePiece(m,"chair",{owner:source.slot,x:0,z:0,outside:false});
  step(m,{0:{act:"kick",x:0,z:1,pressId:1},1:{}});
  let hit;
  for(let i=0;i<100 && !hit;i++) {
    step(m,{0:{},1:{}});
    hit=m.events.find(e=>e.type==="gear-hit");
  }
  assert.ok(hit,"A real released chair must reach the floor target");
  assert.ok(target.hp<90 && target.poise>0);
  assert.equal(target.mode,"down");
  assert.equal(target.landed,true);
  assert.equal(target.reaction.mode,"ground");
});

function stoppedExchange(kind) {
  const m=createMatch({mode:"online",venue:"yard",rules:39,seed:17,
    format:kind==="interval"?"ironman-5":kind==="count"?"brawl":"standard"});
  assert.equal(m.version,39);
  const [source,target]=m.players;
  Object.assign(source,{x:-4,z:0,angle:0,mode:"ready",target:target.slot});
  Object.assign(target,{x:-4,z:.48,angle:0,mode:"down",landed:true,age:30,
    duration:600,target:source.slot});
  if(kind==="count") {
    target.hp=0;target.poise=0;
    m.standCount={attacker:source.slot,defender:target.slot,age:0,beats:0,lastBeat:-1};
  } else if(kind==="interval") {
    m.score[0]=1;m.intermission={t:0,slot:source.slot,method:"Pinfall"};
  } else {
    source.mode="lock";target.mode="trapped";
    m.lock={owner:source.slot,defender:target.slot,age:0,score:40,attack:-1,escape:-1};
  }
  m.table.broken=true;m.objects=m.objects.filter(o=>o.kind==="chair");
  updatePiece(m,"chair",{owner:null,x:0,z:0,outside:false,flight:{physical:true,t:0,
    slot:source.slot,x:0,z:0,y:1.23,vx:0,vz:8.7,vy:2.1,radius:.3,angle:0,spin:1}});
  return {m,source,target};
}

test("real count and interval steps advance projectiles and stop damage at body contact",()=>{
  for(const kind of ["count","interval"]) {
    const {m}=stoppedExchange(kind);
    for(let i=0;i<30;i++)step(m,{0:{},1:{}});
    const chair=m.objects[0],arc=objectArc(chair.flight,m.tick);
    assert.equal(m.objectTickAt,m.tick,kind+" advances object authority before returning");
    assert.ok(Math.abs(chair.z-arc.z)<1e-9 && chair.z>4,kind+" position agrees with the rendered trajectory");
    assert.ok(kind==="count"?m.standCount:m.intermission);

    const contact=stoppedExchange(kind);
    Object.assign(contact.target,{x:0,z:.9,angle:0});
    updatePiece(contact.m,"chair",{x:0,z:-.3,flight:{physical:true,t:0,slot:0,
      x:0,z:-.3,y:.4,vx:0,vz:8.7,vy:0,radius:.3,angle:0,spin:1}});
    const hp=contact.target.hp,poise=contact.target.poise,hits=contact.source.hits;
    step(contact.m,{0:{},1:{}});
    assert.equal(contact.m.objects[0].flight,null,kind+" still resolves the collision");
    assert.ok(contact.m.objects[0].settle);
    assert.equal(contact.target.hp,hp);
    assert.equal(contact.target.poise,poise);
    assert.equal(contact.source.hits,hits);
    assert.equal(contact.m.events.some(e=>e.type==="gear-hit"),false,kind+" cannot restart combat through late damage");
  }
});

test("real lock steps advance projectiles and one contact releases both partners once",()=>{
  const {m}=stoppedExchange("lock");
  for(let i=0;i<30;i++)step(m,{0:{},1:{}});
  const chair=m.objects[0],arc=objectArc(chair.flight,m.tick);
  assert.ok(m.lock);
  assert.equal(m.objectTickAt,m.tick);
  assert.ok(Math.abs(chair.z-arc.z)<1e-9 && chair.z>4);

  const contact=stoppedExchange("lock");
  Object.assign(contact.target,{x:0,z:.3,angle:Math.PI});
  updatePiece(contact.m,"chair",{x:0,z:-.3,flight:{physical:true,t:0,slot:0,
    x:0,z:-.3,y:1.23,vx:0,vz:8.7,vy:0,radius:.3,angle:0,spin:1}});
  step(contact.m,{0:{},1:{}});
  assert.equal(contact.m.lock,null);
  assert.notEqual(contact.source.mode,"lock");
  assert.notEqual(contact.target.mode,"trapped");
  assert.equal(contact.m.events.filter(e=>e.type==="gear-hit").length,1);
  assert.equal(contact.m.objects[0].flight,null);
});


test("persistent settle packets interpolate positions without snapping or exposing early state",()=>{
  const old={kind:"chair",x:1,z:2,outside:false,owner:null,brokenAt:null,restTilt:Math.PI/2,
    settle:{t:10,x:1,z:2,y:.3,vx:1,vz:0,vy:0,angle:0,spin:1}};
  const next={...old,x:1.6,z:2.2,settle:{...old.settle}};
  const before=structuredClone(old);
  const sample=sampleObjectFrames([old],[next],25,.5)[0];
  assert.ok(Math.abs(sample.x-1.3)<1e-9);
  assert.ok(Math.abs(sample.z-2.1)<1e-9);
  assert.equal(sample.settle.t,10);
  assert.deepEqual(old,before);
  const finished={...next,settle:null,restAngle:.65};
  assert.equal(sampleObjectFrames([old],[finished],49.9,.5)[0].settle.t,10);
  assert.equal(sampleObjectFrames([old],[finished],50,.5)[0].settle,null);
  const bounce={...next,settle:{...next.settle,t:27}};
  assert.equal(sampleObjectFrames([old],[bounce],26,.5)[0],old);
  assert.equal(sampleObjectFrames([old],[bounce],27,.5)[0],bounce);
});
