// tests/local-rope-receipts.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {releaseRopeFollowup,clearRopeFollowup,ropeFollowupCoach as coach} from '../src/local-rope-followup.js';
import {noteLocalReservation,noteLocalTranslation} from '../src/local-reservation-receipt.js';
function fixture(){
 const m={version:39,phase:'live',tick:100,options:{mode:'singles'}};
 const f={slot:0,mode:'ring-in',age:20,duration:28,actionInstance:4,outside:true};
 const p={slot:1,mode:'ready',outside:false};
 const history=[{pressId:1,act:'kick',at:123,status:'dispatched'},{pressId:2,act:'punch',at:124,status:'dispatched'}];
 const events=[];
 const note=(cmd,status,reason)=>{events.push([cmd.pressId,status,reason]);noteLocalReservation(history,cmd,status,reason);};
 const send=(cmd={})=>releaseRopeFollowup(m,f,p,cmd,note);
 const edge={pressId:1,act:'kick',x:1,z:0};
 assert.equal(send(edge).act,null);
 return {m,f,p,history,events,note,send,edge};
}
test('reservation stays queued until the same physical edge dispatches',()=>{
 const {f,history,events,send,edge}=fixture();
 assert.equal(history[0].status,'queued');
 Object.assign(f,{mode:'ready',age:0,actionInstance:5,outside:false});
 assert.deepEqual(send(),edge);
 assert.equal(history[0].status,'dispatched');assert.equal(history[0].at,123);
 assert.equal(send().act,undefined);assert.equal(events.length,2);
});
for(const [name,mutate,status,reason] of [
 ['guard',x=>x.send({guard:true}),'canceled','defense'],
 ['neutral',x=>x.send({neutral:true}),'canceled','ownership'],
 ['pause',x=>clearRopeFollowup(x.m,x.note),'canceled','input-reset'],
 ['contextual grapple',x=>x.send({act:'grapple',pressId:2}),'canceled','replaced'],
 ['target moves',x=>{x.p.outside=true;x.send();},'canceled','target-changed'],
 ['timeout',x=>{x.m.tick=110;x.send();},'expired','crossing-expired'],
 ['interrupted crossing',x=>{x.f.mode='stun';x.send();},'canceled','interrupted'],
 ['match result',x=>{x.m.result={winner:1};x.send();},'canceled','unavailable'],
])test(name+' closes the original local reservation once',()=>{
 const x=fixture();mutate(x);
 assert.equal(x.history[0].status,status);assert.equal(x.history[0].reason,reason);
 assert.equal(x.history[0].authority,undefined);assert.equal(x.history[0].at,123);
 assert.equal(x.events.filter(e=>e[0]===1).length,2);
 clearRopeFollowup(x.m,x.note);assert.equal(x.events.filter(e=>e[0]===1).length,2);
});
test('local callbacks cannot overwrite terminal authority or revive canceled inputs',()=>{
 const history=[{pressId:1,status:'dispatched',authority:{status:'started'}},{pressId:2,status:'canceled'}];
 noteLocalReservation(history,{pressId:1},'queued','rope');
 noteLocalReservation(history,{pressId:2},'dispatched');
 assert.equal(history[0].status,'dispatched');assert.equal(history[1].status,'canceled');
});

