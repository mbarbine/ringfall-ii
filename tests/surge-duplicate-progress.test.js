// tests/surge-duplicate-progress.test.js
// Exercise the real Surge scheduler and running route selector at staged legal gates.
import test from 'node:test';
import assert from 'node:assert/strict';
import {commandFor,inputReceipt} from '../src/command-queue.js';
import {surgeCommand} from '../src/surge.js';
import {rushRoute} from '../src/breakneck.js';
import {cleanInput} from '../src/simulation.js';

function fixture(seat,axis,sign){
  const f={slot:seat,rules:39,mode:'ready',x:0,z:0,outside:false,stamina:100,hype:0,runTicks:0,age:0,duration:0};
  const p={slot:1-seat,mode:'ready',x:0,z:0,outside:false};
  p[axis]=3*sign;
  const m={tick:0,version:39,phase:'live',options:{mode:'singles',seed:424},players:seat?[p,f]:[f,p]};
  const send=(tick,raw={})=>{
    m.tick=tick;
    return commandFor(f,cleanInput({surge:true,...raw}),tick,39,p,false,cmd=>surgeCommand(m,f,p,cmd));
  };
  const origin={act:'action',pressId:1,run:true};
  const start=()=>send(1,origin);
  const close=(tick,cmd)=>inputReceipt(f,tick,cmd,'started');
  const rows=id=>(f.inputReceipts??[]).filter(r=>r.pressId===id);
  const near=(gap,ticks)=>{p[axis]=gap*sign;f.runTicks=ticks;};
  return {m,f,p,send,start,origin,close,rows,near};
}
const continuous=cmd=>[cmd.x,cmd.z,cmd.run,cmd.guard,cmd.act];
const quiet=raw=>({...raw,act:null});
for(const seat of [0,1])for(const axis of ['x','z'])for(const sign of [-1,1]){
  const label=`seat ${seat} ${axis}/${sign}`;
  const pair=()=>[fixture(seat,axis,sign),fixture(seat,axis,sign)];
  test(`${label}: retransmitted Run+Action preserves automatic approach and origin release`,()=>{
    const [a,b]=pair();
    for(const q of [a,b]){
      assert.equal(q.start()[axis],sign);
      assert.equal(q.f.surge.origin.pressId,1);
      assert.equal(q.f.pendingPresses.length,0);
    }
    assert.deepEqual(continuous(a.send(2,a.origin)),continuous(b.send(2,quiet(b.origin))));
    assert.equal(a.rows(1).length,1);
    for(const q of [a,b])q.near(1.7,19);
    const x=a.send(18,a.origin),y=b.send(18,quiet(b.origin));
    assert.deepEqual(x,y);assert.equal(x.pressId,1);assert.equal(x.pressedAt,1);assert.equal(x.requestedAct,'action');
    assert.ok(rushRoute(a.m,a.f,a.p,x));
    assert.equal(a.f.surge.phase,'follow');assert.equal(a.f.surge.origin,undefined);
    for(const [q,c] of [[a,x],[b,y]]){q.close(18,c);assert.deepEqual(q.rows(1).map(r=>r.status),['queued','started']);}
  });
  for(const act of ['punch','kick','headbutt','fly'])test(`${label}: duplicate ${act} cannot delay booked running branch`,()=>{
    const [a,b]=pair(),press={act,pressId:2,run:true};
    for(const q of [a,b]){
      q.start();assert.equal(q.send(2,press)[axis],sign);
      assert.equal(q.f.pendingPresses[0].command.pressId,2);
      assert.deepEqual(q.rows(1).map(r=>r.status),['queued','started']);
    }
    assert.deepEqual(continuous(a.send(3,press)),continuous(b.send(3,quiet(press))));
    assert.equal(a.f.pendingPresses.length,1);assert.equal(a.rows(2).length,1);
    for(const q of [a,b])q.near(1.7,9);
    const x=a.send(10,press),y=b.send(10,quiet(press));
    assert.deepEqual(x,y);assert.equal(x.pressId,2);assert.equal(x.pressedAt,2);assert.equal(x.requestedAct,act);
    assert.equal(a.f.surge.phase,'follow');assert.equal(a.f.pendingPresses.length,0);
    assert.equal(rushRoute(a.m,a.f,a.p,x),{punch:'ridge_high_punch',kick:'stampede_kick',headbutt:'rail_crossbody',fly:'overpass_high_kick'}[act]);
    a.close(10,x);assert.deepEqual(a.rows(2).map(r=>r.status),['queued','started']);
  });
  test(`${label}: duplicate Jump releases the original leap at the same legal tick`,()=>{
    const [a,b]=pair(),press={act:'jump',pressId:2};
    for(const q of [a,b]){
      q.start();q.send(2,press);assert.equal(q.f.surge.leap.pressId,2);
      assert.equal(q.f.pendingPresses.length,0);q.near(2.2,19);
    }
    const x=a.send(3,press),y=b.send(3,quiet(press));
    assert.deepEqual(x,y);assert.equal(x.act,'jump');assert.equal(x.pressId,2);assert.equal(x.pressedAt,2);
    assert.equal(a.f.surge.leap,undefined);assert.equal(a.f.surge.jumpPressId,2);
    a.close(3,x);assert.deepEqual(a.rows(2).map(r=>r.status),['queued','started']);
  });
  for(const [name,mutate,raw,reason] of [
    ['expiry',()=>{}, {},'interrupted'],
    ['invalid target',q=>{q.p.eliminated=true;},{},'ownership'],
    ['disabled assist',()=>{},{surge:false},'ownership'],
    ['guard',()=>{},{guard:true},'defense'],
    ['neutral',()=>{},{neutral:true},'ownership']
  ])test(`${label}: ${name} closes reservation during repeated delivery`,()=>{
    const q=fixture(seat,axis,sign);q.start();mutate(q);
    const tick=name==='expiry'?68:2;
    const c=q.send(tick,{...q.origin,...raw});
    assert.equal(c.act,null);assert.equal(q.f.surge,undefined);
    assert.deepEqual(q.rows(1).map(r=>[r.status,r.reason]),[['queued','surge-approach'],['canceled',reason]]);
    assert.equal(q.send(tick+1,{surge:false}).act,null);
    assert.equal(q.rows(1).length,2);
  });
}
