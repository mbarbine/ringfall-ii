import test from "node:test";
import assert from "node:assert/strict";
import {checkWindow,cpuSummary,distribution,drawGroups,indexMaps,metricDelta,phaseReadout,
  profileOptions,profilePlan,timingDifferences} from "../tools/renaissance/profile.mjs";
import {framePhaseCaption} from "../src/frame-phase-timing.js";
import {renderMetricsText} from "../src/render-metrics.js";

test("profiling requires a destination, bounded frames, valid series and full revision",()=>{
  const args=["--out","results"];
  for(const tail of [["--frames","59"],["--frames","301"],["--warmup","0"],["--warmup","1.5"],
    ["--series","live"],["--revision","1234"],["--maps","--series","timing"],["--base-url","remote"]])
    assert.throws(()=>profileOptions([...args,...tail]));
  assert.throws(()=>profileOptions([]));
  const v=profileOptions([...args,"--revision","3".repeat(40),"--maps","--series","cpu"]);
  assert.deepEqual([v.frames,v.warmup,v.maps,v.series],[150,30,true,"cpu"]);
});
test("only timing runs are counterbalanced and diagnostic flags never leak into ordinary runs",()=>{
  const plan=profilePlan(),timing=profilePlan("timing");
  assert.deepEqual(plan,[...timing,...profilePlan("cpu"),...profilePlan("graphics")]);
  assert.deepEqual(timing.map(p=>p.mode),["ordinary","evidence","tracked","polled","polled","tracked","evidence","ordinary"]);
  assert.ok(plan.filter(r=>r.mode==="ordinary").every(r=>!r.poll&&r.flags==="ordinary"));
  assert.ok(plan.filter(r=>r.mode==="polled").every(r=>r.poll&&r.flags==="tracked"));
  const runs=plan.map((p,i)=>({...p,complete:true,callbackMs:{mean:i+16,p95:i+20},callbackHz:60-i}));
  const differences=timingDifferences(runs);
  assert.equal(differences.length,8);
  assert.deepEqual(differences.filter(r=>r.before==="ordinary"&&r.after==="polled").map(r=>r.deltaMeanMs),[3,-3]);
  runs[0].complete=false;
  assert.ok(!timingDifferences(runs).some(r=>r.order==="forward"&&r.before==="ordinary"));
});
test("observer preserves long callbacks and missing CDP metrics",()=>{
  assert.deepEqual(distribution([1,2,3,4,90]),{count:5,mean:20,p50:3,p95:90,max:90});
  for(const v of [[],[NaN],[-1],[Infinity]])assert.throws(()=>distribution(v));
  const point=(duration,heap)=>({metrics:[{name:"TaskDuration",value:duration},{name:"JSHeapUsedSize",value:heap}]});
  const delta=metricDelta(point(1.31,1000),point(1.411,870));
  assert.deepEqual([delta.TaskDurationMs,delta.JSHeapUsedSize,delta.ScriptDurationMs],[101,-130,null]);
});
test("phase and GPU parsing uses the actual captions and never assumes an unavailable timer is fast",()=>{
  const phases=framePhaseCaption({frames:180,phases:{
    simulation:{calls:208,meanMs:.121,p95Ms:.64},arena:{calls:180,meanMs:7.07,p95Ms:16.98},hud:{calls:0}
  }});
  function read(gpu){
    return phaseReadout("private arbitrary text\n"+phases+renderMetricsText({snapshot:()=>({
      gpu,adapter:{renderer:"device name"},presentation:{calls:417,triangles:315912,renders:3}
    })}));
  }
  const measured=read({count:26,meanMs:12.13,p95Ms:24.77});
  assert.deepEqual(measured.gpu,{status:"measured",meanMs:12.1,p95Ms:24.8,samples:26});
  assert.deepEqual(measured.arena,{meanMs:7.1,p95Ms:17});
  assert.equal(measured.hud,null);
  assert.deepEqual(measured.presentation,{calls:417,roundedThousandsOfTriangles:316,renders:3});
  assert.doesNotMatch(JSON.stringify(measured),/private|device name/);
  for(const status of ["pending","disjoint","unavailable","timed out","invalid result","context lost"])
    assert.deepEqual(read({status,count:0}).gpu,{status,meanMs:null,p95Ms:null,samples:0});
  assert.throws(()=>phaseReadout("invalid"));
});
test("submission groups exclude other contexts and refuse dropped or failed draws",()=>{
  const draw={context:1,program:4,framebuffer:2,method:"drawElementsInstanced",calls:120,elements:240000,
    submissionMs:8,maxSubmissionMs:1,submissionsOver16Ms:0,thrownCalls:0};
  const observed={supported:true,drawCount:241,dropped:0,errors:[],contexts:[{id:1,canvasId:"arena"},{id:2,canvasId:"other"}],
    programs:[{id:4,shaders:["#define SHADER_TYPE MeshStandardMaterial\nattribute vec4 fanKit;\n// private"]}],
    submissions:[draw,{...draw},{...draw,context:2}]};
  const rows=drawGroups(observed,60);
  assert.equal(rows.length,1);
  assert.deepEqual([rows[0].geometry,rows[0].type,rows[0].target],["terrace","MeshStandardMaterial","offscreen"]);
  assert.deepEqual([rows[0].callsPerCallback,rows[0].elementsPerCallback,rows[0].wallMs],[4,8000,16]);
  assert.doesNotMatch(JSON.stringify(rows),/private/);
  assert.throws(()=>drawGroups({...observed,dropped:1},60));
  assert.throws(()=>drawGroups({...observed,submissions:[{...draw,thrownCalls:1}]},60));
});