// Ordinary physical strike edges are ordered, even across the rope boundary.
// Contextual overrides continue to use the existing single-choice policy.
function chainFixture(seat,entering){
 const m={version:39,phase:'live',tick:100,options:{mode:'singles'}};
 const f={slot:seat,mode:entering?'ring-in':'ring-out',age:20,duration:28,actionInstance:4,outside:entering};
 const p={slot:1-seat,mode:'ready',outside:!entering};
 const history=[],events=[];
 const note=(cmd,status,reason)=>{events.push([cmd.pressId,status,reason]);noteLocalReservation(history,cmd,status,reason);};
 const send=(cmd={})=>releaseRopeFollowup(m,f,p,cmd,note);
 const press=(id,act,modifiers={})=>{
  const cmd={act,pressId:id,...modifiers};
  history.push({pressId:id,act,at:100+id,status:'dispatched'});
  return cmd;
 };
 const advance=()=>{m.tick++;f.age++;};
 const ready=()=>{m.tick=108;Object.assign(f,{mode:'ready',age:0,actionInstance:5,outside:!entering});};
 return {m,f,p,history,events,send,press,advance,ready};
}
for(const seat of [0,1])for(const entering of [true,false]){
 test(`mixed rope strikes retain their original press and modifiers (${seat}/${entering})`,()=>{
  const x=chainFixture(seat,entering);
  const a=x.press(1,'kick',{x:1,z:0,run:true});
  const b=x.press(2,'punch',{x:-1,z:0,run:false});
  assert.equal(x.send(a).act,null);x.advance();
  assert.equal(x.send(b).act,null);
  assert.deepEqual(x.history.map(e=>e.status),['queued','queued']);
  x.ready();
  const c=x.press(3,'kick',{x:0,z:1,run:true});
  assert.deepEqual(x.send(c),a);
  x.advance();x.f.mode='attack';x.f.strikeKey='K';
  assert.deepEqual(x.send(),b);x.advance();
  assert.deepEqual(x.send(),c);x.advance();
  assert.equal(x.send().act,undefined);
  assert.deepEqual(x.events.filter(e=>e[1]==='dispatched').map(e=>e[0]),[1,2,3]);
  assert.deepEqual(x.history.map(e=>[e.pressId,e.status,e.at]),[[1,'dispatched',101],[2,'dispatched',102],[3,'dispatched',103]]);
 });
}
for(const stop of ['guard','neutral','pause','floor','posture','grapple'])test('rope strike tail cancels on '+stop,()=>{
 const x=chainFixture(0,true),a=x.press(1,'punch'),b=x.press(2,'kick');
 x.send(a);x.advance();x.send(b);x.ready();
 assert.deepEqual(x.send(),a);x.advance();x.f.mode='attack';
 let expected;
 switch(stop){
  case 'guard': expected='defense';x.send({guard:true});break;
  case 'neutral': expected='ownership';x.send({neutral:true});break;
  case 'pause': expected='input-reset';clearRopeFollowup(x.m);break;
  case 'floor': expected='target-changed';x.p.outside=true;x.send();break;
  case 'posture': expected='target-changed';x.p.mode='down';x.send();break;
  case 'grapple': expected='replaced';{const c=x.press(3,'grapple');assert.deepEqual(x.send(c),c);}break;
 }
 assert.equal(x.history[1].status,'canceled');assert.equal(x.history[1].reason,expected);
 assert.equal(x.send().act,undefined);
 assert.equal(x.events.filter(e=>e[0]===2&&e[1]==='canceled').length,1);
});
test('ten deliberate rope strikes dispatch once and in order',()=>{
 const x=chainFixture(1,true);x.f.age=18;
 const sent=[];
 for(let i=1;i<=10;i++){
  const cmd=x.press(i,i%2?'punch':'kick',{x:i%2?1:-1,run:!!(i%2)});sent.push(cmd);
  assert.equal(x.send(cmd).act,null);x.advance();
 }
 x.f.mode='ready';x.f.age=0;x.f.actionInstance=5;x.f.outside=false;
 const received=[];
 for(let i=0;i<10;i++){
  received.push(x.send());x.advance();x.f.mode='attack';
 }
 assert.deepEqual(received,sent);
 assert.equal(x.send().act,undefined);
 assert.deepEqual(x.events.filter(e=>e[1]==='dispatched').map(e=>e[0]),sent.map(e=>e.pressId));
});
test('a retransmitted reserved press cannot replace itself or duplicate a queued strike',()=>{
 const x=chainFixture(1,false),a=x.press(1,'punch'),b=x.press(2,'kick');
 x.send(a);x.advance();x.send(a);x.advance();x.send(b);x.advance();x.send(b);x.ready();
 assert.deepEqual(x.send(),a);x.advance();x.f.mode='attack';assert.deepEqual(x.send(),b);
 x.advance();assert.equal(x.send().act,undefined);
 assert.deepEqual(x.events.filter(e=>e[1]==='queued').map(e=>e[0]),[1,2]);
 assert.deepEqual(x.events.filter(e=>e[1]==='dispatched').map(e=>e[0]),[1,2]);
});
test('rope queue overflow rejects locally without delivering a newer ID before its predecessors',()=>{
 const x=chainFixture(0,true),commands=[];
 // Stress the wrapper beyond its normal one-physical-edge-per-tick caller.
 for(let id=1;id<=11;id++){
  const cmd=x.press(id,id%2?'punch':'kick');commands.push(cmd);
  assert.equal(x.send(cmd).act,null);
 }
 assert.deepEqual(x.history.map(e=>e.status),[...Array(10).fill('queued'),'rejected']);
 assert.equal(x.history[10].reason,'queue-full');
 assert.equal(x.history[10].authority,undefined);
 assert.equal(x.send(commands[10]).act,null);
 assert.equal(x.events.filter(e=>e[0]===11&&e[1]==='rejected').length,1);
 x.ready();
 for(const cmd of commands.slice(0,10)){
  assert.deepEqual(x.send(),cmd);x.advance();x.f.mode='attack';
 }
 assert.equal(x.send().act,undefined);
 const fresh=x.press(12,'kick');assert.deepEqual(x.send(fresh),fresh);
 assert.deepEqual(x.events.filter(e=>e[1]==='dispatched').map(e=>e[0]),commands.slice(0,10).map(e=>e.pressId));
});
test('a local rejection cannot override terminal authority or revive a closed press',()=>{
 const log=[{pressId:1,status:'dispatched',authority:{status:'started'}},{pressId:2,status:'canceled'},{pressId:3,status:'dispatched'}];
 for(const pressId of [1,2,3])noteLocalReservation(log,{pressId},'rejected','queue-full');
 assert.deepEqual(log.map(e=>[e.status,e.reason]),[['dispatched',undefined],['canceled',undefined],['rejected','queue-full']]);
 noteLocalReservation(log,{pressId:3},'queued','rope-crossing');
 assert.equal(log[2].status,'rejected');
});

