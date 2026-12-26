// tests/neutral-authority-input.test.js
// Current-rules ownership release must not retarget or create intent before scheduling.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as queue from '../src/command-queue.js';
import {selectTarget} from '../src/intent-model.js';
import {cleanInput} from '../src/simulation.js';

const normalize=queue.normalizeAuthorityInput??(input=>input); // old source passes cleanInput through
const neutral={x:0,z:0,guard:false,run:false,act:null,neutral:true};
const directions=Array.from({length:8},(_,i)=>[Math.cos(i*Math.PI/4),Math.sin(i*Math.PI/4)]);
const actions=[null,'punch','kick','headbutt','grapple','action','dodge','jump','corner','prop','taunt','throw','kung','smack','slam','drag','fly'];
function fixture(mode,seat,dx,dz){
 const players=Array.from({length:4},(_,slot)=>({slot,id:`fighter-${slot}`,mode:'ready',target:null,x:0,z:0,
   angle:0,outside:false,eliminated:false}));
 const f=players[seat],rivals=players.filter(p=>p!==f&&(mode!=='tag'||p.slot%2!==seat%2));
 const [near,decoy]=rivals;
 Object.assign(near,{x:-dz*1.1,z:dx*1.1});
 Object.assign(decoy,{x:dx*2.1,z:dz*2.1});
 for(const other of players.filter(p=>p!==f&&p!==near&&p!==decoy)){
  other.x=-dx*3;other.z=-dz*3;
 }
 f.angle=Math.atan2(near.x,near.z);
 f.intentTarget=near.slot;
 f.intentChoice={at:8,target:near.slot,category:'punch',confidence:.8,reason:'range-and-facing',policy:1};
 return {version:39,tick:9,options:{mode,intentPolicy:'observed-v1'},players};
}
for(const mode of ['royale','tag'])for(const seat of [0,1,2,3])for(const [index,[x,z]] of directions.entries())test(`${mode} seat ${seat} direction ${index}: neutral cannot steer selection or write stale intent`,()=>{
 for(const act of actions){
  const a=fixture(mode,seat,x,z),b=structuredClone(a),fa=a.players[seat],fb=b.players[seat];
  const contaminated=cleanInput(JSON.parse(JSON.stringify({neutral:true,x,z,guard:true,run:true,act,pressId:9,paced:true,surge:true,aimKick:true})),39);
  assert.equal(contaminated.neutral,true);
  assert.equal(contaminated.act,act,'transport normalization must retain the existing room cancellation contract');
  const expected=selectTarget(a,fa,neutral);
  const cmd=normalize(contaminated,39);
  const actual=selectTarget(b,fb,cmd);
  assert.equal(actual.slot,expected.slot,`stale ${act} changed neutral target`);
  assert.deepEqual(b,a,`stale ${act} changed intent state`);
  assert.deepEqual(cmd,neutral);
 }
});

for(const mode of ['royale','tag'])for(const seat of [0,1,2,3])test(`${mode} seat ${seat}: action-only neutral cannot overwrite the last committed intent`,()=>{
 const a=fixture(mode,seat,1,0),b=structuredClone(a);
 selectTarget(a,a.players[seat],neutral);
 const cmd=normalize(cleanInput({neutral:true,act:'kick',pressId:9},39),39);
 selectTarget(b,b.players[seat],cmd);
 assert.deepEqual(b,a);
});

test('normalization is idempotent, preserves non-neutral object identity and older input grammars',()=>{
 const raw=cleanInput({act:'kick',pressId:9,x:1,z:-1,run:true,guard:true,paced:true,surge:true,aimKick:true},39);
 assert.equal(normalize(raw,39),raw);
 for(const rule of Array.from({length:38},(_,i)=>i+1)){
  const input={...raw,neutral:true};assert.equal(normalize(input,rule),input);
 }
 const input={...raw,neutral:true};assert.deepEqual(normalize(normalize(input,39),39),neutral);
 assert.equal(input.act,'kick');assert.equal(input.pressId,9);
});

for(const seat of [0,1])test(`seat ${seat}: normalization leaves queue ownership cancellation and a fresh press intact`,()=>{
 const f={slot:seat,rules:39,mode:'attack',action:'jab',strikeKey:'P',age:0,duration:40,continueAt:40,target:1-seat,outside:false,stamina:100};
 const p={slot:1-seat,mode:'ready',outside:false};
 queue.commandFor(f,cleanInput({act:'punch',pressId:1},39),1,39,p);
 queue.commandFor(f,cleanInput({act:'kick',pressId:2},39),2,39,p);
 assert.deepEqual(f.pendingPresses.map(row=>row.command.pressId),[1,2]);
 const command=normalize(cleanInput({neutral:true,act:'dodge',pressId:3,guard:true,run:true,x:1},39),39);
 let effects=0;
 assert.equal(queue.consumeImmediatePress(f,command,3,()=>{effects++;return true;},'started','dive-roll'),false);
 assert.equal(effects,0);
 assert.deepEqual(queue.commandFor(f,command,3,39,p),neutral);
 assert.deepEqual(f.inputReceipts.filter(r=>r.status==='canceled').map(r=>[r.pressId,r.reason]),[[1,'ownership'],[2,'ownership']]);
 assert.equal(f.lastInputPressId,2);
 assert.equal(f.inputReceipts.some(r=>r.pressId===3),false);
 f.mode='ready';
 const fresh=queue.commandFor(f,cleanInput({act:'punch',pressId:3},39),4,39,p);
 assert.equal(fresh.act,'punch');assert.equal(fresh.pressId,3);
 queue.inputReceipt(f,4,fresh,'started');
 assert.equal(queue.commandFor(f,cleanInput({act:'punch',pressId:3},39),5,39,p).act,null);
 assert.equal(f.inputReceipts.filter(r=>r.pressId===3&&r.status==='started').length,1);
});