const url="http://127.0.0.1:4187/assets/desk-X.js",local="/assets/desk-X.js";
const chunk={type:"chunk",code:"let a=1;",map:{version:3,names:["drawArena"],sources:["../../src/main.js"],mappings:"AAAAA"}};
const node=(id,functionName,children=[],url="")=>({id,children,callFrame:{functionName,url,lineNumber:0,columnNumber:0}});
const profile={startTime:100,endTime:6100,nodes:[
  node(1,"(root)",[2,4,5]),node(2,"a",[3],url),node(3,"a",[],url),
  node(4,"(idle)"),node(5,"secretName",[],"file:///private/secret?token=abc")
],samples:[2,3,3,4,5,5],timeDeltas:[1010,1000,1040,950,1000,1000]};
test("CPU labels bind identical script bytes only and count recursive stack frames once per sample",()=>{
  const maps=indexMaps([{output:[chunk]}]);
  const map=maps.match(Buffer.from(chunk.code));
  assert.ok(map);
  assert.equal(maps.match(Buffer.from(chunk.code+" ")),null);
  assert.equal(indexMaps([{output:[chunk,chunk]}]).match(Buffer.from(chunk.code)),null);
  const result=cpuSummary(profile,new Map([[local,map]]));
  assert.deepEqual([result.samples,result.idleSamples,result.mappedSelfSamples,result.localSelfSamples],[6,1,3,3]);
  assert.deepEqual(result.topInclusive[0],{source:"src/main.js",line:1,column:1,name:"drawArena",mapped:true,self:3,inclusive:3});
  assert.doesNotMatch(JSON.stringify(result),/secret|token|file:|private|http:/i);
  const generated=cpuSummary(profile,new Map([[local,null]]));
  assert.equal(generated.topSelf[0].source,"desk-X.js");
  assert.equal(generated.mappedSelfSamples,0);
  assert.equal(cpuSummary(profile).localSelfSamples,0);
});
test("malformed CPU trees and missing samples cannot silently produce a ranking",()=>{
  for(const change of [{samples:[]},{timeDeltas:[]},{samples:[99],timeDeltas:[20]},
    {nodes:[...profile.nodes,node(7,"b",[2])]},{nodes:[node(1,"a",[2]),node(2,"b",[1])]}])
    assert.throws(()=>cpuSummary({...profile,...change}));
});

function fixture(tracked=true){
  const controls={graphics:"auto",stats:false,venue:"dome",player:"chad",opponent:"dale",format:"standard",
    hidden:false,pace:"1×",reduced:false,autoReplay:false,entrances:false,width:960,height:540,dpr:1};
  const point=(frames,tick)=>({controls:{...controls},clockSeconds:300-Math.floor(tick/60),
    graphics:{renderer:"ANGLE",lost:false,width:960,height:540,antialias:true},
    gameplay:tracked?{tick,frames,rules:39,venue:"dome",phase:"live",ids:["chad","dale"],seed:21,quality:"auto",
      effectiveQuality:"auto",render:{shadows:true,pixelRatio:1},losses:0,attempted:1,faults:0,invalid:0}:null,
    trace:tracked?{card:1,invalid:0}:null,auditInvalid:tracked?0:null});
  return {flags:tracked?"tracked":"ordinary",before:point(30,43),after:point(188,317),elapsedMs:4710,frames:150};
}
test("timing distinguishes unobserved ordinary frames from observed authority and render counters",()=>{
  const ordinary=fixture(false),tracked=fixture();
  checkWindow(ordinary);checkWindow(tracked);
  assert.equal(ordinary.evidenceFrameDelta,undefined);
  assert.deepEqual([tracked.evidenceFrameDelta,tracked.authorityTickDelta,tracked.bracketDifferenceFrames],[158,274,8]);
  for(const change of [r=>r.after.gameplay.seed++,r=>r.after.gameplay.tick=3,r=>r.before.controls.hidden=true,
    r=>r.after.controls.reduced=true,r=>r.after.graphics.width=800,r=>r.after.trace.invalid++,
    r=>r.before.gameplay.render.shadows=false,r=>r.before.gameplay.faults++,r=>r.after.controls.stats=true]){
    const bad=fixture();change(bad);assert.throws(()=>checkWindow(bad));
  }
  ordinary.after.clockSeconds=ordinary.before.clockSeconds;
  assert.throws(()=>checkWindow(ordinary));
});

test("older sources still require visual auditing while a declared combat trace cannot disappear",()=>{
  const prior=fixture();
  prior.before.trace=prior.after.trace=null;
  assert.throws(()=>checkWindow(prior),/flags/);
  prior.traceShipped=false;
  checkWindow(prior);
  prior.after.auditInvalid=null;
  assert.throws(()=>checkWindow(prior),/flags/);
  const current=fixture();
  current.traceShipped=false;
  assert.throws(()=>checkWindow(current),/flags/);
});
