import test from 'node:test';
import assert from 'node:assert/strict';
import {dispatchTag,observeDispatch,readDispatch,compareDispatch} from '../tools/renaissance/room-dispatch.mjs';
import {RingRoom as Original} from '../edge/worker.js';
import {RingRoom as Local} from '../tools/renaissance/room-clock-worker.mjs';

test('only the private timing Worker wraps dispatch when explicitly enabled',()=>{
  const unobserved=new Local({},{}),local=new Local({},{FRWF_LOCAL_DISPATCH:'1'});
  assert.equal(unobserved.sendFrame,Original.prototype.sendFrame);
  assert.notEqual(local.sendFrame,Original.prototype.sendFrame);
  assert.equal(local.broadcast,Original.prototype.broadcast);
  assert.equal(local.fetch,Original.prototype.fetch);
});

test('dispatch forwards each argument once and only timestamps completed send attempts',()=>{
  const normal=[],rows=[];
  let now=1000;
  const room={sentTick:0,sendFrame(slot){
    if(slot===-1)throw Error('send failed');
    now+=10;
    normal.push(slot);this.sentTick+=4;return this.sentTick;
  }};
  observeDispatch(room,r=>rows.push(r),()=>now);
  for(let i=1;i<=12;i++)assert.equal(room.sendFrame(i),4*i);
  assert.deepEqual(normal,Array.from({length:12},(_,i)=>i+1));
  assert.deepEqual(rows,[ [1,...normal.flatMap(i=>[4*i,1000+i*10])] ]);
  assert.throws(()=>room.sendFrame(-1),/send failed/);
  now+=240;
  assert.equal(room.sendFrame(),52);
  assert.deepEqual(rows.at(-1),[2,52,1370]);
  const faulty={sentTick:0,sendFrame(){return ++this.sentTick;}};
  observeDispatch(faulty,()=>{throw Error('broken log');},()=>now+=350);
  assert.equal(faulty.sendFrame(),1);assert.equal(faulty.sendFrame(),2);
});

test('bounded dispatch parser ignores extraneous and nonnumeric material',()=>{
  assert.deepEqual(readDispatch('worker '+dispatchTag+'[1,4,2000,8,2071]'),[1,4,2000,8,2071]);
  for(const text of ['[]','[0,4,1]','[1,4]','[1,4,0]','[1,4,001]','[1,4,1] private',
    '[1,"4",5]','[1,1,9007199254740992]','[2049,4,1]','[1,10000001,20]',
    JSON.stringify([1,...Array(26).fill(1)]),' '.repeat(512)+'[1,4,1]'])
    assert.equal(readDispatch(dispatchTag+text),null);
  assert.equal(readDispatch('ordinary [1,4,1]'),null);
});

const batches=[[1,4,1000,8,1070],[2,12,1370],[3,16,1440,20,1500]];
const gap=(from,wall,ms)=>({from,to:from+4,wall,browserMs:ms,callbackMs:ms+1,animationMs:0,observerMs:0});
const fixture=()=>({clients:[0,1].map(()=>({
  samples:[{wall:1010,wireTick:4},{wall:1380,wireTick:12},{wall:2010,wireTick:24}],
  transport:{total:7,lastTick:24,reversals:0,omitted:0},
  browserCadence:{kind:'local-browser-cadence',schema:1,count:7,thresholdMs:250,callbackTail:0,browserTail:0,
    gaps:[gap(0,960,460),gap(8,1375,304),gap(16,1720,265),gap(20,2000,280)]}
}))});

test('two seats retain late sends, downstream intervals, startup and unmatched tail separately',()=>{
  const result=compareDispatch(fixture(),batches);
  assert.equal(result.frames,5);assert.equal(result.peakMs,300);
  assert.deepEqual(result.late,[{from:8,to:12,workerMs:300}]);
  for(const s of result.clients){
    assert.deepEqual(s.gaps.map(g=>[g.active,g.workerMs,g.browserMinusWorkerMs]),
      [[false,null,null],[true,300,4],[true,60,205],[true,null,null]]);
    assert.equal(s.tailTicks,4);
  }
});

test('incomplete middle captures, ticks, clock, client order and epoch cannot pass',()=>{
  for(const bad of [[],batches.slice(1),[batches[0],batches[2]],[[1,4,1000,4,1100]],
    [[1,4,1000,8,999]],[[1,4,1000,8,1050,12]],[[1,4,1e8,8,1e8,12,1e8]]])
    assert.throws(()=>compareDispatch(fixture(),bad));
  for(const change of [c=>c.transport.omitted++,c=>c.transport.lastTick+=4,c=>c.browserCadence.count--,
    c=>c.browserCadence.gaps.reverse(),c=>c.browserCadence.gaps[1].from++,
    c=>c.samples[1].wall+=5001,c=>c.browserCadence.gaps[1].to=24]){
    const run=fixture();change(run.clients[1]);
    assert.throws(()=>compareDispatch(run,batches));
  }
});
