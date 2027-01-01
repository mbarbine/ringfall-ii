// tests/room-client-ingress.test.js
// Compose the real room client, packet admission, ingress and command scheduler.
// Socket/timer and actor state are controlled; this is not a running RingRoom.
import test from 'node:test';
import assert from 'node:assert/strict';
import {joinRoom} from '../src/rooms.js';
import {cleanInput} from '../src/simulation.js';
import {createRoomPacketOrder,createRoomPressIngress} from '../edge/room-press-ingress.js';
import {commandFor,inputReceipt,cancelPresses} from '../src/command-queue.js';

const blank=()=>({x:0,z:0,guard:false,run:false,act:null});
const fighter=slot=>({slot,rules:39,mode:'ready',outside:false,stamina:100});
function fixture(t,count){
 let now=1000,timerId=0;
 const sockets=[],timers=new Map(),owners=Array(count).fill(null),lost=Array.from({length:count},()=>[]);
 const room={match:{version:39,tick:0,players:Array.from({length:count},(_,slot)=>fighter(slot))},waiting:0,
  clock:()=>++now,receivedAt:Array(count).fill(null),inputs:Array.from({length:count},blank),presses:Array.from({length:count},()=>[]),
  clearControls(slot,reason){
   const f=this.match.players[slot];
   for(const entry of this.presses[slot])inputReceipt(f,this.match.tick,entry.command,'canceled',reason);
   this.presses[slot]=[];this.inputs[slot]=blank();this.receivedAt[slot]=null;
   cancelPresses(f,this.match.tick,reason);
  }};
 class Socket {
  readyState=0;sent=[];feedback=[];
  constructor(url){this.url=new URL(url);sockets.push(this);}
  open(slot){
   this.slot=slot;this.readyState=1;
   this.order=createRoomPacketOrder(room.match);this.ingress=createRoomPressIngress();owners[slot]=this;
   this.receive({type:'seat',slot,ticket:'ticket-'+slot});
   this.receive({type:'start',match:{phase:'live'}});
  }
  receive(message){this.onmessage?.({data:JSON.stringify(message)});}
  send(data){assert.equal(this.readyState,1);const value=JSON.parse(data);this.sent.push(value);this.deliver(value);}
  deliver(value){
   // Preserve the worker's existing connection-identity boundary.
   if(owners[this.slot]!==this||value.type)return false;
   if(!this.order(room.match,room.waiting,value.seq))return false;
   this.ingress(room,this.slot,{send:s=>this.feedback.push(JSON.parse(s))},value.seq,cleanInput(value,39));
   return true;
  }
  close(code=1000){this.readyState=3;this.onclose?.({code});}
 }
 const originals=Object.fromEntries(['WebSocket','location','setTimeout','clearTimeout'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
 for(const [key,value] of Object.entries({WebSocket:Socket,location:new URL('https://room-fixture.invalid/'),
  setTimeout:callback=>{timers.set(++timerId,callback);return timerId;},clearTimeout:id=>timers.delete(id)}))
  Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
 t.after(()=>{for(const [key,descriptor] of Object.entries(originals))if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];});
 const clients=Array.from({length:count},(_,slot)=>joinRoom({code:'fixture',host:slot===0?'host':undefined,
  onMessage:()=>{},onLost:retry=>lost[slot].push(retry)}));
 clients.forEach((_,slot)=>sockets[slot].open(slot));
 t.after(()=>clients.forEach(client=>client.close()));
 const drain=slot=>{
  const f=room.match.players[slot],p=room.match.players[(slot+1)%count];
  const raw=room.presses[slot].shift()?.command??room.inputs[slot];
  const c=commandFor(f,raw,++room.match.tick,39,p);
  if(c.act)inputReceipt(f,room.match.tick,c,'started'); // Staged disposition, not a visible attempt.
  return c;
 };
 const rematch=()=>{
  room.match={version:39,tick:0,players:Array.from({length:count},(_,slot)=>fighter(slot))};
  room.inputs=Array.from({length:count},blank);room.presses=Array.from({length:count},()=>[]);room.receivedAt.fill(null);
  owners.forEach(socket=>socket.receive({type:'start',match:{phase:'live'}}));
 };
 const resume=slot=>{
  const old=owners[slot];old.close(4001);owners[slot]=null;room.waiting=1;room.clearControls(slot,'ownership');
  // Mirror only the existing replacement-seat press namespace reset.
  const f=room.match.players[slot];delete f.lastInputPressId;f.pressSerial=0;f.inputReceipts=[];f.inputFeedback=null;f.inputGuard=false;
  assert.equal(timers.size,1);const [id,retry]=timers.entries().next().value;timers.delete(id);retry();
  const fresh=sockets.at(-1);assert.equal(fresh.url.searchParams.get('resume'),'ticket-'+slot);
  fresh.open(slot);room.waiting=0;return {old,fresh};
 };
 return {room,clients,owners,lost,drain,rematch,resume};
}
for(const count of [2,3,4,5,6])for(let slot=0;slot<count;slot++)test(`${count} seats/${slot}: client and ingress preserve rematch and reconnect ownership`,t=>{
 const {room,clients,owners,lost,drain,rematch,resume}=fixture(t,count);
 const client=clients[slot],other=(slot+1)%count;
 client.sendInput({act:'punch',pressId:1,x:-1});client.sendInput({act:'punch',pressId:1,x:1});
 client.sendInput({act:'kick',pressId:2});
 assert.deepEqual(room.presses[slot].map(e=>e.command.pressId),[1,2]);
 assert.deepEqual([drain(slot).act,drain(slot).act],['punch','kick']);
 clients[other].sendInput({act:'kick',pressId:1});assert.equal(drain(other).pressId,1);
 const socket=owners[slot],oldPacket=socket.sent.at(-1);
 for(let i=0;i<3;i++){
  rematch();const receivedAt=room.receivedAt[slot];
  assert.equal(socket.deliver({...oldPacket,neutral:true,act:'kick',pressId:900}),false);
  assert.equal(room.receivedAt[slot],receivedAt);assert.deepEqual(room.presses[slot],[]);
  client.sendInput({act:'punch',pressId:1});assert.equal(drain(slot).pressId,1);
 }
 assert.deepEqual(socket.sent.map(x=>x.seq),[1,2,3,4,5,6]);
 clients[other].sendInput({act:'kick',pressId:1});assert.equal(drain(other).pressId,1);
 const otherBefore=structuredClone(room.match.players[other]),{old,fresh}=resume(slot);
 assert.deepEqual(lost[slot],[true]);assert.equal(old.deliver({seq:999,act:'kick',pressId:900}),false);
 client.sendInput({act:'kick',pressId:1});assert.deepEqual(fresh.sent.map(x=>x.seq),[1]);
 assert.equal(drain(slot).pressId,1);assert.deepEqual(room.match.players[other],otherBefore);
 client.sendInput({neutral:true});client.sendInput({act:'kick',pressId:1});assert.equal(room.presses[slot].length,0);
 client.sendInput({act:'punch',pressId:2});assert.equal(drain(slot).pressId,2);
 assert.deepEqual(fresh.sent.map(x=>x.seq),[1,2,3,4]);
 assert.equal(room.match.players[slot].inputReceipts.filter(r=>r.status==='started').length,2);
});
