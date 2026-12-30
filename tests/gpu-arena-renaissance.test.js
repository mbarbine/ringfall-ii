import test from "node:test";
import assert from "node:assert/strict";
import {PerspectiveCamera,Vector3} from "three";
import {ArenaPacing,profiles,selectProfile,arenaDimensions,safeForResize} from "../src/gpu-arena-quality.js";
import {ArenaReview} from "../src/gpu-arena-review.js";
import {arenaDirector,coverage} from "../src/gpu-arena-director.js";
import {benchmarkMatch} from "../src/render-lab-arena.js";
import {compareRenderResults} from "../src/render-lab-benchmark.js";
import {createMatch,currentRules,step} from "../src/simulation.js";
import {replayState} from "../src/replay-tape.js";

const card=()=>createMatch({ids:["chad","dale"],venue:"dome",rules:currentRules,seed:418001,closeStart:true});
const clear=()=>({tick:600,phase:"live",events:[],players:[{mode:"ready"},{mode:"ready"}]});
test("six explicit ceilings, automatic device fit and a still-only capture buffer",()=>{
 assert.deepEqual(Object.keys(profiles),["compatibility","performance","balanced","cinematic","ultra","capture"]);
 assert.equal(selectProfile("auto",{cores:2}),"compatibility");
 assert.equal(selectProfile("auto",{coarse:true}),"performance");
 assert.equal(selectProfile("auto",{cores:8,memory:8}),"balanced");
 assert.equal(selectProfile("constructor"),"balanced");
 assert.equal(selectProfile("ultra",{cores:2}),"ultra");
 for(const [id,preset] of Object.entries(profiles)){
  assert(Object.isFrozen(preset));
  for(const w of [0,NaN,320,677,1151,99999]){
   const [x,y]=arenaDimensions(id,w,.875);
   assert(x>0&&x<=preset.width);assert.equal(x*9,y*16);
  }
 }
 assert.deepEqual(arenaDimensions("capture",2200,1),[1920,1080]);
 assert.deepEqual(arenaDimensions("capture",2200,.5,true),[3840,2160]);
 assert.deepEqual(arenaDimensions("capture",2200,1,true,2048),[2048,1152]);
});

test("pacing defers to every critical exchange, handles stalls and recovers only after three clean windows",()=>{
 const match=clear(),p=new ArenaPacing();
 const sample=(n,ms=39)=>{for(let i=0;i<n;i++)assert.equal(p.observe(ms,match,true),null);};
 sample(119);match.pin={};sample(1);assert.equal(p.scale,1);
 match.pin=null;match.lock={};sample(1);match.lock=null;
 match.players[0].pendingPresses=[{}];sample(1);match.players[0].pendingPresses=[];
 match.players[1].mode="carried";sample(1);match.players[1].mode="ready";
 match.events=[{t:599}];sample(1);assert(!safeForResize(match));
 match.tick+=30;
 assert.deepEqual(p.observe(39,match,true),{tick:630,scale:.875,reason:"pressure"});
 sample(60+359,16);assert.equal(p.scale,.875);
 assert.equal(p.observe(16,match,true).scale,1);
 sample(240+119);sample(1,1002);sample(119);
 assert.equal(p.observe(39,match,true).scale,.875);
 assert.equal(p.observe(39,match,false).reason,"manual");assert.equal(p.scale,1);
});

test("rewind uses the recorded commands, checks authority and never owns the live bout",()=>{
 const m=card(),review=new ArenaReview(),observed=new Map();
 assert.throws(()=>review.open(m),/Play a few/);
 for(let i=0;i<599&&!m.result;i++){
  const command={act:i%67===0?"kick":null,pressId:i+1};
  review.capture(m,command);step(m,{0:command});
  command.act="slam";
  observed.set(m.tick,replayState(m));
 }
 const terminal=structuredClone(m),cut=review.open(m);
 assert(m.tick>480);assert.equal(cut.first,m.tick-480);
 assert(review.checkpoints.length<=17&&review.commands.size<=510);
 assert(cut.marks.length>0);
 const at=cut.marks.at(-1);
 const impact=cut.seek(at.t);
 assert(impact.events.some(e=>e.n===at.n&&e.type===at.type));
 const preceding=cut.warmup(at.t);
 assert(preceding.length<=72);
 for(const frame of preceding)assert.equal(replayState(frame),observed.get(frame.tick));
 impact.players[0].hp=1000;
 for(const tick of [cut.through,cut.first,cut.first+42,at.t,at.t]){
  assert.equal(replayState(cut.seek(tick)),observed.get(tick));
 }
 cut.trim(cut.first+1,cut.through-1);
 assert.throws(()=>cut.seek(cut.first),/Outside/);
 assert.throws(()=>cut.seek(cut.through),/Outside/);
 assert.throws(()=>cut.trim(-1,cut.through),/trim/);
 assert.throws(()=>cut.trim(6,6),/trim/);
 assert.deepEqual(m,terminal);
 const wrong=structuredClone(m);wrong.rng^=5;
 assert.throws(()=>review.open(wrong),/differs/);
 review.commands.delete(m.tick-1);
 assert.throws(()=>review.open(m),/Missing/);
});

