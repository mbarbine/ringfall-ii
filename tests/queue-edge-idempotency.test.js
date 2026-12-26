// tests/queue-edge-idempotency.test.js
// Exact queue and target selector, staged actor timing (not actual match starts).
import test from 'node:test';
import assert from 'node:assert/strict';
import {commandFor,inputReceipt} from '../src/command-queue.js';
import {selectTarget} from '../src/intent-model.js';
const terminal=new Set(['started','rejected','canceled','expired']);
const acts=['punch','kick','headbutt','kung','smack','fly'];
const directions=[[0,0],[1,0],[-1,0],[0,1],[0,-1],[.707,.707],[-.707,.707],[.707,-.707],[-.707,-.707]];
function fixture(seat,mode='attack'){
  const f={slot:seat,id:'owner',rules:39,mode,action:'jab',strikeKey:'P',age:0,duration:40,continueAt:40,hit:false,target:1-seat,outside:false,x:0,z:0,angle:0,claspAt:1,gripReadyAt:40};
  if(mode==='stun')Object.assign(f,{age:25,action:null,strikeKey:null});
  const p={slot:1-seat,id:'rival',mode:mode==='grip'?'held':'ready',target:seat,outside:false,x:0,z:1,angle:Math.PI};
  const m={version:39,tick:0,options:{mode:'singles'},players:seat?[p,f]:[f,p]};
  const send=(tick,cmd={},opts={})=>{m.tick=tick;return commandFor(f,cmd,tick,39,selectTarget(m,f,cmd),false,opts.prepare,false,false,!!opts.standingReply);};
  const close=(tick,cmd)=>inputReceipt(f,tick,cmd,'started'); // scheduler fixture only
  const finish=()=>{f.age=f.duration-1;};
  const rows=id=>(f.inputReceipts??[]).filter(r=>r.pressId===id&&terminal.has(r.status));
  return {f,p,m,send,close,finish,rows};
}
// A retransmission of an already completed defense must never cancel a newer accepted strike.
for(const seat of [0,1])for(const mode of ['attack','stun','grip'])for(const defense of ['dodge','jump','corner','action','prop'])for(const act of ['punch','kick']){
  test(`seat ${seat} ${mode}: old ${defense} cannot cancel newer ${act}`,()=>{
    const q=fixture(seat,mode);const {f,send,close,finish,rows}=q;
    const old=send(1,{act:defense,pressId:1});assert.equal(old.act,defense);close(1,old);
    assert.equal(send(2,{act,pressId:2,x:1,z:0,run:true}).act,null);
    assert.deepEqual(f.pendingPresses.map(e=>e.command.pressId),[2]);
    const before=f.inputReceiptSeq;
    const duplicate=send(3,{act:defense,pressId:1});assert.equal(duplicate.act,null);
    assert.equal(f.inputReceiptSeq,before);assert.deepEqual(f.pendingPresses.map(e=>e.command.pressId),[2]);
    finish();const next=send(40,{});assert.equal(next.pressId,2);assert.equal(next.act,act);assert.equal(next.run,true);assert.equal(next.pressedAt,2);
    close(40,next);assert.equal(rows(2).length,1);assert.equal(rows(2)[0].status,'started');
  });
}
// A duplicate ordinary strike must not add latency to a legal release or retarget a queued command.
for(const seat of [0,1])for(const mode of ['attack','stun','grip'])for(const act of acts)for(const [x,z] of directions){
  test(`seat ${seat} ${mode}: duplicate ${act} at release ${x}/${z}`,()=>{
    const {f,send,close,finish,rows}=fixture(seat,mode);
    // Keep inside strike gates closed during capture for this grip fixture.
    if(mode==='grip')f.claspAt=20;
    const first={act,pressId:1,x,z,run:true,guard:false};
    assert.equal(send(1,first).act,null);assert.equal(f.pendingPresses.length,1);
    finish();const before=f.inputReceiptSeq;
    let prepares=0;const c=send(40,{...first,x:-x,z:-z,run:false},{prepare:cmd=>{prepares++;return cmd;}});
    assert.equal(c.act,act);assert.equal(c.pressId,1);assert.equal(c.pressedAt,1);assert.equal(c.x,x);assert.equal(c.z,z);assert.equal(c.run,true);
    assert.equal(prepares,0,'duplicate must not re-enter contextual preparation');
    assert.equal(f.inputReceiptSeq,before);close(40,c);assert.equal(rows(1).length,1);
    f.mode='ready';assert.equal(send(41,first).act,null);assert.equal(rows(1).length,1);
  });
}
// Null is a real selector result when all rivals are eliminated or in rope transit.
for(const seat of [0,1])for(const mode of ['attack','stun','grip'])for(const invalid of ['eliminated','over-rope','apron','climb-in','spilling','ropehang'])for(const trigger of ['idle','duplicate']){
  test(`seat ${seat} ${mode}: ${invalid} closes target-bound tail on ${trigger}`,()=>{
    const {f,p,send,close,finish,rows}=fixture(seat,mode);
    if(mode==='grip')f.claspAt=20;
    const first={act:'punch',pressId:1};assert.equal(send(1,first).act,null);
    const second={act:'kick',pressId:2};assert.equal(send(2,second).act,null);
    assert.deepEqual(f.pendingPresses.map(e=>e.command.pressId),[1,2]);
    if(invalid==='eliminated')p.eliminated=true;else p.mode=invalid;
    finish();const c=send(40,trigger==='duplicate'?second:{});
    assert.equal(c.act,null);assert.equal(f.pendingPresses.length,0);
    for(const id of [1,2])assert.deepEqual(rows(id).map(r=>[r.status,r.reason]),[['canceled','target-changed']]);
    p.eliminated=false;p.mode='ready';f.mode='ready';assert.equal(send(41,{}).act,null);
    const fresh=send(42,{act:'kick',pressId:3});assert.equal(fresh.pressId,3);assert.equal(fresh.act,'kick');close(42,fresh);
    assert.equal(rows(3).length,1);
  });
}
// An expired head cannot occupy the limited queue, inflate the new deadline or set a grip gate.
for(const seat of [0,1])for(const mode of ['attack','stun','grip'])for(const act of ['punch','kick']){
  test(`seat ${seat} ${mode}: expired entries free capacity before new ${act}`,()=>{
    const {f,send,close,finish,rows}=fixture(seat,mode);
    if(mode==='grip')f.claspAt=20;
    const limit=mode==='attack'?9:10;
    for(let id=1;id<=limit;id++)assert.equal(send(id,{act:id%2?'punch':'kick',pressId:id}).act,null);
    assert.equal(f.pendingPresses.length,limit);
    // Stage a tick at which every real queued deadline has elapsed, while recovery is blocked.
    const now=Math.max(...f.pendingPresses.map(e=>e.deadline))+1;
    // A pending grip commitment is an existing authored release barrier.
    if(mode==='grip')f.commit={act:'slam'};
    assert.equal(send(now,{act,pressId:limit+1}).act,null);
    assert.deepEqual(f.pendingPresses.map(e=>e.command.pressId),[limit+1]);
    const entry=f.pendingPresses[0];assert.equal(entry.deadline,now+(mode==='attack'?40:mode==='stun'?15:0)+48+12);
    assert.equal(rows(limit+1).length,0);
    if(mode==='grip')delete f.commit;
    finish();const c=send(now+1,{});assert.equal(c.pressId,limit+1);assert.equal(c.act,act);close(now+1,c);
    assert.equal(rows(limit+1).length,1);
  });
}
// Genuine new defense and neutral still close a tail. No relaxation of contextual ownership.
for(const seat of [0,1])for(const mode of ['attack','stun','grip'])for(const [cmd,reason] of [[{act:'dodge',pressId:3},'defense'],[{guard:true},'defense'],[{neutral:true},'ownership']]){
  test(`seat ${seat} ${mode}: fresh ${reason} closes each queued physical edge`,()=>{
    const {f,send,rows}=fixture(seat,mode);if(mode==='grip')f.claspAt=20;
    send(1,{act:'punch',pressId:1});send(2,{act:'kick',pressId:2});assert.equal(f.pendingPresses.length,2);
    send(3,cmd);assert.equal(f.pendingPresses.length,0);for(const id of [1,2])assert.deepEqual(rows(id).map(r=>[r.status,r.reason]),[['canceled',reason]]);
  });
}
for(const seat of [0,1])test(`seat ${seat}: null target does not refuse a new untargeted ready strike`,()=>{
  const {f,p,send}=fixture(seat,'ready');p.eliminated=true;
  const c=send(1,{act:'punch',pressId:1});assert.equal(c.act,'punch');assert.equal(c.pressId,1);assert.equal(f.pendingPresses.length,0);
});
// Staged specialized owners: a delayed old defense must not erase a valid
// booked edge just because it is outside the ordinary pendingPresses FIFO.
const reservationOwners=[
 ['buffer','attack',(f,c)=>{f.buffer=c;},f=>f.buffer],
 ['commit','grip',(f,c)=>{f.commit=c;},f=>f.commit],
 ['inside-next','grip',(f,c)=>{f.inside={next:c};},f=>f.inside?.next],
 ['rear-release','grip',(f,c)=>{f.turnStart={release:c};},f=>f.turnStart?.release],
 ['carry-release','carrier',(f,c)=>{f.rack={press:c};},f=>f.rack?.press],
 ['mat-press','mat',(f,c)=>{f.matPlay={press:c};},f=>f.matPlay?.press],
 ['mat-free-strike','mat',(f,c)=>{f.matPlay={freeStrike:{press:c}};},f=>f.matPlay?.freeStrike?.press],
 ['ground','down',(f,c)=>{f.groundPress=c;},f=>f.groundPress],
 ['ride','mat',(f,c)=>{f.rideInputs=[c];},f=>f.rideInputs?.[0]],
 ['after-throw','throw',(f,c)=>{f.afterThrow={cmd:c};},f=>f.afterThrow?.cmd],
 ['tie-queue','grip',(f,c)=>{f.tieQueue=c;},f=>f.tieQueue],
 ['tie-finish','grip',(f,c)=>{f.tieFinish=c;},f=>f.tieFinish],
 ['wire','stun',(f,c)=>{f.wirePress=c;},f=>f.wirePress],
 ['return','stun',(f,c)=>{f.returnPress=c;},f=>f.returnPress],
 ['weave','dodge',(f,c)=>{f.weaveReply=c;},f=>f.weaveReply],
 ['surge-origin','rush',(f,c)=>{f.surge={origin:c,phase:'approach'};},f=>f.surge?.origin],
 ['surge-leap','rush',(f,c)=>{f.surge={leap:c,phase:'landing'};},f=>f.surge?.leap]
];
for(const seat of [0,1])for(const [name,mode,book,read] of reservationOwners)test(`seat ${seat}: retransmitted defense preserves ${name} until neutral`,()=>{
  const {f,send,rows}=fixture(seat,mode);
  const old={act:'dodge',pressId:1,pressedAt:1},reserved={act:'kick',pressId:2,pressedAt:2};
  inputReceipt(f,1,old,'started');f.lastInputPressId=f.pressSerial=2;book(f,reserved);inputReceipt(f,2,reserved,'queued');
  const before=f.inputReceiptSeq;
  assert.equal(send(3,old).act,null);assert.equal(read(f),reserved);assert.equal(f.inputReceiptSeq,before);assert.equal(rows(2).length,0);
  send(4,{neutral:true});assert.ok(read(f)==null);assert.deepEqual(rows(2).map(r=>[r.status,r.reason]),[['canceled','ownership']]);
});
const mixed=[['punch','kick','punch','kick'],['punch','kick','headbutt','kick'],['punch','punch','punch','kick','punch','kick'],['punch','headbutt','kick']];
for(const seat of [0,1])for(const sequence of mixed)for(const [x,z] of directions)test(`seat ${seat}: staged release ticks retain ${sequence.join('-')} ${x}/${z} during repeated delivery`,()=>{
  const {f,send,finish,close}=fixture(seat);
  const commands=sequence.map((act,i)=>({act,pressId:i+1,x,z,run:true}));
  for(const [i,cmd] of commands.entries())assert.equal(send(i+1,cmd).act,null);
  const released=[];
  for(let i=0;i<commands.length;i++){
    finish();const tick=sequence.length+i+1;
    const c=send(tick,commands.at(-1));assert.equal(c.act,commands[i].act);assert.equal(c.pressId,i+1);assert.equal(c.pressedAt,i+1);
    assert.deepEqual([c.x,c.z,c.run],[x,z,true]);released.push(c.pressId);close(tick,c);
  }
  assert.deepEqual(released,commands.map(c=>c.pressId));assert.equal(f.pendingPresses.length,0);
});
