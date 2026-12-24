// tests/render-metrics.test.js
// A controlled GPU queue proves observation never waits or changes presentation work.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRenderMetrics,renderMetricsText} from '../src/render-metrics.js';
import {Arena} from '../src/arena.js';
import {createCinemaEvidence} from '../src/cinema-evidence.js';

function fixture({supported=true,autoReset=true,debugSupported=false,debugValue='ANGLE (fixture renderer)',
    debugThrows=false,debugParameterThrows=false,timerThrows=false}={}){
  const queries=new Set(),deleted=[],results=[],extension={TIME_ELAPSED_EXT:1,GPU_DISJOINT_EXT:2};
  const debugExtension={UNMASKED_RENDERER_WEBGL:6};
  let next=0,current=null,disjoint=false,lost=false,extensions=0,debugExtensions=0,adapterReads=0,ended=0,maxPending=0;
  const gl={CURRENT_QUERY:3,QUERY_RESULT_AVAILABLE:4,QUERY_RESULT:5,
    getExtension(name){
      if(name==='WEBGL_debug_renderer_info'){
        debugExtensions++;if(debugThrows)throw Error('renderer extension blocked');
        return debugSupported?debugExtension:null;
      }
      assert.equal(name,'EXT_disjoint_timer_query_webgl2');extensions++;
      if(timerThrows)throw Error('elapsed timer blocked');
      return supported?extension:null;
    },
    isContextLost:()=>lost,
    getQuery(target,pname){assert.equal(target,1);assert.equal(pname,3);return current;},
    getParameter(pname){
      if(pname===debugExtension.UNMASKED_RENDERER_WEBGL){
        adapterReads++;if(debugParameterThrows)throw Error('renderer parameter blocked');return debugValue;
      }
      assert.equal(pname,2);return disjoint;
    },
    createQuery(){const query={id:++next,ready:false,ns:5000000000};queries.add(query);maxPending=Math.max(maxPending,queries.size);return query;},
    beginQuery(target,query){assert.equal(target,1);assert.equal(current,null);assert.ok(queries.has(query));current=query;},
    endQuery(target){assert.equal(target,1);assert.ok(current);ended++;current=null;},
    getQueryParameter(query,pname){
      assert.ok(queries.has(query));
      if(pname===4)return query.ready;
      assert.equal(pname,5);assert.equal(query.ready,true,'A result read must never wait for the GPU');
      results.push(query.id);return query.ns;
    },
    deleteQuery(query){assert.ok(queries.delete(query));deleted.push(query.id);},
    finish(){assert.fail('No forced graphics completion');},
    readPixels(){assert.fail('No framebuffer readback');}
  };
  const info={autoReset,render:{frame:11,calls:5,triangles:12,points:0,lines:0},
    reset(){for(const key of ['calls','triangles','points','lines'])this.render[key]=0;}};
  const renderer={info,getContext:()=>gl};
  const metrics=createRenderMetrics(renderer);
  const pass=(calls,triangles)=>{if(info.autoReset)info.reset();info.render.frame++;info.render.calls+=calls;info.render.triangles+=triangles;};
  const frame=()=>{metrics.begin();info.render.calls+=14;info.render.triangles+=2000;pass(150,45000);pass(1,2);metrics.end();};
  return {metrics,renderer,gl,queries,deleted,results,pass,frame,
    ready(ns){for(const q of queries){q.ready=true;if(ns!==undefined)q.ns=ns;}},
    disjoint(value){disjoint=value;},lost(value){lost=value;},foreign(value){current=value;},
    counts:()=>({extensions,debugExtensions,adapterReads,ended,maxPending,current})};
}

test('complete presentation includes shadow, scene and composite and restores auto reset',()=>{
  const f=fixture();f.frame();
  assert.deepEqual(f.metrics.snapshot().presentation,{renders:2,calls:165,triangles:47002,points:0,lines:0});
  assert.equal(f.renderer.info.render.frame,13);
  assert.equal(f.renderer.info.autoReset,true);
  f.frame();assert.equal(f.metrics.snapshot().presentation.calls,165);
  assert.equal(f.renderer.info.render.frame,15);
  f.metrics.dispose();
});

test('a caller-owned accumulation window is preserved while frame counts are isolated',()=>{
  const f=fixture({autoReset:false});f.frame();f.frame();
  assert.equal(f.renderer.info.autoReset,false);
  assert.equal(f.renderer.info.render.calls,335);
  assert.equal(f.metrics.snapshot().presentation.calls,165);
  f.metrics.dispose();
});

