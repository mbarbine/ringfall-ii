import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {frameTick,compareIntervals,watchRoomClient} from '../tools/renaissance/room-client-clock.mjs';

const series=(start,durations)=>durations.map(([tick,dt])=>({tick,at:start+dt}));
const samples=rows=>({count:100,rows,omitted:0});

test('client timing separates Chromium delivery from observer and animation intervals',()=>{
  const browser=series(10,[[0,0],[4,66],[8,320],[8,370],[12,621]]);
  const driver=series(9000,[[0,0],[4,300],[8,321],[8,370],[12,621],[16,680]]);
  const r=compareIntervals(browser,driver,samples([{at:9614,duration:183}]),samples([{at:9284,duration:244}]));
  assert.equal(r.count,5);
  assert.equal(r.browserTail,0);assert.equal(r.callbackTail,1);
  assert.deepEqual(r.gaps.map(g=>[g.browserLate,g.callbackLate,g.animationMs,g.observerMs]),
    [[false,true,0,244],[true,false,0,0],[true,true,183,0]]);
  assert.equal(r.gaps.at(-1).to,12);
});

test('a dropped observation, changed order or reversed clock cannot look like an undelayed client',()=>{
  const a=series(0,[[2,0],[4,150],[6,260],[8,340]]),s=samples([]);
  for(const b of [a.slice(2),[a[0],a[2],a[3]],a.toReversed(),a.with(1,{at:10,tick:3}),
    a.with(1,{at:NaN,tick:4})])assert.throws(()=>compareIntervals(a,b,s,s));
  assert.throws(()=>compareIntervals(a,a,s,{...s,omitted:1}));
  assert.throws(()=>compareIntervals(a,a,{...s,count:0},s));
  assert.equal(compareIntervals(a,a,s,s).gaps.length,0);
});

test('only authority samples provide a frame tick',()=>{
  assert.equal(frameTick({type:'start',match:{tick:0}}),0);
  assert.equal(frameTick({type:'frame',match:{tick:18}}),18);
  assert.equal(frameTick({type:'sample',frame:{t:19}}),19);
  for(const packet of [{type:'seat',match:{tick:4}},{type:'sample',frame:{t:-1}},
    {type:'error',match:{tick:1}},{type:'frame',match:{tick:'1'}},false,null])
    assert.equal(frameTick(packet),null);
});

test('local browser timing discards private fields and detaches on success or failure',async()=>{
  for(const failed of [false,true]){
    const session=new EventEmitter(),room={};
    let detached=0;
    session.send=async name=>assert.equal(name,'Network.enable');
    session.detach=async()=>detached++;
    const page={context:()=>({newCDPSession:async()=>session}),addInitScript:async()=>{},evaluate:async()=>samples([])};
    const clock=await watchRoomClient(page,room);
    session.emit('Network.webSocketCreated',{url:'ws://127.0.0.1:4197/api/rooms/private?token=unrecorded',requestId:'secret'});
    const emit=(tick,timestamp)=>session.emit('Network.webSocketFrameReceived',{requestId:'secret',timestamp,
      response:{opcode:1,payloadData:JSON.stringify({type:'sample',frame:{t:tick},secret:'unrecorded'})}});
    try{
      emit(2,0);room.localClock(2,1);
      emit(6,1);room.localClock(failed?3:6,400);
      await new Promise(resolve=>setTimeout(resolve,40));
      if(failed)await assert.rejects(clock.finish(),/order/);
      else{
        const report=await clock.finish();
        assert.equal(report.gaps[0].browserMs,1000);
        assert.doesNotMatch(JSON.stringify(report),/private|secret|unrecorded|127\.0\.0\.1/);
      }
    }finally{await clock.stop();}
    assert.equal(detached,1);
    assert.equal(session.listenerCount('Network.webSocketFrameReceived'),0);
    assert.equal(room.localClock,undefined);
  }
});