// Headbutt is an existing explicit ordinary authority strike, not a contextual override.
for(const seat of [0,1])for(const entering of [true,false])for(const boundary of ['crossing','first-ready','draining']){
 test(`P-K-H-K preserves original strike order across ${boundary} (${seat}/${entering})`,()=>{
  const x=chainFixture(seat,entering);
  const commands=['punch','kick','headbutt','kick'].map((act,i)=>x.press(i+1,act,{x:i%2?1:-1,z:0,run:i===1}));
  assert.equal(x.send(commands[0]).act,null);x.advance();
  assert.equal(x.send(commands[1]).act,null);x.advance();
  if(boundary==='crossing'){assert.equal(x.send(commands[2]).act,null);x.advance();}
  x.ready();
  assert.deepEqual(x.send(boundary==='first-ready'?commands[2]:boundary==='crossing'?commands[3]:{}),commands[0]);
  x.advance();x.f.mode='attack';
  assert.deepEqual(x.send(boundary==='draining'?commands[2]:boundary==='first-ready'?commands[3]:{}),commands[1]);
  x.advance();
  assert.deepEqual(x.send(boundary==='draining'?commands[3]:{}),commands[2]);
  x.advance();assert.deepEqual(x.send(),commands[3]);
  x.advance();assert.equal(x.send().act,undefined);
  assert.deepEqual(x.events.filter(e=>e[1]==='queued').map(e=>e[0]),[1,2,3,4]);
  assert.deepEqual(x.events.filter(e=>e[1]==='dispatched').map(e=>e[0]),[1,2,3,4]);
  assert.ok(x.history.every(e=>e.status==='dispatched'&&!e.reason&&!e.authority));
 });
}
for(const entering of [true,false])test(`a late headbutt may lead an ordinary rope chain (${entering})`,()=>{
 const x=chainFixture(0,entering),a=x.press(1,'headbutt'),b=x.press(2,'kick');
 assert.equal(x.send(a).act,null);x.advance();assert.equal(x.send(b).act,null);x.ready();
 assert.deepEqual(x.send(),a);x.advance();x.f.mode='attack';assert.deepEqual(x.send(),b);
 assert.deepEqual(x.events.filter(e=>e[1]==='dispatched').map(e=>e[0]),[1,2]);
});
test('a new contextual grapple still cancels a reserved headbutt tail',()=>{
 const x=chainFixture(1,true),a=x.press(1,'punch'),b=x.press(2,'headbutt'),c=x.press(3,'grapple');
 x.send(a);x.advance();x.send(b);x.advance();assert.equal(x.send(c).act,null);
 assert.deepEqual(x.history.map(e=>[e.status,e.reason]),[['canceled','replaced'],['canceled','replaced'],['queued','rope-crossing']]);
 x.ready();assert.deepEqual(x.send(),c);assert.equal(x.send().act,undefined);
});

