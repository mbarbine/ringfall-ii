// tests/room-press-ingress.test.js
// Actual ingress and command queue with staged room and scheduler states.
import test from 'node:test';
import assert from 'node:assert/strict';
import {roomFormats} from '../src/room-formats.js';
import {createRoomPressIngress} from '../edge/room-press-ingress.js';
import {commandFor,inputReceipt,cancelPresses,intentCaptureLimit} from '../src/command-queue.js';

const empty=()=>({x:0,z:0,guard:false,run:false,act:null});
const player=slot=>({slot,rules:39,mode:'ready',outside:false,stamina:100});
const terminal=new Set(['started','rejected','canceled','expired']);
function fixture(count){
 let now=1000;
 const room={clock:()=>++now,match:{tick:0,version:39,players:Array.from({length:count},(_,i)=>player(i))},
  receivedAt:Array(count).fill(null),inputs:Array.from({length:count},empty),presses:Array.from({length:count},()=>[]),
  clearControls(slot,reason){
   this.inputs[slot]=empty();this.receivedAt[slot]=null;
   const f=this.match.players[slot];
   for(const entry of this.presses[slot])inputReceipt(f,this.match.tick,entry.command,'canceled',reason);
   this.presses[slot]=[];cancelPresses(f,this.match.tick,reason);
  }};
 const peers=Array.from({length:count},()=>({sent:[],send(s){this.sent.push(JSON.parse(s));}}));
 const receive=peers.map(()=>createRoomPressIngress());const sequence=Array(count).fill(0);
 const send=(slot,raw={})=>receive[slot](room,slot,peers[slot],++sequence[slot],{...empty(),...raw});
 const drain=slot=>{
  const raw=room.presses[slot].shift()?.command??room.inputs[slot];
  const f=room.match.players[slot],target=room.match.players[(slot+1)%count];
  const c=commandFor(f,raw,++room.match.tick,39,target);
  if(c.act)inputReceipt(f,room.match.tick,c,'started'); // Staged scheduler, not a rendered attack.
  return c;
 };
 const rows=(slot,id)=>room.match.players[slot].inputReceipts?.filter(r=>r.pressId===id&&terminal.has(r.status))??[];
 return {room,peers,send,drain,rows,receive,sequence};
}
const actions=['punch','kick','headbutt','grapple','slam','drag','fly','jump','dodge','action','corner','prop','throw','kung','smack'];
for(const {size:count} of roomFormats)for(let slot=0;slot<count;slot++)for(const act of actions)test(`${count} seats/${slot}: repeated ${act} cannot fill capture queue or close its original edge`,()=>{
 const {room,peers,send,drain,rows}=fixture(count);
 const raw={act,pressId:1,x:-1,z:0,run:true,guard:true};send(slot,raw);
 for(let i=0;i<15;i++)send(slot,{...raw,x:1,guard:false,run:false});
 assert.equal(room.presses[slot].length,1);
 assert.equal(room.inputs[slot].x,1);assert.equal(room.inputs[slot].run,false);
 assert.equal(room.inputs[slot].guard,false);assert.equal(room.inputs[slot].act,null);
 assert.equal(peers[slot].sent.length,0);assert.deepEqual(rows(slot,1),[]);
 const fresh={act:'kick',pressId:2,x:0,z:-1};send(slot,fresh);
 assert.deepEqual(room.presses[slot].map(e=>e.command.pressId),[1,2]);
 const first=drain(slot);assert.equal(first.act,act);assert.equal(first.pressId,1);assert.equal(first.x,-1);assert.equal(first.guard,true);assert.equal(first.run,true);
 assert.equal(drain(slot).pressId,2);assert.equal(rows(slot,1).length,1);assert.equal(rows(slot,1)[0].status,'started');
 assert.equal(rows(slot,2)[0].status,'started');
 send(slot,raw);assert.equal(room.presses[slot].length,0);assert.equal(rows(slot,1).length,1);
 for(let other=0;other<count;other++)if(other!==slot){send(other,{act:'punch',pressId:1});assert.equal(drain(other).pressId,1);}
});
for(const {size:count} of roomFormats)for(let slot=0;slot<count;slot++)for(const reason of ['focus','lease','overflow','rematch','peer-replacement'])test(`${count} seats/${slot}: ${reason} preserves the intended physical namespace`,()=>{
 const {room,peers,send,drain,rows,receive,sequence}=fixture(count);
 if(reason==='overflow'){
  for(let id=1;id<=intentCaptureLimit;id++)send(slot,{act:'punch',pressId:id});
  send(slot,{act:'kick',pressId:11});
  assert.equal(peers[slot].sent.length,1);assert.equal(rows(slot,11)[0].reason,'capture-full');
  for(let i=0;i<5;i++)send(slot,{act:'kick',pressId:11});
  assert.equal(peers[slot].sent.length,1);assert.equal(rows(slot,11).length,1);
  assert.equal(room.presses[slot].length,intentCaptureLimit);
  for(let i=0;i<intentCaptureLimit;i++)assert.equal(drain(slot).pressId,i+1);
  send(slot,{act:'kick',pressId:11});assert.equal(room.presses[slot].length,0);
  send(slot,{act:'kick',pressId:12});assert.equal(drain(slot).pressId,12);return;
 }
 send(slot,{act:'punch',pressId:50});send(slot,{act:'kick',pressId:51});
 if(reason==='focus')send(slot,{act:'kick',pressId:51,neutral:true,x:1,guard:true,run:true});
 else room.clearControls(slot,reason==='lease'?'lease-expired':'ownership');
 assert.equal(rows(slot,50).length,1);assert.equal(rows(slot,51).length,1);
 assert.deepEqual(room.inputs[slot],empty());assert.equal(room.presses[slot].length,0);
 if(reason==='rematch'){
  room.match={tick:0,version:39,players:Array.from({length:count},(_,i)=>player(i))};
  sequence[slot]=0;send(slot,{act:'kick',pressId:1});assert.equal(drain(slot).pressId,1);
 }else if(reason==='peer-replacement'){
  room.match.players[slot]=player(slot);receive[slot]=createRoomPressIngress();sequence[slot]=0;
  send(slot,{act:'kick',pressId:1});assert.equal(drain(slot).pressId,1);
 }else{
  for(let i=0;i<3;i++){send(slot,{act:'punch',pressId:50});send(slot,{act:'kick',pressId:51});}
  assert.equal(room.presses[slot].length,0);assert.equal(rows(slot,50).length,1);assert.equal(rows(slot,51).length,1);
  send(slot,{act:'kick',pressId:52});assert.equal(drain(slot).pressId,52);
 }
});
for(const {size:count} of roomFormats)for(let slot=0;slot<count;slot++)test(`${count} seats/${slot}: stale press after bounded receipt eviction cannot create a second terminal`,()=>{
 const {room,send,drain,rows}=fixture(count);
 for(let id=1;id<=20;id++){send(slot,{act:'punch',pressId:id});assert.equal(drain(slot).pressId,id);}
 assert.equal(rows(slot,1).length,0);const f=room.match.players[slot],seq=f.inputReceiptSeq;
 send(slot,{act:'punch',pressId:1});assert.equal(room.presses[slot].length,0);
 assert.equal(drain(slot).act,null);assert.equal(f.inputReceiptSeq,seq);
 send(slot,{act:'kick',pressId:21});assert.equal(drain(slot).pressId,21);assert.equal(f.inputReceiptSeq,seq+1);
});
for(const {size:count} of roomFormats)for(let slot=0;slot<count;slot++)test(`${count} seats/${slot}: actionless control packets do not reserve an ID`,()=>{
 const {room,send,drain}=fixture(count);
 send(slot,{pressId:900,x:1,guard:true});assert.equal(room.inputs[slot].x,1);
 send(slot,{act:'kick',pressId:0});assert.equal(drain(slot).pressId,0);
 send(slot,{act:'punch',pressId:1});assert.equal(drain(slot).pressId,1);
});
for(const {size:count} of roomFormats)for(let slot=0;slot<count;slot++)test(`${count} seats/${slot}: older clients with no physical IDs retain normal capture order`,()=>{
 const {room,send,drain}=fixture(count);
 send(slot,{act:'punch',x:-1});send(slot,{act:'kick',x:1});
 assert.equal(room.presses[slot].length,2);assert.equal(drain(slot).act,'punch');assert.equal(drain(slot).act,'kick');
});