test("checkpoint drift and even cosmetic event rewrites cannot produce a verified replay",()=>{
 const m=card(),review=new ArenaReview();
 for(let i=0;i<75;i++){review.capture(m,{});step(m,{0:{}});}
 review.checkpoints[1].players[0].hp-=1;
 assert.throws(()=>review.open(m),/differs at tick 30/);
 review.checkpoints[1].players[0].hp+=1;
 m.events.push({type:"unobserved",n:300,t:74});
 assert.throws(()=>review.open(m),/differs/);
});

function framing(){
 const camera=new PerspectiveCamera(34,16/9,.05,100);
 const target=new Vector3(0,1,0);
 camera.position.set(0,1.5,5);camera.lookAt(target);
 const points=[-.65,.65].map(x=>[1.8,1.15,.93,.99,1.1,.1,.1].map(y=>new Vector3(x,y,0)));
 return {camera,points,target};
}
test("camera scoring penalizes real obstructions and rejects a side reversal or a camera inside a post",()=>{
 const {camera,points,target}=framing();
 const original=coverage(camera,points,[],.38);
 assert(Number.isFinite(original));
 const post={x:.325,z:2.5,base:0,top:2,radius:.12};
 assert(coverage(camera,points,[post],.38)<original);
 assert.equal(coverage(camera,points,[{...post,x:0,z:5}],.38),-Infinity);
 camera.position.z=-5;camera.lookAt(target);
 assert.equal(coverage(camera,points,[],.38),-Infinity);
});
test("director respects fixed, authored, reduced motion, counts and manual review constraints",()=>{
 const {camera,target}=framing(),tracker=arenaDirector(),m=clear();
 const arena={presentation:{director:true},minimizeMotion:{matches:false},camPos:camera.position.clone(),toward:target,camera};
 for(const context of [{fixed:true},{shot:{}},{closePin:true},{replayEvent:{freeze:true}}]){
  tracker.direct(arena,m,1/60,context);assert.equal(tracker.evidence,null);
 }
 arena.minimizeMotion.matches=true;tracker.direct(arena,m,1/60,{});assert.equal(tracker.evidence,null);
 assert.deepEqual(arena.camPos,camera.position);
 arena.presentation.orbit={yaw:95,tilt:65,distance:7.5};
 const before=structuredClone(m);
 tracker.direct(arena,m,0,{replayEvent:{freeze:true}});
 assert.equal(tracker.evidence.mode,"orbit");
 assert(Math.abs(arena.camPos.distanceTo(target)-7.5)<1e-6);assert.deepEqual(m,before);
});

test("full-scene sample has independent equal authority, bounded inputs and all 120 matched frames",()=>{
 const a=benchmarkMatch(),b=benchmarkMatch();
 for(let i=0;i<150;i++){a.advance(i);b.advance(i);}
 assert.equal(a.match.tick,149);assert.notEqual(a.match,b.match);
 const terminal=replayState(a.match);assert.equal(terminal,replayState(b.match));
 assert(a.match.events.some(e=>e.outcome));
 assert.throws(()=>a.advance(151),/Invalid/);assert.throws(()=>b.advance(2),/Invalid/);
 const sample={status:"measured",triangles:4512,drawCalls:28,frameIntervalMs:{count:120,p95:23},
  renderCpuMs:{count:120,p95:14},workload:{terminal,submissions:Array.from({length:120},(_,i)=>[i+30,28,4512])}};
 const candidate=structuredClone(sample);
 assert.equal(compareRenderResults(sample,candidate).status,"matched-submission");
 candidate.workload.submissions[72][2]--;
 assert.equal(compareRenderResults(sample,candidate).status,"different-workload");
 candidate.workload.submissions[72][2]++;
 candidate.workload.terminal+="x";
 assert.equal(compareRenderResults(sample,candidate).status,"different-workload");
 delete candidate.workload.submissions[57];
 assert.equal(compareRenderResults(sample,candidate).status,"incomplete");
});
