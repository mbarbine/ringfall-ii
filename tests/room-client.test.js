// tests/room-client.test.js
// Keep transport ordering independent of lobby, match and presentation callbacks.
import test from 'node:test';
import assert from 'node:assert/strict';
import {sparseRoomRows} from '../src/room-rows.js';
import {joinRoom} from '../src/rooms.js';
import {createMatch,step,currentRules} from '../src/simulation.js';
import {publicFrame,packFrame,readFrame} from '../src/broadcast.js';
import {createRoomPresentation} from '../src/room-presentation.js';
import {roomMotionView} from '../src/room-input-readout.js';
import {createCombatTrace} from '../src/combat-trace.js';

function transportFixture(t) {
  const originals={WebSocket:globalThis.WebSocket,location:globalThis.location,
    setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout};
  const sockets=[],timers=new Map();
  let timerId=0;
  class Socket {
    readyState=0;sent=[];
    constructor(url){this.url=new URL(url);sockets.push(this);}
    send(data){assert.equal(this.readyState,1);this.sent.push(JSON.parse(data));}
    open(){this.readyState=1;}
    receive(message){this.onmessage?.({data:JSON.stringify(message)});}
    close(code=1000){this.readyState=3;this.onclose?.({code});}
  }
  globalThis.WebSocket=Socket;
  globalThis.location=new URL('https://room-fixture.invalid/');
  globalThis.setTimeout=(callback,delay)=>{timers.set(++timerId,{callback,delay});return timerId;};
  globalThis.clearTimeout=id=>timers.delete(id);
  t.after(()=>{
    for(const [key,value] of Object.entries(originals)) {
      if(value===undefined)delete globalThis[key];else globalThis[key]=value;
    }
  });
  return {sockets,timers};
}