// Reserve an attack for its original target posture, not for the posture
// that happens to be present at the first legal dispatch tick.
for(const seat of [0,1])for(const entering of [true,false])for(const boundary of ['crossing','first-ready'])
 test(`standing rope tail cancels on target fall (${seat}/${entering}/${boundary})`,()=>{
  const x=chainFixture(seat,entering),a=x.press(1,'punch'),b=x.press(2,'kick');
  assert.equal(x.send(a).act,null);x.advance();assert.equal(x.send(b).act,null);x.advance();
  if(boundary==='first-ready')x.ready();
  x.p.mode='down';
  assert.equal(x.send().act,undefined);
  assert.deepEqual(x.history.map(e=>[e.status,e.reason]),[['canceled','target-changed'],['canceled','target-changed']]);
  x.p.mode='ready';x.ready();assert.equal(x.send().act,undefined);
  const fresh=x.press(3,'kick');assert.deepEqual(x.send(fresh),fresh);
  assert.deepEqual(x.events.filter(e=>e[1]==='dispatched'),[]);
 });
for(const seat of [0,1])for(const entering of [true,false])
 test(`fresh first-ready ground input is not blocked by old standing reservation (${seat}/${entering})`,()=>{
  const x=chainFixture(seat,entering),old=x.press(1,'kick');
  x.send(old);x.ready();x.p.mode='down';
  const fresh=x.press(2,'punch');assert.deepEqual(x.send(fresh),fresh);
  assert.deepEqual(x.history.map(e=>[e.status,e.reason]),[['canceled','target-changed'],['dispatched',undefined]]);
  assert.equal(x.send().act,undefined);
 });
for(const entering of [true,false])
 test(`a deliberately grounded target reservation cannot become a standing strike (${entering})`,()=>{
  const x=chainFixture(0,entering),a=x.press(1,'kick');x.p.mode='down';
  assert.equal(x.send(a).act,null);x.ready();x.p.mode='ready';
  assert.equal(x.send().act,undefined);
  assert.deepEqual(x.history.map(e=>[e.status,e.reason]),[['canceled','target-changed']]);
 });
for(const entering of [true,false])
 test(`unchanged grounded target retains original deliberate edge (${entering})`,()=>{
  const x=chainFixture(0,entering),a=x.press(1,'kick');x.p.mode='down';
  assert.equal(x.send(a).act,null);x.ready();assert.deepEqual(x.send(),a);
  assert.equal(x.send().act,undefined);assert.equal(x.history[0].status,'dispatched');
 });

