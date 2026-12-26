// tests/room-reconnect-deadline.test.js
// Exercise the production client with a deterministic clock and socket double.
import test from 'node:test';
import assert from 'node:assert/strict';
import {joinRoom} from '../src/rooms.js';

function fixture(t,slot){
 let now=1000,serial=0;
 const sockets=[],timers=new Map(),lost=[],messages=[];
 class Socket {
  readyState=0;sent=[];closes=[];
  constructor(url){this.url=new URL(url);sockets.push(this);}
  open(){this.readyState=1;}
  receive(message){this.onmessage?.({data:JSON.stringify(message)});}
  send(data){assert.equal(this.readyState,1);this.sent.push(JSON.parse(data));}
  close(code=1000,reason){this.closes.push({code,reason});this.readyState=3;this.onclose?.({code});}
 }
 const mocks={WebSocket:Socket,location:new URL('https://room-fixture.invalid/'),
  setTimeout:(callback,delay)=>{const id=++serial;timers.set(id,{callback,at:now+delay,delay});return id;},
  clearTimeout:id=>timers.delete(id)};
 const descriptors=Object.fromEntries(Object.keys(mocks).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 for(const [k,value] of Object.entries(mocks))Object.defineProperty(globalThis,k,{configurable:true,writable:true,value});
 t.mock.method(Date,'now',()=>now);
 const room=joinRoom({code:'fixture',host:slot===0?'host':undefined,onMessage:m=>messages.push(m),onLost:r=>lost.push(r)});
 t.after(()=>{room.close();for(const [k,d] of Object.entries(descriptors))if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];});
 const old=sockets[0];old.open();old.receive({type:'seat',slot,ticket:'original'});old.receive({type:'start',match:{phase:'live'}});
 const jump=ms=>{now+=ms;};
 const runDue=()=>{
  for(let i=0;i<50;i++){
   const due=[...timers].filter(([,v])=>v.at<=now).sort((a,b)=>a[1].at-b[1].at)[0];
   if(!due)return;
   timers.delete(due[0]);due[1].callback();
  }
  assert.fail('Unbounded timer loop');
 };
 const advance=ms=>{jump(ms);runDue();};
 const begin=()=>{old.close(4001);advance(750);assert.equal(sockets.length,2);return sockets[1];};
 const admit=socket=>{socket.open();socket.receive({type:'seat',slot,ticket:'rotated'});socket.receive({type:'start',resumed:true,match:{phase:'live'}});};
 return {room,sockets,timers,lost,messages,old,begin,admit,advance,jump,runDue};
}

for(const slot of [0,1]){
 for(const state of ['connecting','open','seat-only'])test(`seat ${slot}: ${state} replacement closes at original resume deadline`,t=>{
  const q=fixture(t,slot),fresh=q.begin();
  if(state!=='connecting')fresh.open();
  if(state==='seat-only')fresh.receive({type:'seat',slot,ticket:'rotated'});
  q.advance(10249);assert.deepEqual(q.lost,[true]);assert.ok(fresh.readyState<2);
  q.advance(1);assert.deepEqual(q.lost,[true,false]);assert.equal(fresh.readyState,3);assert.equal(q.timers.size,0);
  assert.equal(fresh.closes.length,1);assert.equal(q.room.sendInput({act:'kick',pressId:1}),false);
  const count=q.messages.length;fresh.receive({type:'start',resumed:true,match:{phase:'live'}});fresh.close(4001);
  q.advance(20000);assert.equal(q.messages.length,count);assert.deepEqual(q.lost,[true,false]);assert.equal(q.sockets.length,2);
 });
 for(const packet of ['seat','start'])test(`seat ${slot}: late ${packet} delivered before overdue timer cannot reopen room`,t=>{
  const q=fixture(t,slot),fresh=q.begin();fresh.open();q.jump(10250);
  const count=q.messages.length;
  fresh.receive(packet==='seat'?{type:'seat',slot,ticket:'late'}:{type:'start',resumed:true,match:{phase:'live'}});
  assert.deepEqual(q.lost,[true,false]);assert.equal(q.messages.length,count);assert.equal(fresh.readyState,3);
  q.runDue();assert.equal(q.timers.size,0);assert.deepEqual(q.lost,[true,false]);
 });
 for(const method of ['sendInput','send'])test(`seat ${slot}: ${method} after suspended deadline cannot send on an expired replacement`,t=>{
  const q=fixture(t,slot),fresh=q.begin();fresh.open();q.jump(11000);
  if(method==='sendInput')assert.equal(q.room.sendInput({act:'punch',pressId:1}),false);
  else q.room.send(JSON.stringify({type:'rematch'}));
  assert.deepEqual(fresh.sent,[]);assert.equal(fresh.readyState,3);assert.deepEqual(q.lost,[true,false]);
  q.runDue();assert.equal(q.timers.size,0);
 });
 test(`seat ${slot}: admitted replacement keeps a fresh sequence after the original deadline`,t=>{
  const q=fixture(t,slot),fresh=q.begin();q.advance(10249);q.admit(fresh);
  q.advance(20000);assert.deepEqual(q.lost,[true]);assert.equal(fresh.readyState,1);assert.equal(q.timers.size,0);
  assert.equal(q.room.sendInput({act:'kick',pressId:1}),true);
  assert.deepEqual(fresh.sent,[{act:'kick',pressId:1,seq:1}]);
 });
 test(`seat ${slot}: repeated failed replacements consume one recovery budget`,t=>{
  const q=fixture(t,slot),fresh=q.begin();q.advance(9500);fresh.close(4001);
  assert.deepEqual(q.lost,[true,true]);q.advance(749);assert.equal(q.sockets.length,2);
  q.advance(1);assert.equal(q.sockets.length,2);assert.deepEqual(q.lost,[true,true,false]);assert.equal(q.timers.size,0);
 });
 test(`seat ${slot}: user exit during pending handshake cancels recovery without late notification`,t=>{
  const q=fixture(t,slot),fresh=q.begin();fresh.open();q.room.close();
  assert.equal(q.timers.size,0);q.advance(20000);
  assert.deepEqual(q.lost,[true]);assert.equal(fresh.readyState,3);assert.equal(q.room.sendInput({act:'kick',pressId:2}),false);
 });
 test(`seat ${slot}: a canceled watchdog cannot end a later recovery episode`,t=>{
  const q=fixture(t,slot),fresh=q.begin();const watchdog=[...q.timers.values()].find(v=>v.delay===10250);
  q.admit(fresh);q.advance(100);fresh.close(4001);assert.deepEqual(q.lost,[true,true]);
  watchdog?.callback();assert.deepEqual(q.lost,[true,true]);assert.equal(q.timers.size,1);
  q.advance(750);const next=q.sockets.at(-1);q.admit(next);assert.equal(q.room.sendInput({act:'punch',pressId:2}),true);
  assert.deepEqual(next.sent,[{act:'punch',pressId:2,seq:1}]);
 });
 test(`seat ${slot}: a normal replacement close is terminal and clears its watchdog`,t=>{
  const q=fixture(t,slot),fresh=q.begin();fresh.open();fresh.close(1000);
  q.advance(20000);assert.deepEqual(q.lost,[true,false]);assert.equal(q.timers.size,0);assert.equal(q.sockets.length,2);
 });
 test(`seat ${slot}: a recovery timeout is not added to ordinary first-time lobby admission`,t=>{
  const q=fixture(t,slot);assert.equal(q.timers.size,0);q.advance(20000);assert.deepEqual(q.lost,[]);assert.equal(q.old.readyState,1);
 });
}