function liveStream(t,slot,count=2){
  const {sockets,timers}=transportFixture(t);
  const ids=['holly_claw','dale','atlas','nova','steve','sonny'].slice(0,count);
  const card={rules:currentRules,mode:count===2?'online':count%2?'royale':'tag',ids,seed:17};
  const match=createMatch(card),messages=[],lost=[];
  let latest;
  const room=joinRoom({code:'fixture',onLost:retrying=>lost.push(retrying),onMessage:m=>{
    messages.push(m.type);
    if(m.type==='start'||m.type==='frame')latest=m.match;
    else if(m.type==='sample')latest=readFrame(latest,m.frame);
  }});
  t.after(()=>room.close());
  const original=sockets[0];
  const admit=(socket,seat=slot)=>socket.receive({type:'seat',slot:seat,ticket:'private-'+seat,capacity:count});
  const snapshot=(value=match,viewer=slot)=>publicFrame(value,viewer);
  const advance=(n=4)=>{
    const serial=match.serial,from=match.tick;
    for(let i=0;i<n;i++){
      const commands=ids.map((_,seat)=>i===0 && from===0 ?
        {act:seat===slot?'punch':'kick',pressId:1}:{});
      step(match,commands);
    }
    return {type:'sample',frame:packFrame(match,serial,null,null,from,slot)};
  };
  original.open();admit(original);original.receive({type:'start',match:snapshot()});
  return {room,original,sockets,timers,admit,snapshot,advance,match,messages,lost,latest:()=>latest};
}
for(const count of [2,3,4,5,6])for(let slot=0;slot<count;slot++) {
  test(`${count} seats/${slot}: late, duplicate and foreign samples cannot roll back a live bout`,t=>{
    const f=liveStream(t,slot,count),wire=f.original,opening=f.snapshot();
    const first=f.advance(),second=f.advance();
    wire.receive(first);wire.receive(second);
    assert.equal(f.latest().tick,8);
    assert.equal(f.latest().players[slot].inputReceipts.find(row=>row.pressId===1).act,'punch');
    const accepted=f.latest(),countBefore=f.messages.length;
    const foreign=(slot+1)%count;
    for(const message of [
      first,second,{type:'start',match:opening},{type:'frame',match:opening},
      {type:'frame',match:f.snapshot(f.match,foreign)},
      {type:'frame',match:{...f.snapshot(),tick:9,options:{seed:180}}},
      {type:'frame',match:{...f.snapshot(),version:currentRules-1,tick:14}},
      {type:'sample',frame:{...second.frame,t:12,viewer:foreign,result:{method:'Forfeit'}}},
      {type:'sample',frame:{...second.frame,t:12,p:[]}},
      {type:'sample',frame:{...second.frame,t:12,p:second.frame.p.map(()=>[])}},
      {type:'sample',frame:{...second.frame,t:12,p:second.frame.p.map(row=>[null,...row.slice(1)])}},
      {type:'sample',frame:{...second.frame,t:12,e:null}},
      {type:'sample',frame:{...second.frame,t:12,e:[{n:9,t:13,type:'punch'}]}},
      {type:'sample',frame:{...second.frame,t:12,e:[{n:9,t:10,type:'punch'},{n:9,t:10,type:'punch'}]}},
      {type:'sample',frame:{...second.frame,t:12,result:{winner:slot,tick:13,method:'Forfeit'}}},
      {type:'sample',frame:{...second.frame,t:12,result:{winner:count,tick:12,method:'Forfeit'}}},
      {type:'frame',match:{...f.snapshot(),tick:12,phase:'result'}},
      {type:'sample',frame:{...second.frame,t:12.5}},
      {type:'lobby',count:1,total:count},{type:'connection',waiting:-1},
      {type:'seat',slot:foreign,ticket:'other',capacity:count},null,
    ])wire.receive(message);
    wire.onmessage({data:'{'});
    assert.equal(f.messages.length,countBefore);assert.equal(f.latest(),accepted);
    wire.receive(f.advance());assert.equal(f.latest().tick,12);
    wire.close(4001);assert.deepEqual(f.lost,[true],'a foreign result cannot end automatic resume');
  });
  test(`${count} seats/${slot}: full ownership refresh and same-tick forfeit remain visible, rematch restarts exactly once`,t=>{
    const f=liveStream(t,slot,count),wire=f.original,delta=f.advance();
    wire.receive(delta);
    wire.receive({type:'frame',match:f.snapshot()});
    assert.equal(f.messages.at(-1),'frame');
    const result={method:'Forfeit',winner:(slot+1)%count,tick:4};
    const terminal={type:'sample',frame:{...delta.frame,e:[],result}};
    wire.receive(terminal);wire.receive(terminal);wire.receive(f.advance());
    assert.deepEqual(f.latest().result,result);assert.equal(f.latest().tick,4);
    assert.deepEqual(f.messages,['seat','start','sample','frame','sample']);
    const next=createMatch({...f.match.options,seed:90});
    const rematch={type:'start',match:f.snapshot(next)};
    wire.receive(rematch);wire.receive(rematch);
    assert.equal(f.latest().tick,0);assert.equal(f.latest().options.seed,90);
    assert.equal(f.messages.filter(name=>name==='start').length,2);
  });
  test(`${count} seats/${slot}: delayed closed-socket callbacks cannot steal a reconnect or dispatch into an unadmitted replacement`,t=>{
    const f=liveStream(t,slot,count),wire=f.original;
    const stale=f.snapshot();
    wire.receive(f.advance());wire.close(4001);
    wire.receive({type:'start',match:stale});wire.close(1000);
    assert.deepEqual(f.lost,[true]);assert.equal(f.timers.size,1);
    const [id,retry]=f.timers.entries().next().value;f.timers.delete(id);retry.callback();
    const fresh=f.sockets[1];fresh.open();
    f.admit(fresh,(slot+1)%count);
    fresh.receive({type:'start',match:f.snapshot(),resumed:true});
    assert.equal(f.room.sendInput({act:'kick',pressId:2}),false);
    f.admit(fresh);
    fresh.receive({type:'start',match:stale,resumed:true});
    fresh.receive({type:'start',match:f.snapshot()});
    f.room.send(JSON.stringify({type:'rematch'}));
    assert.equal(f.room.sendInput({act:'kick',pressId:2}),false);assert.deepEqual(fresh.sent,[]);
    fresh.receive({type:'start',match:f.snapshot(),resumed:true});
    assert.equal(f.room.sendInput({act:'kick',pressId:2}),true);
    assert.deepEqual(fresh.sent,[{act:'kick',pressId:2,seq:1}]);
    assert.deepEqual(f.messages,['seat','start','sample','seat','start']);
    assert.equal(f.timers.size,0);assert.equal(f.latest().viewer,slot);
  });
}