test('unavailable timer extension retains workload counts without inventing a duration',()=>{
  const f=fixture({supported:false});f.frame();
  assert.equal(f.metrics.snapshot().gpu.status,'unavailable');
  assert.equal(f.metrics.snapshot().gpu.meanMs,null);
  assert.equal(f.queries.size,0);
  assert.match(renderMetricsText(f.metrics),/Draws 165.*GPU commands unavailable/);
});

test('the optional renderer label is queried only once per metrics instance',()=>{
  const value='ANGLE (fixture renderer, synthetic backend)';
  const f=fixture({debugSupported:true,debugValue:value});
  assert.deepEqual(f.metrics.snapshot().adapter,{status:'reported',renderer:value});
  for(let i=0;i<18;i++)f.frame();
  assert.equal(f.counts().debugExtensions,1);assert.equal(f.counts().adapterReads,1);
  assert.ok(renderMetricsText(f.metrics).endsWith('GPU renderer '+value));
  const detached=f.metrics.snapshot();detached.adapter.renderer='changed';
  assert.equal(f.metrics.snapshot().adapter.renderer,value);
  f.metrics.dispose();
});

test('unavailable renderer identity remains explicit without disabling elapsed timing',()=>{
  const f=fixture();f.frame();f.ready(16000000);f.frame();
  assert.deepEqual(f.metrics.snapshot().adapter,{status:'unavailable',renderer:null});
  assert.equal(f.metrics.snapshot().gpu.meanMs,16);
  assert.match(renderMetricsText(f.metrics),/GPU renderer unavailable$/);
  assert.equal(f.counts().debugExtensions,1);assert.equal(f.counts().adapterReads,0);
  f.metrics.dispose();
});

test('blocked renderer extension or parameter cannot disable independent elapsed timing',()=>{
  for(const blocked of [{debugThrows:true},{debugParameterThrows:true}]){
    const f=fixture({debugSupported:true,...blocked});f.frame();f.ready(17000000);f.frame();
    assert.deepEqual(f.metrics.snapshot().adapter,{status:'unavailable',renderer:null});
    assert.equal(f.metrics.snapshot().gpu.meanMs,17);
    assert.equal(f.counts().debugExtensions,1);
    assert.equal(f.counts().adapterReads,blocked.debugParameterThrows?1:0);
    f.metrics.dispose();
  }
});

test('renderer identity remains available when elapsed timing is absent or blocked',()=>{
  for(const timing of [{supported:false},{timerThrows:true}]){
    const f=fixture({debugSupported:true,...timing});f.frame();
    assert.deepEqual(f.metrics.snapshot().adapter,{status:'reported',renderer:'ANGLE (fixture renderer)'});
    assert.equal(f.metrics.snapshot().gpu.status,'unavailable');
    assert.equal(f.queries.size,0);f.metrics.dispose();
  }
});

test('renderer labels retain at most 128 printable characters and reject missing values',()=>{
  const value='\0\n\t  ANGLE (fixture)\x7f\u0080\u202e'+'x'.repeat(180);
  const f=fixture({debugSupported:true,debugValue:value});
  const label=f.metrics.snapshot().adapter.renderer;
  assert.equal(label.length,128);assert.match(label,/^[\x20-\x7e]+$/);
  assert.ok(label.startsWith('ANGLE (fixture)'));f.metrics.dispose();
  for(const invalid of [null,7,{},'\0\n\t\u0080','   ']){
    const missing=fixture({debugSupported:true,debugValue:invalid});
    assert.deepEqual(missing.metrics.snapshot().adapter,{status:'unavailable',renderer:null});
    missing.metrics.dispose();
  }
});

test('availability is polled asynchronously and nanoseconds are not truncated to 32 bits',()=>{
  const f=fixture();f.frame();f.frame();
  assert.deepEqual(f.results,[]);assert.equal(f.queries.size,1);
  f.ready();f.frame();
  assert.equal(f.results.length,1);
  assert.deepEqual(f.metrics.snapshot().gpu,{status:'measured',count:1,pending:0,
    meanMs:5000,p95Ms:5000,samplingEvery:6,scope:'presentation commands; excludes compositor and display'});
  f.metrics.dispose();
});

test('busy or absent GPU replies have bounded query ownership and expire',()=>{
  const f=fixture();
  for(let i=0;i<145;i++)f.frame();
  assert.ok(f.counts().maxPending<=2);assert.equal(f.results.length,0);
  assert.ok(f.deleted.length>=2);assert.equal(f.metrics.snapshot().gpu.count,0);
  f.metrics.dispose();assert.equal(f.queries.size,0);
});

