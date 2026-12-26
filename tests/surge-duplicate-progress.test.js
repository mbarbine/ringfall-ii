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

// All existing rush-route IDs, both seats, four approach directions, and
// ground/air, straight/cross gates. A duplicate edge must match the same
// continuous-control tick with its action removed; neither is a new booking.
const routeTable={
  punch:['ridge_high_punch','canyon_hook','thunder_high_punch','hawk_hook'],
  kick:['stampede_kick','scythe_sweep','switchback_kick','skyline_high_kick'],
  headbutt:['rail_crossbody','switch_uppercut','falling_cross','sunset_high_punch'],
  fly:['overpass_high_kick','blue_ridge_kick','cascade_kick','comet_crescent'],
  special:['faultline_kick','rockslide_cross','summit_high_kick','eclipse_hook'],
};
for(const seat of [0,1])for(const axis of ['x','z'])for(const sign of [-1,1])
for(const air of [false,true])for(const cross of [false,true])for(const [branch,ids] of Object.entries(routeTable)){
  const id=ids[(air?2:0)+(cross?1:0)];
  test(`route ${id}, seat ${seat}, ${axis}/${sign}: retransmit retains legal release and original physical edge`,()=>{
    const a=fixture(seat,axis,sign),b=fixture(seat,axis,sign);
    const act=branch==='special'?'fly':branch,pressId=air?3:2,bookAt=air?4:2;
    const press={act,pressId,run:true,...(cross?{[axis==='x'?'z':'x']:1}:{})};
    for(const q of [a,b]){
      q.f.hype=branch==='special'?75:0;
      q.start();
      if(air){
        q.send(2,{act:'jump',pressId:2});q.near(2.2,19);
        const leap=q.send(3,{});assert.equal(leap.act,'jump');assert.equal(leap.pressId,2);q.close(3,leap);
        // The component fixture stages the actual airborne gate; no jump
        // physics, contact, damage or rendered movement is being asserted.
        Object.assign(q.f,{mode:'jump',jumpRun:true,age:5});
      }
      assert.equal(q.send(bookAt,press).act,null);
      assert.equal(q.f.pendingPresses[0].command.pressId,pressId);
    }
    const early=bookAt+1;
    assert.deepEqual(continuous(a.send(early,press)),continuous(b.send(early,quiet(press))));
    for(const q of [a,b])q.near(1.7,19);
    const at=10,x=a.send(at,press),y=b.send(at,quiet(press));
    assert.deepEqual(x,y);assert.equal(x.pressId,pressId);assert.equal(x.pressedAt,bookAt);assert.equal(x.requestedAct,act);
    assert.equal(rushRoute(a.m,a.f,a.p,x),id);
    for(const [q,c] of [[a,x],[b,y]]){
      q.close(at,c);assert.equal(q.f.surge.id,id);assert.equal(q.f.surge.phase,'follow');assert.equal(q.f.pendingPresses.length,0);
      assert.deepEqual(q.rows(pressId).map(r=>r.status),['queued','started']);
      // End the staged launch without booking another; a repeated edge may
      // not spend a second route, even if the current route memory is retained.
      Object.assign(q.f,{mode:'attack',action:id,flight:{finish:true},age:0,strikeKey:'P',duration:40});
    }
    assert.equal(a.send(at+1,press).act,null);assert.equal(b.send(at+1,quiet(press)).act,null);
    assert.deepEqual(a.f,b.f);
  });
}

// This fixture drives the ordinary Surge route, then stages its confirmed
// fall. Production matChoice, not a synthetic yes/no flag, decides release.
import {matChoice,matTargets} from '../src/mat-exchange.js';
function landingFixture(seat,sign){
  const q=fixture(seat,'x',sign),{m,f,p}=q;
  m.options.venue='dome';m.table={broken:true};
  q.start();q.send(2,{act:'fly',pressId:2});q.near(1.7,19);
  const launch=q.send(10,{});assert.equal(launch.pressId,2);q.close(10,launch);
  // A fall is deliberately staged, not credited as a real authority hit.
  Object.assign(f,{mode:'attack',action:f.surge.id,confirmed:true,age:22,duration:40});
  Object.assign(p,{mode:'down',age:30,duration:120,id:'fixture',angle:0,x:2.4*sign,z:.824*1.93});
  const drag={act:'grapple',pressId:3};
  assert.equal(matChoice(m,{...f,mode:'ready'},p,drag),undefined);
  q.send(30,drag);assert.equal(f.surge.phase,'landing');assert.equal(f.pendingPresses[0].command.pressId,3);
  return {...q,drag,head:matTargets(p).head};
}
for(const seat of [0,1])for(const sign of [-1,1]){
  test(`seat ${seat} ${sign}: a retransmitted landing call retains the recovery, step and release`,()=>{
    const a=landingFixture(seat,sign),b=landingFixture(seat,sign);
    assert.deepEqual(continuous(a.send(31,a.drag)),continuous(b.send(31,quiet(b.drag))));
    for(const q of [a,b])q.f.mode='ready';
    const x=a.send(32,a.drag),y=b.send(32,quiet(b.drag));
    assert.deepEqual(x,y);assert.equal(x.x,sign);assert.equal(x.run,true);assert.equal(x.act,null);
    for(const q of [a,b]){
      q.f.x=.45*sign;
      assert.equal(matChoice(q.m,q.f,q.p,q.drag),'hair_drag');
    }
    const first=a.send(33,a.drag),other=b.send(33,quiet(b.drag));
    assert.deepEqual(first,other);assert.equal(first.act,'grapple');assert.equal(first.pressId,3);assert.equal(first.pressedAt,30);
    for(const [q,c] of [[a,first],[b,other]]){
      q.close(33,c);assert.equal(q.f.pendingPresses.length,0);assert.equal(q.f.surge.phase,'follow');assert.deepEqual(q.rows(3).map(r=>r.status),['queued','started']);
    }
  });
  for(const [label,mutate,raw,tick,reason] of [
    ['wake',q=>{q.p.wake=true;},{},31,'landing-unavailable'],
    ['expiry',()=>{}, {},71,'landing-unavailable'],
    ['step-limit',q=>{q.f.mode='ready';q.f.x=-.9*sign;},{},31,'landing-unavailable'],
    ['disable',()=>{},{surge:false},31,'ownership'],
    ['steer',()=>{},{z:1},31,'steering'],
    ['neutral',()=>{},{neutral:true},31,'ownership'],
  ])test(`seat ${seat} ${sign}: retransmitted landing closes once on ${label}`,()=>{
    const q=landingFixture(seat,sign);mutate(q);
    const c=q.send(tick,{...q.drag,...raw});assert.equal(c.act,null);assert.equal(q.f.surge,undefined);assert.equal(q.f.pendingPresses.length,0);
    assert.deepEqual(q.rows(3).map(r=>[r.status,r.reason]),[['queued','landing-approach'],['canceled',reason]]);
    q.send(tick+1,{surge:false});assert.equal(q.rows(3).length,2);
  });
}