// Model callback delivery after a 250–550 ms one-way delay. The browser
// normally preserves WebSocket order. Dropped callbacks and reordering here
// exercise the client boundary, not the networking stack or a WAN device.
for(const slot of [0,1])for(const loseFirst of [false,true])
test('seat '+slot+' delayed and jittered samples converge after '+(loseFirst?'a lost receipt':'duplicates'),t=>{
  const f=liveStream(t,slot),schedule=[],presentation=createRoomPresentation(),trace=createCombatTrace();
  const press={pressId:1,act:'punch',at:0};
  trace.capture({...press,status:'captured'},'keyboard',slot,0,0);
  trace.capture({...press,status:'dispatched'},undefined,slot,0,1);
  const observe=(frame,ms)=>trace.authority(frame,slot,ms,roomMotionView(frame,slot));
  observe(f.latest(),1);
  for(let i=1;i<=24;i++){
    const message=structuredClone(f.advance());
    if((loseFirst&&i===1)||i%5===0)continue;
    const ms=message.frame.t*1000/60+250+([0,0,300,10,90,250,125][i%7]);
    schedule.push({message,ms});
    if(i%3===0)schedule.push({message,ms:ms+15});
  }
  let discarded=0,highest=0;
  for(const {message,ms} of schedule.sort((a,b)=>a.ms-b.ms)){
    const before=f.latest();
    f.original.receive(message);
    const next=f.latest();
    if(next===before){discarded++;assert.ok(message.frame.t<=highest);continue;}
    assert.ok(next.tick>highest);highest=next.tick;
    assert.equal(next.viewer,slot);
    presentation.receive(before,next,ms);
    const drawn=presentation.sample(before,next,next.tick,ms+125);
    assert.equal(drawn.tick,next.tick,'an expired pose cannot stall a newer frame');
    observe(next,ms);
  }
  assert.ok(discarded>=6);assert.equal(highest,96);
  const beforeRefresh=trace.report().rows[0];
  if(loseFirst)assert.equal(beforeRefresh.start,undefined,'a visible attack cannot stand in for the missing receipt');
  else assert.ok(beforeRefresh.start.observedLatencyMs>=250);
  f.original.receive({type:'frame',match:f.snapshot()});
  const final=f.latest();
  observe(final,2300);
  assert.equal(final.tick,f.match.tick);assert.equal(final.serial,f.match.serial);
  assert.deepEqual(final.players[slot].inputReceipts,JSON.parse(JSON.stringify(f.match.players[slot].inputReceipts)));
  assert.equal(final.players[slot].actionInstance,f.match.players[slot].actionInstance);
  const report=trace.report();
  assert.equal(report.invalid,0);assert.equal(report.rows.length,1);
  assert.equal(report.rows[0].start.tick,1);assert.equal(report.rows[0].end.mode,'ready');
  assert.equal(report.rows[0].presentation,undefined,'the network boundary has no rendered rig');
  assert.deepEqual(f.lost,[]);
});

for(const rules of [30,31,32,33,34,35,36,37,38])test('rules '+rules+' room rows retain historical decoding without viewer fields',t=>{
  const {sockets}=transportFixture(t),messages=[];
  let latest;
  const room=joinRoom({code:'fixture',onLost:()=>{},onMessage:m=>{
    messages.push(m.type);
    if(m.type==='start')latest=m.match;
    if(m.type==='sample')latest=readFrame(latest,m.frame);
  }});
  t.after(()=>room.close());
  const wire=sockets[0],m=createMatch({rules,ids:['chad','dale'],seed:17,mode:'online'});
  wire.open();wire.receive({type:'seat',slot:1,capacity:2,ticket:'fixture'});
  wire.receive({type:'start',match:m});
  for(let i=0;i<4;i++)step(m,{0:{},1:i?{}:{act:'kick'}});
  const frame=packFrame(m);
  assert.equal(Object.hasOwn(frame,'viewer'),false);
  wire.receive({type:'sample',frame});
  assert.deepEqual(messages,['seat','start','sample']);
  assert.equal(latest.tick,m.tick);assert.equal(latest.players[1].mode,m.players[1].mode);
});

