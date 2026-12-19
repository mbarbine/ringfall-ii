import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {createThrowClinic,observeThrowClinic,throwClinicCue,throwClinicPartner} from "../src/throw-clinic.js";

function exercise(options={}){
 const m=createMatch({rules:39,ids:["chad","dale"],venue:"dome",seed:17,opening:"pocket",closeStart:true,...options});
 const g=createThrowClinic(m),[f,p]=m.players;
 let press=0;
 const tick=(act,extra={})=>{
  const partner=throwClinicPartner(g,m);
  step(m,{0:act?{act,pressId:++press,...extra}:{},1:partner});
  const before=JSON.stringify(m);
  observeThrowClinic(g,m);
  assert.equal(JSON.stringify(m),before,"the tutor only observes authority");
 };
 const until=(condition,limit=290)=>{
  for(let n=0;n<limit&&!condition();n++)tick();
  assert.ok(condition(),"the actual simulation reached the planned phase");
 };
 const approach=()=>until(()=>f.mode==="ready"&&p.mode==="ready"&&Math.hypot(p.x-f.x,p.z-f.z)<=1.32);
 const front=(release="slam")=>{
  approach();
  tick("grapple");
  assert.equal(g.stage,1);
  until(()=>m.tick>=f.gripReadyAt);
  tick(release);
  until(()=>f.mode==="throw");
  assert.equal(g.stage,1,"startup is not credited as contact");
  assert.match(throwClinicCue(g).label,/Watch the landing/);
  until(()=>g.stage===2);
  assert.ok(m.events.some(e=>e.type==="throw"&&e.slot===0&&e.target===1&&e.outcome==="hit"));
 };
 const turn=()=>{
  approach();tick("grapple");
  until(()=>g.stage===3&&m.tick>=f.gripReadyAt);
  tick("dodge");
  until(()=>g.stage===4&&f.age>=19);
  assert.ok(f.rear&&p.rear);
 };
 return {m,g,f,p,tick,until,front,turn};
}
test("guided clinic earns real front and rear throws, then resets cleanly",()=>{
 const {m,g,front,turn,tick,until}=exercise();
 assert.match(throwClinicCue(g).label,/Grab/);
 front();turn();tick("throw");
 until(()=>g.stage===5);
 assert.ok(m.events.some(e=>e.type==="throw"&&e.move==="german_suplex"&&e.outcome==="hit"&&e.slot===0));
 assert.equal(throwClinicCue(g).complete,true);
 assert.equal(createThrowClinic(m).stage,0);
});

test("a different rear release does not complete the German clinic",()=>{
 const {m,g,f,front,turn,tick,until}=exercise();
 front();turn();
 tick("throw",{x:Math.sin(f.angle),z:Math.cos(f.angle)});
 until(()=>g.stage===2);
 assert.ok(m.events.some(e=>e.type==="throw"&&e.move==="full_nelson_slam"&&e.outcome==="hit"&&e.slot===0));
 assert.equal(throwClinicCue(g).complete,false);
});

test("a missed Grab does not advance practice",()=>{
 const {m,g,f,p,tick,until}=exercise();
 f.x=0;p.x=4;
 tick("grapple");
 assert.equal(g.stage,0);
 assert.equal(f.action,"grapple_miss");
 assert.equal(observeThrowClinic(g,m),false);
 until(()=>f.mode==="ready");
 assert.equal(g.stage,0);
});


test("the same clinic can be completed with the Action button for both releases",()=>{
 const {m,g,front,turn,tick,until}=exercise();
 front("action");turn();tick("action");
 until(()=>g.stage===5);
 assert.ok(m.events.some(e=>e.type==="throw"&&e.move==="german_suplex"&&e.outcome==="hit"&&e.slot===0));
});

test("the coach explains a separated pair and resumes after re-entry",()=>{
 const {m,g,f,p,tick,until}=exercise();
 f.x=5.3;f.z=2;p.x=3;p.z=2;
 tick("action");
 until(()=>f.mode==="ready"&&f.outside);
 assert.match(throwClinicCue(g).label,/same side of the ropes/);
 tick("action");
 until(()=>f.mode==="ready"&&!f.outside);
 assert.match(throwClinicCue(g).label,/Grab/);
 assert.equal(m.events.filter(e=>e.type==="entry").length,1);
});

test("a completed throw records its actual floor impact without changing damage or timing",()=>{
 const published=exercise({impactPolicy:"floor-cues-v1"});
 const archived=exercise();
 published.front();archived.front();
 const newer=published.m.events.find(e=>e.type==="throw"&&e.outcome==="hit");
 const older=archived.m.events.find(e=>e.type==="throw"&&e.outcome==="hit");
 assert.equal(newer.surfaceImpact.kind,"throw");
 assert.equal(newer.surfaceImpact.material,"canvas");
 assert.deepEqual([newer.surfaceImpact.x,newer.surfaceImpact.z],newer.deck.slice(0,2));
 const {surfaceImpact,...sameEvent}=newer;
 assert.deepEqual(sameEvent,older);
 assert.equal(archived.p.hp,published.p.hp);
});
