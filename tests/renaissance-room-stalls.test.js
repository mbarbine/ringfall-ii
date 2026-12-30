import test from 'node:test';
import assert from 'node:assert/strict';
import {correlate} from '../tools/renaissance/room-stalls.mjs';

function example(){
  const run={kind:'renaissance-brawl',schema:1,revision:'a'.repeat(40),authorityHz:60,passed:true,
    clients:[0,1].map(seat=>({
      samples:[0,1,2,3,4,5,6].map(i=>({
        seat,tick:i>4?12:8,wall:20000+800*i+(i>4?30:0),frames:40*i,advances:i>4?6:4,
        wireTick:i>4?12:8,service:{},maxGapMs:3000})),
      transport:{total:100,reversals:0,omitted:0,delayed:1,maximum:3000,
        gaps:[{from:8,to:12,at:24000+seat*10,ms:3000}]}
    }))};
  const trace=[{kind:'host',at:20000,dt:100},
    {kind:'worker',sequence:1,at:20000,wall:20000,dt:0,micros:0,tick:0,absent:0,clockBack:0},
    {kind:'worker',sequence:2,at:24000,wall:23998,dt:2950,micros:2950000,tick:11,absent:0,clockBack:0},
    {kind:'host',at:24900,dt:100}];
  return {run,trace};
}
test('a callback late on both clocks can align with two frozen deliveries and ongoing submissions',()=>{
  const {run,trace}=example(),result=correlate(run,trace);
  assert.equal(result.passedOriginalTest,true);
  assert.equal(result.bothSeats,1);
  assert.deepEqual(result.clients.map(c=>c.unmatched),[[],[]]);
  const t=result.timers[0];
  assert.equal(t.workerMs,2950);assert.equal(t.hostDelayed,false);
  assert.equal(t.delivery[1].callbackToReceiptMs,12);
  assert.deepEqual(t.delivery[1].observed,{spanMs:1600,frames:80,poseTicks:0,wireTicks:0,displayedTicks:0});
});
test('an unrelated pause cannot explain an observed packet gap',()=>{
  for(const change of [{to:11},{from:7},{at:23500},{ms:300}]){
    const {run,trace}=example();
    Object.assign(run.clients[1].transport.gaps[0],change);
    const result=correlate(run,trace);
    assert.equal(result.bothSeats,0);
    assert.equal(result.clients[1].unmatched.length,1);
    assert.equal(result.timers[0].delivery[1],null);
  }
});
test('host and Worker timing are independent and short observations do not estimate frame counts',()=>{
  const {run,trace}=example();
  trace.push({kind:'host',dt:510,at:23500});
  run.clients[1].samples=run.clients[1].samples.slice(5);
  const {timers}=correlate(run,trace);
  assert.equal(timers[0].hostDelayed,true);
  assert.equal(timers[0].delivery[1].observed,null);
});
test('malformed or mismatched timer, seat and window traces remain unusable',()=>{
  for(const change of [
    ({trace})=>trace[2].sequence=3,({trace})=>trace[1].clockBack=1,
    ({trace})=>trace[1].wall=33000,({trace})=>trace[1].tick=501,
    ({run})=>run.clients[0].transport.omitted=1,
    ({run})=>run.clients[1].samples[1].seat=0,
    ({run})=>run.clients[1].samples[1].tick=300,
    ({run})=>run.clients[1].samples[4].frames=-1,
    ({run})=>run.clients.pop(),
    ({run})=>run.revision='local',
  ]){
    const job=example();change(job);
    assert.throws(()=>correlate(job.run,job.trace));
  }
});

function rotations(){
  return [
    {at:19001,start:17000,end:19000,sequence:2,current:20500,next:27500,failures:0},
    {at:24491,start:20500,end:24490,sequence:3,current:27500,next:30500,failures:0}
  ];
}
test('count only completed rotations and samples strictly inside both seats’ common time',()=>{
  const {run,trace}=example(),shows=rotations();
  assert.equal(correlate(run,trace).broadcast,undefined);
  const b=correlate(run,trace,shows).broadcast;
  assert.deepEqual([b.alarms,b.contained,b.confirmed,b.progressOnBoth],[2,1,1,1]);
  assert.equal(b.inside[0].lateCallbacks,1);
  for(const c of b.inside[0].clients){
    assert.equal(c.samples,5);assert.equal(c.delayedPackets,1);
    assert.deepEqual(c.progress,{spanMs:3230,frames:160,poseSteps:2,wireTicks:4,displayedTicks:4});
  }
  shows[1].end=24030;
  const frozen=correlate(run,trace,shows).broadcast;
  assert.equal(frozen.progressOnBoth,0);
  assert.equal(frozen.inside[0].clients[1].progress.wireTicks,0);
  shows[1].end=21100;
  assert.equal(correlate(run,trace,shows).broadcast.inside[0].clients[0].progress,null);
  run.clients[1].samples.shift();
  assert.equal(correlate(run,trace,shows).broadcast.contained,0);
});
test('a retry, skipped successor or first observed alarm cannot certify a hand-off',()=>{
  const {run,trace}=example();
  for(const change of [{sequence:2},{sequence:4},{failures:1},{current:28000}]){
    const shows=rotations();Object.assign(shows[1],change);
    const b=correlate(run,trace,shows).broadcast;
    assert.equal(b.contained,1);assert.equal(b.confirmed,0);assert.equal(b.progressOnBoth,0);
  }
  assert.equal(correlate(run,trace,rotations().slice(1)).broadcast.confirmed,0);
});
test('reject reordered, incomplete and unbounded alarm observations',()=>{
  const {run,trace}=example();
  for(const change of [{sequence:1},{start:18800},{end:24900},{at:null},
    {failures:7},{current:30500},{next:0},{unknown:1}]){
    const shows=rotations();Object.assign(shows[1],change);
    assert.throws(()=>correlate(run,trace,shows));
  }
  for(const rows of [[],Array(129).fill({}),[null]])assert.throws(()=>correlate(run,trace,rows));
});

test('report loading, overlapping and contained delays without extrapolating the whole match',()=>{
 const {run,trace}=example();
 run.clients[1].samples=run.clients[1].samples.slice(1,-1);
 const a=run.clients[0].transport,b=run.clients[1].transport;
 a.delayed+=2;a.gaps.unshift({ms:1400,at:20000,from:0,to:4},{ms:880,at:21200,from:4,to:8});
 b.gaps[0].at=24100;
 const {sharedWindow:w}=correlate(run,trace);
 assert.equal(w.spanMs,3230);
 const [p,q]=w.clients;
 assert.deepEqual([p.outside,p.straddling,p.contained,p.maxContainedDelayMs],[1,1,1,3000]);
 assert.deepEqual([q.outside,q.straddling,q.contained,q.maxContainedDelayMs],[0,1,0,null]);
 assert.deepEqual(p.sampled,{spanMs:3230,frames:160,wireTicks:4,displayedTicks:4});
 run.clients[0].samples=run.clients[0].samples.slice(0,2);
 assert.throws(()=>correlate(run,trace),/no shared/);
});