for(const seat of [0,1])for(const entering of [true,false])for(const [act,label] of [['punch','Punch'],['kick','Kick'],['headbutt','Headbutt'],['grapple','Grab']]){
 test(`coach names the reserved ${act} (${seat}/${entering})`,()=>{
  const m={version:39,phase:'live',tick:100,options:{mode:'singles'}};
  const f={slot:seat,mode:entering?'ring-in':'ring-out',age:20,duration:28,actionInstance:4,outside:entering};
  const p={slot:1-seat,mode:'ready',outside:!entering};
  assert.equal(coach(m,f),null);
  assert.equal(releaseRopeFollowup(m,f,p,{act,pressId:1}).act,null);
  const message=label+' queued after the ropes · Guard cancels';
  assert.equal(coach(m,f),message);
  assert.equal(coach(m,p),null);
  Object.assign(f,{mode:'ready',age:0,actionInstance:5,outside:!entering});
  assert.deepEqual(releaseRopeFollowup(m,f,p,{}),{act,pressId:1});
  assert.equal(coach(m,f),null);
 });
}
for(const stop of ['guard','neutral','reset'])test(`coach clears on ${stop}`,()=>{
 const m={version:39,phase:'live',tick:100,options:{mode:'singles'}};
 const f={slot:0,mode:'ring-in',age:20,duration:28,actionInstance:4,outside:true};
 const p={slot:1,mode:'ready',outside:false};
 releaseRopeFollowup(m,f,p,{act:'punch',pressId:1});
 assert.equal(coach(m,f),'Punch queued after the ropes · Guard cancels');
 if(stop==='reset')clearRopeFollowup(m);else releaseRopeFollowup(m,f,p,{[stop]:true});
 assert.equal(coach(m,f),null);
});
test('coach advances to the next reserved edge without claiming the dispatched strike',()=>{
 const m={version:39,phase:'live',tick:100,options:{mode:'singles'}};
 const f={slot:0,mode:'ring-in',age:20,duration:28,actionInstance:4,outside:true};
 const p={slot:1,mode:'ready',outside:false};
 const punch={act:'punch',pressId:1},headbutt={act:'headbutt',pressId:2};
 releaseRopeFollowup(m,f,p,punch);m.tick++;f.age++;
 releaseRopeFollowup(m,f,p,headbutt);
 assert.equal(coach(m,f),'Punch queued after the ropes · Guard cancels');
 Object.assign(f,{mode:'ready',age:0,actionInstance:5,outside:false});m.tick=108;
 assert.deepEqual(releaseRopeFollowup(m,f,p,{}),punch);
 f.mode='attack';m.tick++;
 assert.equal(coach(m,f),'Headbutt queued after the ropes · Guard cancels');
 assert.deepEqual(releaseRopeFollowup(m,f,p,{}),headbutt);
 assert.equal(coach(m,f),null);
});

// Translation attribution follows the admitted rope command, not the next
// physical edge sampled while that command was held. The translator here is
// a controlled boundary double: the actual assisted-motion route is not run.
for(const seat of [0,1])for(const entering of [true,false])for(const fresh of [false,true]){
 test(`translation attribution follows the released edge (${seat}/${entering}/${fresh})`,()=>{
  const x=chainFixture(seat,entering);
  const old=x.press(1,'kick',{x:1,z:0,run:true});
  assert.equal(x.send(old).act,null);x.ready();
  const physical=fresh?x.press(2,'punch'):{};
  const admitted=x.send(physical);
  assert.deepEqual(admitted,old);
  const translated={...admitted,act:'kung'};
  noteLocalTranslation(x.history,admitted,translated);
  assert.equal(x.history[0].sentAct,'kung');
  assert.equal(x.history[0].act,'kick');
  if(fresh){
   assert.equal(x.history[1].status,'queued');
   assert.equal(x.history[1].sentAct,undefined);
   x.advance();x.f.mode='attack';
   const next=x.send();assert.deepEqual(next,physical);
   noteLocalTranslation(x.history,next,next);
   assert.equal(x.history[1].sentAct,undefined);
  }
 });
}
test('translation cannot mark a different physical edge or a terminal receipt',()=>{
 const history=[{pressId:1,act:'kick',status:'dispatched'},{pressId:2,act:'punch',status:'dispatched'},
  {pressId:3,act:'punch',status:'dispatched',authority:{status:'started'}},{pressId:4,act:'kick',status:'canceled'}];
 noteLocalTranslation(history,{pressId:1,act:'kick'},{pressId:2,act:'smack'});
 noteLocalTranslation(history,{pressId:3,act:'punch'},{pressId:3,act:'smack'});
 noteLocalTranslation(history,{pressId:4,act:'kick'},{pressId:4,act:'kung'});
 assert.ok(history.every(row=>row.sentAct===undefined));
});
test('ordinary direct translation retains the original edge identity',()=>{
 const history=[{pressId:1,act:'punch',status:'dispatched'}];
 noteLocalTranslation(history,{pressId:1,act:'punch'},{pressId:1,act:'smack'});
 assert.deepEqual(history,[{pressId:1,act:'punch',status:'dispatched',sentAct:'smack'}]);
});