test('lobby releases, first attacks and rematches keep one socket command sequence',t=>{
  const {sockets}=transportFixture(t),messages=[];
  const room=joinRoom({code:'fixture',host:'fixture-host',onLost:()=>assert.fail('Unexpected disconnect'),
    onMessage:message=>{
      messages.push(message.type);
      if(message.type==='start')room.sendInput({act:'punch',pressId:1});
    }});
  const socket=sockets[0];socket.open();
  // A late lobby release can arrive after the authority creates the match.
  assert.equal(room.sendInput({neutral:true,seq:400}),true);
  socket.receive({type:'seat',slot:0,ticket:'fixture-ticket'});
  socket.receive({type:'start',match:{phase:'live'}});
  socket.receive({type:'start',match:{phase:'live'}});
  room.sendInput({x:1,guard:true});
  assert.deepEqual(socket.sent.map(packet=>packet.seq),[1,2,3,4]);
  assert.deepEqual(socket.sent.slice(1,3).map(packet=>[packet.act,packet.pressId]),
    [['punch',1],['punch',1]],'Match-local physical IDs are independent of transport order');
  assert.deepEqual(messages,['seat','start','start']);
  room.send(JSON.stringify({type:'rematch'}));
  assert.deepEqual(socket.sent.at(-1),{type:'rematch'});
  room.close();
  assert.equal(room.sendInput({act:'kick',pressId:2}),false);
});

test('only a replacement physical socket resets its command sequence',t=>{
  const {sockets,timers}=transportFixture(t),lost=[],messages=[];
  const room=joinRoom({code:'fixture',onMessage:message=>messages.push(message.type),
    onLost:retrying=>lost.push(retrying)});
  const old=sockets[0];
  assert.equal(room.sendInput({act:'punch',pressId:1}),false);
  old.open();old.receive({type:'seat',slot:0,ticket:'fixture-ticket'});
  old.receive({type:'start',match:{phase:'live'}});
  room.sendInput({neutral:true});room.sendInput({act:'punch',pressId:1});
  old.close(4001);
  assert.equal(room.sendInput({act:'kick',pressId:2}),false);
  assert.deepEqual(lost,[true]);
  assert.equal(timers.size,1);
  const [id,retry]=timers.entries().next().value;
  assert.equal(retry.delay,750);timers.delete(id);retry.callback();
  const fresh=sockets[1];
  assert.equal(fresh.url.searchParams.get('resume'),'fixture-ticket');
  assert.equal(room.sendInput({act:'kick',pressId:2}),false);
  const before=messages.length;
  old.receive({type:'start',match:{phase:'live'}});
  assert.equal(messages.length,before,'The old socket cannot restart the client');
  fresh.open();fresh.receive({type:'seat',slot:0,ticket:'rotated-fixture-ticket'});
  fresh.receive({type:'start',resumed:true,match:{phase:'live'}});
  room.sendInput({act:'kick',pressId:1});room.sendInput({x:-1});
  assert.deepEqual(old.sent.map(packet=>packet.seq),[1,2]);
  assert.deepEqual(fresh.sent.map(packet=>packet.seq),[1,2]);
  assert.equal(fresh.sent[0].pressId,1);
  room.close();assert.equal(timers.size,0);
});

test('independent room connections cannot reset or consume each other command numbers',t=>{
  const {sockets}=transportFixture(t);
  const options={code:'fixture',onMessage:()=>{},onLost:()=>{}};
  const host=joinRoom({...options,host:'fixture-host'}),guest=joinRoom(options);
  sockets.forEach(socket=>socket.open());
  host.sendInput({neutral:true});
  host.sendInput({act:'punch',pressId:1});guest.sendInput({act:'kick',pressId:1});
  sockets[1].receive({type:'start',match:{phase:'live'}});
  host.sendInput({x:1});
  assert.deepEqual(sockets[0].sent.map(packet=>packet.seq),[1,2,3]);
  assert.deepEqual(sockets[1].sent.map(packet=>packet.seq),[1]);
  host.close();guest.close();
});

