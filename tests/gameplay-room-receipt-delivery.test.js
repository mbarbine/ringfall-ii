// tests/gameplay-room-receipt-delivery.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoomPressIngress} from '../edge/room-press-ingress.js';

const controls={x:0,z:0,run:false,guard:false,act:null};
function fixture(){
 const room={match:{tick:31,players:[{},{}]},receivedAt:[0,0],clock:()=>5120,
  presses:[[],[]],inputs:[{...controls},{...controls}],clearControls:()=>assert.fail('unexpected ownership release')};
 return {room,receivers:[createRoomPressIngress(),createRoomPressIngress()]};
}
const openPeer=()=>({sent:[],send(value){this.sent.push(JSON.parse(value));}});
const closedPeer=()=>({send(){throw new DOMException('Socket closed','InvalidStateError');}});
function fill(f,slot,peer){
 for(let i=1;i<=10;i++)f.receivers[slot](f.room,slot,peer,i,{...controls,pressId:i,act:i%2?'action':'kick'});
}
for(const slot of [0,1])test(`seat ${slot}: full queue and failed receipt delivery cannot suppress fresh controls`,()=>{
 const f=fixture(),peer=closedPeer();fill(f,slot,peer);
 const other=1-slot,otherPeer=openPeer();f.receivers[other](f.room,other,otherPeer,1,{...controls,pressId:1,act:'kick'});
 const next={...controls,x:1,guard:true,act:'punch',pressId:11};
 assert.doesNotThrow(()=>f.receivers[slot](f.room,slot,peer,11,next));
 assert.deepEqual(f.room.inputs[slot],{...next,act:null});
 assert.equal(f.room.receivedAt[slot],5120);
 assert.deepEqual(f.room.presses[slot].map(p=>p.command.pressId),Array.from({length:10},(_,i)=>i+1));
 assert.equal(f.room.match.players[slot].inputFeedback.status,'rejected');
 assert.equal(f.room.match.players[slot].inputFeedback.reason,'capture-full');
 assert.equal(f.room.match.players[slot].inputFeedback.pressId,11);
 assert.equal(f.room.presses[other].length,1);
 assert.equal(f.room.match.players[other].inputFeedback,undefined);
 // A retransmitted rejected edge cannot be re-admitted after capacity frees.
 f.room.presses[slot].shift();
 f.receivers[slot](f.room,slot,peer,12,{...next,x:-1});
 assert.equal(f.room.presses[slot].length,9);
 assert.equal(f.room.inputs[slot].x,-1);
 assert.equal(f.room.match.players[slot].inputReceipts.length,1);
 f.receivers[slot](f.room,slot,peer,13,{...controls,act:'kick',pressId:12});
 assert.equal(f.room.presses[slot].at(-1).command.pressId,12);
});
test('open socket receives the exact rejection with no queue or seat mutation',()=>{
 const f=fixture(),peer=openPeer();fill(f,0,peer);
 f.receivers[0](f.room,0,peer,11,{...controls,z:1,act:'kick',pressId:11});
 assert.deepEqual(peer.sent,[{type:'input',seq:11,tick:31,pressId:11,status:'rejected',reason:'capture-full'}]);
 assert.equal(f.room.inputs[0].z,1);
 assert.equal(f.room.presses[0].length,10);
 assert.equal(f.room.presses[1].length,0);
});
