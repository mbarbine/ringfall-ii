// tests/strike-chain-queue.test.js
// Exercise the actual queue; a synthetic actor supplies recovery timing.
import test from 'node:test';
import assert from 'node:assert/strict';
import {commandFor,inputReceipt} from '../src/command-queue.js';
const fighter=()=>({rules:39,mode:'attack',action:'jab',strikeKey:'P',age:0,duration:40,continueAt:40,hit:false,target:1,outside:false});
const opponent=()=>({slot:1,mode:'ready',outside:false});
const acts=['punch','kick','headbutt','kung','smack','fly'];
function runChain(sequence,run){
 const f=fighter(),p=opponent();
 const sent=sequence.map((act,i)=>({act,pressId:i+1,x:i%2?.707:1,z:i%2?.707:0,run}));
 for(let i=0;i<sent.length;i++)assert.equal(commandFor(f,sent[i],i+1,39,p).act,null);
 assert.deepEqual(f.pendingPresses.map(e=>e.command.pressId),sent.map(e=>e.pressId));
 f.age=39;
 const dispatched=[];
 for(let tick=sent.length+1;tick<sent.length+1+sent.length;tick++){
  const c=commandFor(f,{x:1,z:0,run},tick,39,p);
  assert.ok(c.act);
  dispatched.push({act:c.act,pressId:c.pressId,x:c.x,z:c.z,run:c.run});
  // The match authority would own the actual start; this fixture owns only
  // the scheduler and its receipt identity.
  inputReceipt(f,tick,c,'started',null);
 }
 assert.deepEqual(dispatched,sent);
 assert.ok(!f.pendingPresses.length);
 assert.ok(!f.inputReceipts.some(r=>r.status==='canceled'));
}
test('222 action-kick-action and longer deliberate strike sequences retain ordered physical presses',()=>{
 const sequences=[['punch','punch','headbutt','kick'],['punch','punch','punch','kick','punch','kick'],['punch','kick','headbutt','kick']];
 for(const a of acts)for(const b of acts)sequences.push([a,'kick',b],['punch','punch',a,'kick',b],['kick','kick',a,'kick',b]);
 let count=0;
 for(const sequence of sequences)for(const run of [false,true]){runChain(sequence,run);count++;}
 assert.equal(count,222);
});
test('held run stays live while kick waits; guard and contextual lift overrides retain ownership',()=>{
 const f=fighter(),p=opponent();
 commandFor(f,{act:'kick',pressId:1,x:1,run:true},1,39,p);
 const move=commandFor(f,{x:1,z:0,run:true},2,39,p);
 assert.equal(move.x,1);assert.equal(move.run,true);assert.equal(move.act,null);
 commandFor(f,{guard:true},3,39,p);
 assert.equal(f.pendingPresses.length,0);
 assert.ok(f.inputReceipts.some(r=>r.pressId===1&&r.status==='canceled'));
 for(const act of ['slam','drag']){
  const a=fighter();
  for(let i=1;i<=2;i++)commandFor(a,{act:'punch',pressId:i},i,39,p);
  commandFor(a,{act,pressId:3},3,39,p);
  assert.deepEqual(a.pendingPresses.map(e=>e.command.pressId),[3]);
  assert.deepEqual(a.inputReceipts.filter(r=>r.status==='canceled').map(r=>r.pressId),[1,2]);
 }
});

test("a recovery strike dispatches on the exact legal transition tick",()=>{
 const f={...fighter(),mode:"stun",age:22,duration:25,action:null,strikeKey:null};
 const p=opponent();
 assert.equal(commandFor(f,{act:"kick",pressId:1},100,39,p).act,null);
 f.age=23;
 assert.equal(commandFor(f,{},101,39,p).act,null);
 f.age=24;
 const released=commandFor(f,{},102,39,p);
 assert.equal(released.act,"kick");
 assert.equal(released.pressId,1);
 assert.equal(released.pressedAt,100);
 assert.equal(released.continuation,false);
 assert.equal(f.pendingPresses.length,0);
 inputReceipt(f,102,released,"started");
 f.mode="ready";
 assert.equal(commandFor(f,{},103,39,p).act,null);
 assert.equal(f.inputReceipts.filter(r=>r.pressId===1&&r.status==="started").length,1);
});

test('a physical strike instance cannot erase earlier punches or kicks when a different strike follows',()=>{
 for(const mode of ['attack','stun'])for(const waiting of ['punch','kick'])for(const act of ['kung','smack','fly','headbutt','slam','drag']){
  const f={...fighter(),mode,action:'high_punch',actionPressId:1,
    age:mode==='attack'?1:10,duration:mode==='attack'?40:25},p=opponent();
  const contextOverride=['slam','drag'].includes(act),expected=contextOverride?[4]:[2,3,4];
  for(const [i,requested] of [waiting,waiting,act].entries())
    assert.equal(commandFor(f,{act:requested,pressId:i+2,x:1,run:true},i+2,39,p).act,null);
  const label=[mode,waiting,act].join('/');
  assert.deepEqual(f.pendingPresses.map(e=>e.command.pressId),expected,label);
  assert.deepEqual(f.inputReceipts.filter(r=>r.status==='canceled').map(r=>r.pressId),contextOverride?[2,3]:[],label);
  f.age=f.duration-1;
  const dispatched=[];
  for(let i=0;i<expected.length;i++){
   const cmd=commandFor(f,{},10+i,39,p);
   assert.equal(cmd.run,true,label);
   assert.equal(cmd.x,1,label);
   dispatched.push(cmd.pressId);
   inputReceipt(f,10+i,cmd,'started');
  }
  assert.deepEqual(dispatched,expected,label);
  assert.equal(f.pendingPresses.length,0,label);
 }
});
