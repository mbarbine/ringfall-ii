import test from "node:test";
import assert from "node:assert/strict";
import {createDrawTiming,drawStages} from "../src/arena-draw-timing.js";

function fixture(){
 let at=0;
 const timing=createDrawTiming(()=>at);
 const visual={tick:41.5,players:[{mode:"grip",age:2,action:"lift",name:"PRIVATE"},
  {mode:"held",age:2,outside:true,id:"PRIVATE",action:"../../PRIVATE"}]};
 const match={tick:42,events:[{t:40,type:"lift",outcome:"ok",notes:"PRIVATE"}]};
 const arena={angle:"Hard cam",camera:{fov:35,position:{x:1,y:2,z:3}},
  cinemaEvidence:{visible:{current:true,tick:41.5,kind:"carry",owner:"arena",renderFrame:22}},
  renderer:{info:{memory:{textures:5},render:{calls:30,triangles:2457},programs:[{},{}]}}};
 function draw(delay=0,cost={},tail=0){
  at+=delay;
  timing.begin(at);
  for(const stage of drawStages){at+=cost[stage]??1;timing.mark(stage);}
  at+=tail;
  timing.end(at,arena,match,visual);
 }
 return {timing,draw,visual,match,arena};
}

test("separate time outside the draw from the submission, setup phases and return to the caller",()=>{
 const {timing,draw}=fixture();
 draw(1000,{pose:44},1);
 draw(170,{submit:12},2);
 draw(3,{venue:94});
 const r=timing.report();
 assert.equal(r.frames,3);assert.equal(r.invalid,0);
 assert.equal(r.overBudget,3);assert.equal(r.over50,2);assert.equal(r.over100,1);
 assert.equal(r.stages.pose.totalMs,46);
 assert.equal(r.stages.pose.peak.row.gapMs,null);
 assert.equal(r.stages.submit.peak.ms,12);
 assert.equal(r.maximumDraw.frame,3);
 assert.equal(r.maximumDraw.drawMs,102);
 const row=r.largestGaps[0];
 assert.equal(row.gapMs,192);assert.equal(row.outsideMs,170);
 assert.equal(row.drawMs,22);assert.equal(row.tailMs,2);
 assert.equal(row.drawMs,Object.values(row.phases).reduce((a,b)=>a+b,0)+row.tailMs);
 assert.deepEqual(row.camera,{angle:"Hard cam",cue:"carry",frame:22,shot:null,eye:[1,2,3],fov:35});
 assert.equal(row.renderer.triangles,2457);
 assert.equal(row.players[1].move,null);
 assert.equal(JSON.stringify(r).includes("PRIVATE"),false);
});

test("bounded peaks retain primitive observations and reports never expose scene references",()=>{
 const {timing,draw,visual,arena,match}=fixture();
 draw(0,{pose:200});
 visual.players[0].mode="ready";arena.camera.position.x=8;
 match.events[0].outcome="changed";arena.cinemaEvidence.visible.tick--;
 for(let i=1;i<=90;i++)draw(i);
 const report=timing.report();
 assert.equal(report.frames,91);
 assert.deepEqual(report.largestGaps.map(row=>row.outsideMs),[90,89,88,87,86,85,84,83]);
 assert.equal(report.maximumDraw.camera.eye[0],1);
 assert.equal(report.maximumDraw.players[0].mode,"grip");
 assert.equal(report.maximumDraw.event.outcome,"ok");
 assert.equal(report.largestGaps[0].camera.cue,null);
 report.largestGaps[0].camera.eye[0]=0;report.stages.pose.peak.ms=0;
 assert.equal(timing.report().largestGaps[0].camera.eye[0],8);
 assert.equal(timing.report().stages.pose.peak.ms,200);
});

test("suspension drops the pause interval and rematch starts with empty evidence",()=>{
 const {timing,draw}=fixture();
 draw();draw(7);timing.suspend();draw(50000);draw(4);
 assert.deepEqual(timing.report().largestGaps.map(row=>row.outsideMs),[7,4]);
 timing.reset();
 const r=timing.report();
 assert.equal(r.frames,0);assert.equal(r.invalid,0);
 assert.equal(r.maximumDraw,null);assert.deepEqual(r.largestGaps,[]);
 assert.ok(Object.values(r.stages).every(s=>s.totalMs===0&&s.peak===null));
 draw(80000);assert.equal(timing.report().maximumDraw.gapMs,null);
});

test("invalid or incomplete draws are counted once, preserve earlier peaks and never bridge a gap",()=>{
 const {timing,draw,visual,arena,match}=fixture();
 draw();
 timing.begin(9);timing.mark("gear");timing.end(10,arena,match,visual);
 timing.begin(9);timing.mark("prepare");timing.end(10,arena,match,visual);
 draw(3,{gear:-1});draw(10,{},-1);
 draw(1);
 const r=timing.report();
 assert.equal(r.frames,2);assert.equal(r.invalid,4);assert.deepEqual(r.largestGaps,[]);
 assert.equal(r.stages.pose.totalMs,2);
 visual.tick=45;draw();
 visual.tick=41;visual.players.pop();draw();
 assert.equal(timing.report().invalid,6);
});

test("malformed clock readings and missing renderer context cannot break presentation",()=>{
 const {arena,match,visual}=fixture();
 for(const now of [()=>null,()=>Infinity,()=>{throw Error("no clock");}]){
  const timing=createDrawTiming(now);
  timing.begin(0);
  for(const stage of drawStages)timing.mark(stage);
  timing.end(9,arena,match,visual);
  assert.equal(timing.report().invalid,1);
  assert.equal(timing.report().frames,0);
 }
 const timing=createDrawTiming(()=>0);
 for(const start of [null,NaN,0]){
  timing.begin(start);
  for(const stage of drawStages)timing.mark(stage);
  timing.end(0,{},match,visual);
 }
 assert.equal(timing.report().invalid,2);
 assert.equal(timing.report().maximumDraw.renderer.calls,null);
});