test('a disjoint interval invalidates pending queries and earlier timing samples',()=>{
  const f=fixture();f.frame();f.ready(16000000);f.frame();
  assert.equal(f.metrics.snapshot().gpu.meanMs,16);
  for(let i=0;i<5;i++)f.frame();
  assert.ok(f.queries.size>0);
  f.disjoint(true);f.frame();
  assert.equal(f.queries.size,0);assert.equal(f.metrics.snapshot().gpu.count,0);
  assert.equal(f.metrics.snapshot().gpu.status,'disjoint');
  f.disjoint(false);f.metrics.dispose();
});

test('a newly ready but expired reply is discarded before reading its value',()=>{
  const f=fixture();for(let i=0;i<121;i++)f.frame();
  const first=[...f.queries][0];first.ready=true;
  f.frame();assert.ok(f.deleted.includes(first.id));assert.deepEqual(f.results,[]);
  assert.equal(f.metrics.snapshot().gpu.count,0);f.metrics.dispose();
});

test('a disjoint sample frame cannot open a replacement query',()=>{
  const f=fixture();f.disjoint(true);f.frame();
  assert.equal(f.queries.size,0);assert.equal(f.metrics.snapshot().gpu.status,'disjoint');
  f.metrics.dispose();
});

test('context loss drops queries and cannot retain a previously measured duration',()=>{
  const f=fixture();f.frame();f.ready();f.frame();f.lost(true);f.frame();
  assert.equal(f.metrics.snapshot().gpu.status,'context lost');
  assert.equal(f.metrics.snapshot().gpu.meanMs,null);assert.equal(f.queries.size,0);
  for(let i=0;i<12;i++)f.frame();assert.equal(f.queries.size,0);
});

test('an existing query owned by another observer is never ended or deleted',()=>{
  const f=fixture();const external={id:'external'};f.foreign(external);f.frame();
  assert.equal(f.counts().current,external);assert.equal(f.counts().ended,0);assert.equal(f.queries.size,0);
  f.metrics.dispose();assert.deepEqual(f.deleted,[]);
});

test('only successful presentation can publish counts or queue a timing sample',()=>{
  const f=fixture();f.frame();f.metrics.begin();f.pass(1,12);f.metrics.end(false);
  assert.equal(f.metrics.snapshot().presentation,null);assert.equal(f.renderer.info.autoReset,true);
  f.metrics.dispose();assert.equal(f.queries.size,0);
});

test('sample windows and detached snapshots cannot grow or change old receipts',()=>{
  const f=fixture();
  for(let i=0;i<450;i++){f.ready((i+1)*1000000);f.frame();}
  const snapshot=f.metrics.snapshot();assert.equal(snapshot.gpu.count,60);
  snapshot.presentation.calls=-1;snapshot.gpu.count=-1;
  assert.equal(f.metrics.snapshot().presentation.calls,165);assert.equal(f.metrics.snapshot().gpu.count,60);
  f.metrics.dispose();f.metrics.dispose();assert.equal(f.queries.size,0);
});

test('invalid timer values remain unmeasured',()=>{
  for(const ns of [NaN,Infinity,-1]){
    const f=fixture();f.frame();f.ready(ns);f.frame();
    assert.equal(f.metrics.snapshot().gpu.count,0);assert.equal(f.metrics.snapshot().gpu.meanMs,null);
    f.metrics.dispose();
  }
});

test('actual Arena render boundary stays timer-free when frame stats are off',()=>{
  let renders=0;
  const arena=Object.assign(Object.create(Arena.prototype),{actors:[],scene:{},camera:{},cinemaEvidence:createCinemaEvidence(),
    renderer:{info:{render:{frame:0}},getContext(){assert.fail('Disabled stats must not query WebGL');},render(){renders++;this.info.render.frame++;}}});
  arena.renderPresentation(null,null);assert.equal(renders,1);assert.equal(arena.frameMetrics,null);
});

test('actual Arena restores accounting and preserves the original draw exception',()=>{
  const f=fixture(),failure=new Error('composite failed');
  const arena=Object.assign(Object.create(Arena.prototype),{actors:[],scene:{},camera:{},cinemaEvidence:createCinemaEvidence(),
    renderer:f.renderer,frameMetricsEnabled:true,frameMetrics:f.metrics,
    expose(){f.pass(9,999);throw failure;}});
  assert.throws(()=>arena.renderPresentation(null,null),error=>error===failure);
  assert.equal(f.renderer.info.autoReset,true);assert.equal(f.metrics.snapshot().presentation,null);
  assert.equal(arena.cinemaEvidence.presented,false);
  arena.resetFrameMetrics();assert.equal(f.queries.size,0);
});
