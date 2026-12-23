// tools/tests/render-attribution.test.mjs
// Evidence aggregation must not invent cost, hide truncation or change GL calls.
import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {parseOptions,summarizeTrace,unionDuration,installWebGLObservation,networkFailureKind} from '../render-attribution.mjs';

const revision='a'.repeat(40);
const markers=[{ph:'R',name:'FRWF:render-attribution:start',ts:1000},
  {ph:'R',name:'FRWF:render-attribution:end',ts:5000}];
const span=(name,ts,dur,pid=1,tid=2)=>({ph:'X',name,cat:'gpu',ts,dur,pid,tid});

test('diagnostic arguments require exact identity, loopback and a bounded quiet interval',()=>{
  assert.equal(parseOptions(['--revision',revision]).durationMs,12000);
  assert.equal(parseOptions(['--serve','--revision',revision]).serve,true);
  assert.equal(parseOptions(['--revision',revision,'--base-url','http://localhost:4000/']).baseURL,'http://localhost:4000');
  for(const argv of [[],['--revision','main'],['--revision',revision,'--duration-ms','20001'],
    ['--revision',revision,'--duration-ms','0'],['--revision',revision,'--duration-ms','1.2'],
    ['--revision',revision,'--base-url','https://example.com'],
    ['--revision',revision,'--base-url','http://127.0.0.1/path'],
    ['--revision',revision,'--base-url','http://user:pass@localhost'],
    ['--serve','--revision',revision,'--base-url','https://localhost'],
    ['--revision',revision,'--unknown','1']])assert.throws(()=>parseOptions(argv));
});

test('trace unions preserve overlapping and adjacent intervals without summing nested work',()=>{
  assert.equal(unionDuration([[0,10],[2,5],[10,15],[20,25],[NaN,20],[8,2]]),20);
  const summary=summarizeTrace({traceEvents:[...markers,
    {ph:'M',name:'process_name',pid:1,args:{name:'GPU Process'}},
    {ph:'M',name:'thread_name',pid:1,tid:2,args:{name:'CrGpuMain'}},
    span('Submit',1000,4000),span('Decode',2000,2000),span('Shader',2200,800)]});
  assert.equal(summary.window.wallMs,4);
  const thread=summary.threads[0];
  assert.equal(thread.process,'GPU Process');assert.equal(thread.thread,'CrGpuMain');
  assert.equal(thread.tracedSpanUnionMs,4);
  assert.equal(thread.events.reduce((sum,event)=>sum+event.inclusiveMs,0),6.8);
  assert.match(summary.interpretation,/must not be summed/);
});

test('static-preview service failures remain explicit without masking failed assets or other origins',()=>{
  const base='http://127.0.0.1:4187';
  assert.equal(networkFailureKind(base+'/api/fight-lab',base),'serviceFailures');
  assert.equal(networkFailureKind(base+'/api',base),'serviceFailures');
  for(const url of [base+'/assets/arena.js',base+'/apiculture',base+'/art/chad.glb','https://elsewhere.test/api/asset'])
    assert.equal(networkFailureKind(url,base),'assetFailures');
});

test('recorded thread time remains separate and is never invented for missing or clipped spans',()=>{
  const summary=summarizeTrace([...markers,
    {...span('readback',1100,3000),tdur:12},span('unmeasured',2000,100),
    {...span('clipped',0,6000),tdur:4000},
    {ph:'B',name:'paired',pid:1,tid:2,ts:2000,tts:100},
    {ph:'E',pid:1,tid:2,ts:2100,tts:140}]);
  const rows=new Map(summary.threads[0].events.map(row=>[row.name,row]));
  assert.equal(rows.get('readback').recordedThreadDurationMs,.012);
  assert.equal(rows.get('readback').inclusiveMs,3);
  assert.equal(rows.get('paired').recordedThreadDurationMs,.04);
  assert.equal(rows.get('unmeasured').recordedThreadDurationMs,null);
  assert.equal(rows.get('unmeasured').unavailableThreadDurationSamples,1);
  assert.equal(rows.get('clipped').recordedThreadDurationMs,null);
  assert.equal(rows.get('clipped').clippedThreadDurationSamples,1);
});

