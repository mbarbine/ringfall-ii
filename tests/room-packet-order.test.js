// tests/room-packet-order.test.js
// Exercise the room admission boundary with actual press ingress and staged
// room state. No native match, WebSocket server or rendering claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import {roomFormats} from '../src/room-formats.js';
import {createRoomPacketOrder,createRoomPressIngress} from '../edge/room-press-ingress.js';
import {inputReceipt,cancelPresses} from '../src/command-queue.js';

const blank=()=>({x:0,z:0,guard:false,run:false,act:null});
const match=(count,version=39)=>({version,tick:0,players:Array.from({length:count},(_,slot)=>({slot,rules:version,mode:'ready',outside:false,stamina:100}))});
function fixture(count){
 let now=1000;
 const room={match:match(count),waiting:0,clock:()=>++now,receivedAt:Array(count).fill(null),
  presses:Array.from({length:count},()=>[]),inputs:Array.from({length:count},blank),
  clearControls(slot,reason){
   const f=this.match.players[slot];
   for(const entry of this.presses[slot])inputReceipt(f,this.match.tick,entry.command,'canceled',reason);
   this.presses[slot]=[];this.inputs[slot]=blank();this.receivedAt[slot]=null;
   cancelPresses(f,this.match.tick,reason);
  }};
 const receivers=Array.from({length:count},()=>({order:createRoomPacketOrder(room.match),ingress:createRoomPressIngress(),peer:{sent:[],send(s){this.sent.push(JSON.parse(s));}}}));
 const send=(slot,seq,raw={})=>{
  const {order,ingress,peer}=receivers[slot];
  if(!order(room.match,room.waiting,seq))return false;
  ingress(room,slot,peer,seq,{...blank(),...raw});return true;
 };
 const rematch=()=>{
  room.match=match(count);room.presses=Array.from({length:count},()=>[]);
  room.inputs=Array.from({length:count},blank);room.receivedAt=Array(count).fill(null);
 };
 return {room,receivers,send,rematch};
}
const variants=[
 ['punch',{act:'punch',pressId:900,x:1}],
 ['kick',{act:'kick',pressId:900,z:-1,run:true}],
 ['neutral',{neutral:true,act:'grapple',pressId:900,guard:true}],
 ['movement',{x:-1,z:1,guard:true,run:true}],
];
for(const {size:count} of roomFormats)for(let slot=0;slot<count;slot++)for(const [label,raw] of variants)for(const offset of [0,-1])
 test(`${count} seats/${slot}: ${label} stale sequence ${offset} across rematch cannot claim a new physical namespace`,()=>{
  const {room,send,rematch,receivers}=fixture(count);
  assert.equal(send(slot,70,{act:'punch',pressId:1}),true);
  assert.equal(send(slot,71,{act:'kick',pressId:2}),true);
  rematch();const before=structuredClone(room.match.players[slot]);
  assert.equal(send(slot,71+offset,raw),false);
  assert.deepEqual(room.match.players[slot],before);
  assert.equal(room.receivedAt[slot],null);assert.deepEqual(room.inputs[slot],blank());
  assert.deepEqual(room.presses[slot],[]);assert.deepEqual(receivers[slot].peer.sent,[]);
  // The physical press namespace resets even though transport sequence does not.
  assert.equal(send(slot,72,{act:'kick',pressId:1}),true);
  assert.deepEqual(room.presses[slot].map(row=>[row.at,row.command.pressId,row.command.act]),[[72,1,'kick']]);
  // Another seat has an independent connection watermark.
  const other=(slot+1)%count;
  assert.equal(send(other,1,{act:'punch',pressId:1}),true);
  assert.equal(room.presses[other][0].command.pressId,1);
 });
for(const {size:count} of roomFormats)for(let slot=0;slot<count;slot++)test(`${count} seats/${slot}: repeated rematches retain monotonic packet order`,()=>{
 const {room,send,rematch}=fixture(count);
 for(let cycle=0;cycle<20;cycle++){
  const seq=cycle*2+1;
  if(cycle){rematch();assert.equal(send(slot,seq-1,{neutral:true}),false);}
  assert.equal(send(slot,seq,{act:'punch',pressId:1}),true);
  assert.equal(send(slot,seq+1,{act:'kick',pressId:2}),true);
  assert.deepEqual(room.presses[slot].map(row=>row.command.pressId),[1,2]);
 }
});
for(const version of [1,20,24,30,38])test(`archived rules ${version} retains the historical per-match reset`,()=>{
 const old=match(2,version),next=match(2,version),order=createRoomPacketOrder(old);
 assert.equal(order(old,0,70),true);assert.equal(order(old,0,69),false);
 assert.equal(order(next,0,1),true);assert.equal(order(next,0,1),false);
 assert.equal(order(next,0,2),true);
});
test('lobby and suspended-room packets do not spend the current connection sequence',()=>{
 const next=match(2),order=createRoomPacketOrder(undefined);
 assert.equal(order(undefined,0,900),false);assert.equal(order(next,1,900),false);
 assert.equal(order(next,0,1),true);assert.equal(order(next,1,999),false);
 assert.equal(order(next,0,2),true);
 for(const invalid of [null,undefined,NaN,Infinity,'100',2.5,Number.MAX_SAFE_INTEGER+1])assert.equal(order(next,0,invalid),false);
 assert.equal(order(next,0,3),true);
});
test('a temporary missing match does not reopen a current socket sequence namespace',()=>{
 const old=match(2),next=match(2),order=createRoomPacketOrder(old);
 assert.equal(order(old,0,70),true);assert.equal(order(undefined,0,71),false);
 assert.equal(order(next,0,70),false);assert.equal(order(next,0,71),true);
});
test('a replacement physical connection starts its own sequence while the existing peer retains its watermark',()=>{
 const current=match(2),old=createRoomPacketOrder(current),fresh=createRoomPacketOrder(current);
 assert.equal(old(current,0,70),true);assert.equal(fresh(current,0,1),true);
 assert.equal(old(current,0,1),false);assert.equal(fresh(current,0,2),true);
 assert.equal(old(current,0,71),true);
});