// A suspended browser can deliver a scheduled retry long after its nominal delay.
for (const [role,slot,host] of [['host',0,'fixture-host'],['guest',1,undefined]]) {
  for (const elapsed of [11000,12500]) {
    test(`${role}: a retry delivered ${elapsed} ms after loss cannot open a new socket after the client deadline`,t=>{
      const {sockets,timers}=transportFixture(t),lost=[];
      let now=1000;t.mock.method(Date,'now',()=>now);
      const room=joinRoom({code:'fixture',host,onMessage:()=>{},onLost:retrying=>lost.push(retrying)});
      const old=sockets[0];old.open();old.receive({type:'seat',slot,ticket:'fixture-ticket'});
      old.receive({type:'start',match:{phase:'live'}});room.sendInput({act:'punch',pressId:1});
      old.close(4001);
      const [id,retry]=timers.entries().next().value;
      assert.equal(retry.delay,750);timers.delete(id);
      now+=elapsed;retry.callback();
      const observed={sockets:sockets.length,lost:[...lost],timers:timers.size,acceptsInput:room.sendInput({act:'kick',pressId:2})};
      room.close();
      assert.deepEqual(observed,{sockets:1,lost:[true,false],timers:0,acceptsInput:false});
    });
  }

  test(`${role}: canceling from the loss notification cannot schedule a replacement socket`,t=>{
    const {sockets,timers}=transportFixture(t),lost=[];
    const room=joinRoom({code:'fixture',host,onMessage:()=>{},onLost:retrying=>{
      lost.push(retrying);if(retrying)room.close();
    }});
    const old=sockets[0];old.open();old.receive({type:'seat',slot,ticket:'fixture-ticket'});
    old.receive({type:'start',match:{phase:'live'}});old.close(4001);
    const scheduled=timers.size;
    for(const [id,retry] of [...timers]){timers.delete(id);retry.callback();}
    assert.deepEqual({scheduled,sockets:sockets.length,lost,acceptsInput:room.sendInput({act:'kick',pressId:2})},
      {scheduled:0,sockets:1,lost:[true],acceptsInput:false});
  });

  test(`${role}: an allowed retry just before the deadline still starts a replacement physical sequence`,t=>{
    const {sockets,timers}=transportFixture(t),lost=[];
    let now=1000;t.mock.method(Date,'now',()=>now);
    const room=joinRoom({code:'fixture',host,onMessage:()=>{},onLost:retrying=>lost.push(retrying)});
    const old=sockets[0];old.open();old.receive({type:'seat',slot,ticket:'fixture-ticket'});
    old.receive({type:'start',match:{phase:'live'}});room.sendInput({neutral:true});old.close(4001);
    const [id,retry]=timers.entries().next().value;timers.delete(id);now+=10999;retry.callback();
    assert.equal(sockets.length,2);assert.deepEqual(lost,[true]);
    const fresh=sockets[1];assert.equal(fresh.url.searchParams.get('resume'),'fixture-ticket');
    assert.equal(fresh.url.searchParams.has('host'),false);
    fresh.open();fresh.receive({type:'seat',slot,ticket:'fixture-rotated'});
    fresh.receive({type:'start',resumed:true,match:{phase:'live'}});
    assert.equal(room.sendInput({act:'kick',pressId:1}),true);
    assert.deepEqual(fresh.sent,[{act:'kick',pressId:1,seq:1}]);room.close();
    assert.equal(timers.size,0);
  });

  test(`${role}: leaving while a reconnect is scheduled cancels the timer and does not restart`,t=>{
    const {sockets,timers}=transportFixture(t),lost=[];
    const room=joinRoom({code:'fixture',host,onMessage:()=>{},onLost:retrying=>lost.push(retrying)});
    const old=sockets[0];old.open();old.receive({type:'seat',slot,ticket:'fixture-ticket'});
    old.receive({type:'start',match:{phase:'live'}});old.close(4001);
    assert.equal(timers.size,1);room.close();assert.equal(timers.size,0);
    assert.equal(sockets.length,1);assert.deepEqual(lost,[true]);
    assert.equal(room.sendInput({act:'punch',pressId:1}),false);
  });
}

test('opt-in compact row errors cannot replace the last good tick or start a press',t=>{
  const f=liveStream(t,1,4),socket=f.original;
  assert.equal(socket.url.searchParams.get("history"),"3");
  assert.equal(socket.url.searchParams.get("rows"),"1");
  const sample=f.advance(),frame=sparseRoomRows(sample.frame);
  assert.equal(frame.sparse,1);
  const start=f.latest();
  for(const change of [
    v=>v.sparse=2,v=>v.p.pop(),v=>v.p[0][0]=94,v=>v.p[0][1]=-1,
    v=>v.p[0][2]=2**31,v=>v.p[0][3]|=1<<30,v=>v.p[0][2]=1.5,
    v=>v.p[0].pop(),v=>v.p[0].push(false),v=>v.p[0][4]=null,
    v=>v.p[0][4]="zero",v=>v.p[0].find(a=>Array.isArray(a)&&a[0]?.length>=29)[0].splice(0,3)
  ]){
    const bad=structuredClone(frame);change(bad);
    socket.receive({type:'sample',frame:bad});
    assert.equal(f.latest(),start);
  }
  socket.receive({type:'sample',frame});
  assert.equal(f.latest().tick,4);
  assert.deepEqual(f.latest(),readFrame(start,JSON.parse(JSON.stringify(sample.frame))));
  socket.receive(f.advance());
  assert.equal(f.latest().tick,8);
});