test('summary clips spans to markers, keeps threads distinct and accounts for unpaired and async events',()=>{
  const summary=summarizeTrace([...markers,span('outer',0,6000),span('second-thread',1000,4000,1,3),
    {ph:'B',name:'decode',pid:2,tid:3,ts:1800},
    {ph:'E',pid:2,tid:3,ts:2300},
    {ph:'E',pid:7,tid:2,ts:2300},
    {ph:'B',pid:8,tid:2,ts:2300,name:'unfinished'},
    span('invalid',1000,-1),{ph:'b',name:'present',pid:1,tid:2,ts:1000},
    {ph:'e',name:'present',pid:1,tid:2,ts:4000}]);
  assert.equal(summary.threads.length,3);
  assert.equal(summary.threads[0].events[0].clippedSpans,1);
  assert.equal(summary.accounting.pairedSpans,1);assert.equal(summary.accounting.unmatchedBegin,1);
  assert.equal(summary.accounting.unmatchedEnd,1);assert.equal(summary.accounting.invalidDuration,1);
  assert.equal(summary.accounting.unattributedAsyncEvents,2);
  assert.equal(summary.threads.find(row=>row.pid===2).events[0].inclusiveMs,.5);
});

test('missing or duplicate capture boundaries cannot produce an apparently measured interval',()=>{
  assert.throws(()=>summarizeTrace([markers[0],span('draw',1000,100)]));
  assert.throws(()=>summarizeTrace([...markers,markers[0]]));
  assert.throws(()=>summarizeTrace([{...markers[0],ts:6000},markers[1]]));
});

test('WebGL observer preserves calls and returns, records actual shaders and restores methods',()=>{
  const calls=[];
  class GLBase{
    drawArrays(...args){calls.push(['drawArrays',...args]);return 11;}
  }
  class GL extends GLBase{
    constructor(){super();this.canvas={id:'arena'};this.drawingBufferWidth=1600;this.drawingBufferHeight=1000;}
    shaderSource(...args){calls.push(['shaderSource',...args]);return 12;}
    attachShader(...args){calls.push(['attachShader',...args]);return 13;}
    useProgram(...args){calls.push(['useProgram',...args]);return 14;}
    bindFramebuffer(...args){calls.push(['bindFramebuffer',...args]);return 15;}
    viewport(...args){calls.push(['viewport',...args]);return 16;}
    drawElementsInstanced(...args){calls.push(['drawElementsInstanced',...args]);return 17;}
  }
  const original=GL.prototype.drawElementsInstanced,marks=[];let time=0;
  const realm={WebGL2RenderingContext:GL,window:{},performance:{now:()=>++time,mark:value=>marks.push(value)}};
  runInNewContext(`(${installWebGLObservation.toString()})()`,realm);
  const observer=realm.window.frwfRenderAttribution,gl=new GL(),shader={},program={},target={};
  assert.equal(gl.shaderSource(shader,'actual shader input'),12);assert.equal(gl.attachShader(program,shader),13);
  assert.equal(gl.useProgram(program),14);assert.equal(gl.bindFramebuffer(0x8D40,target),15);
  assert.equal(gl.viewport(0,0,1600,1000),16);
  gl.drawArrays(4,0,3);assert.equal(observer.report().drawCount,0);
  observer.start();assert.equal(gl.drawElementsInstanced(4,6,5123,0,5),17);
  gl.drawArrays(4,0,3);
  const result=observer.stop();
  assert.equal(result.drawCount,2);assert.equal(result.submissions[0].elements,30);
  assert.equal(result.submissions[0].submissionMs,1);assert.equal(result.programs[0].shaders[0],'actual shader input');
  assert.equal(result.contexts[0].width,1600);assert.equal(result.contexts[0].height,1000);
  assert.deepEqual(marks,['FRWF:render-attribution:start','FRWF:render-attribution:end']);
  assert.deepEqual(calls.at(-2),['drawElementsInstanced',4,6,5123,0,5]);
  assert.throws(()=>observer.start());observer.restore();
  assert.equal(GL.prototype.drawElementsInstanced,original);
  assert.equal(Object.hasOwn(GL.prototype,'drawArrays'),false);
});

test('submission budget reports omitted observations while preserving every original draw',()=>{
  let calls=0,time=0;
  class GL{drawArrays(){calls++;return calls;}}
  const realm={WebGL2RenderingContext:GL,window:{},performance:{now:()=>++time,mark(){}}};
  runInNewContext(`(${installWebGLObservation.toString()})()`,realm);
  const observer=realm.window.frwfRenderAttribution,gl=new GL();observer.start();
  for(let i=0;i<100002;i++)assert.equal(gl.drawArrays(4,0,3),i+1);
  const result=observer.stop();
  assert.equal(calls,100002);assert.equal(result.drawCount,100002);assert.equal(result.dropped,2);
  assert.equal(result.submissions[0].calls,100000);observer.restore();
});

test('missing WebGL2 capability is explicit and does not install drawing substitutions',()=>{
  const realm={window:{},performance:{mark(){}}};
  runInNewContext(`(${installWebGLObservation.toString()})()`,realm);
  assert.equal(realm.window.frwfRenderAttribution.report().supported,false);
  realm.window.frwfRenderAttribution.restore();
});
