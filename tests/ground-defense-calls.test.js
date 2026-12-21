// tests/ground-defense-calls.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,step,enableOpenRulesExhibition,stepOpenRulesExhibition} from '../src/simulation.js';
import {groundDefenseCalls} from '../src/ground-defense-calls.js';
import {actions} from '../src/mat-exchange.js';
import {callChoices,attachCalls} from '../src/call-pad.js';
import {guidance} from '../src/controls.js';
import {callPanel} from './call-pad-fixture.js';

function fixture(seat,open=false){
 const m=createMatch({rules:39,mode:'singles',ids:['chad','dale'],closeStart:true,seed:8801});
 if(open)enableOpenRulesExhibition(m);
 const actor=m.players[seat],target=m.players[1-seat];
 Object.assign(actor,{x:0,z:-1.35,angle:0,stamina:100});
 Object.assign(target,{x:0,z:.55,angle:0,mode:'down',age:30,duration:150,landed:true,stamina:100});
 const play=(command={},defense={})=>(open?stepOpenRulesExhibition:step)(m,seat?[defense,command]:[command,defense]);
 return {m,actor,target,play};
}
const commands={elbow_drop:{act:'punch'},leg_drop:{act:'kick'},head_plunge:{act:'kick',guard:true},
 senton:{act:'fly'},mount:{act:'punch',guard:true},hair_drag:{act:'grapple'},pull_out:{act:'grapple'}};
function exchange(seat,id='mount',open=false){
 const x=fixture(seat,open),{actor,target,play}=x;
 if(id==='pull_out'){
  Object.assign(actor,{x:-6.18,z:0,angle:Math.PI/2,outside:true});
  Object.assign(target,{x:-5.43,z:0,angle:-Math.PI/2,outside:false});
 }
 play(commands[id]);
 assert.equal(actor.action,id);assert.equal(actor.mode,'mat');assert.equal(target.mode,'grounded');
 const at=(age,defense={})=>{
  while(actor.age<age&&actor.mode==='mat'&&x.m.tick<250)play({},defense);
  assert.equal(actor.mode,'mat');assert.equal(actor.age,age);
 };
 const choose=name=>groundDefenseCalls(x.m,target).find(option=>option.name===name);
 return {...x,at,choose};
}
for(const seat of [0,1])test('modern grounded calls surface legal roll and remove it when stale on seat '+seat,()=>{
 const {m,actor,target,play}=fixture(seat);
 play({act:'punch'});
 assert.equal(actor.mode,'mat');assert.equal(target.mode,'grounded');
 const choices=groundDefenseCalls(m,target);
 assert.ok(choices.some(x=>x.name==='Roll away'&&x.command.act==='kick'));
 const panel=callPanel(true),input={aim:{guard:false},keys:{}},paint=attachCalls(panel,input);
 const tip=guidance(m,target,input.keys);
 assert.equal(paint(m,target,actor,tip,null,false,false),true);
 assert.equal(panel.hidden,false);assert.ok(panel.hasAttribute('data-live-context'));
 const roll=panel.buttons.findIndex(b=>b.textContent==='Roll away');
 const command=input.resolveCall('call'+(roll+1));assert.equal(command.act,'kick');
 play({},command);
 assert.ok(target.matPlay?.evade||target.mode==='down');
 assert.equal(groundDefenseCalls(m,target).some(x=>x.name==='Roll away'),false);
 paint(m,target,actor,guidance(m,target,input.keys),null,true,false);
 assert.equal(panel.hidden,true);assert.equal(panel.hasAttribute('data-live-context'),false);
 assert.equal(input.resolveCall('call'+(roll+1)),undefined);
});
test('grounded calls refuse broken pair, results and active lock',()=>{
 const {m,actor,target,play}=fixture(0);play({act:'punch'});
 assert.ok(groundDefenseCalls(m,target).length);
 for(const patch of [{result:{}},{pin:{}},{lock:{}},{intermission:true}]){
  const copy={...m,...patch};assert.deepEqual(groundDefenseCalls(copy,target),[]);
 }
 actor.target=actor.slot;assert.deepEqual(groundDefenseCalls(m,target),[]);
});
test('normal mat shortcuts retain native commands and become a live context without changing state',()=>{
 const {m,actor,target}=fixture(0),keys={};
 const tip=guidance(m,actor,keys),before=JSON.stringify(m);
 assert.deepEqual(callChoices(m,actor,target,tip,false,null).map(x=>x.name),['Elbow drop','Leg drop','Head plunge','Mount']);
 const panel=callPanel(true),input={aim:{guard:false},keys},paint=attachCalls(panel,input);
 assert.equal(paint(m,actor,target,tip,null,false,false),true);
 assert.ok(panel.hasAttribute('data-live-context'));
 assert.equal(input.resolveCall('call1').act,'punch');
 assert.equal(JSON.stringify(m),before);
});

for(const seat of [0,1]){
 test('grounded drop calls respect the last clearing roll and real contact on seat '+seat,()=>{
  for(const id of ['elbow_drop','leg_drop','head_plunge','senton','mount']){
   const {m,actor,target,play,at,choose}=exchange(seat,id);
   at(actions[id].contact-7);
   target.stamina=4;assert.equal(choose('Roll away'),undefined,id+' requires a roll reserve');
   const hp=target.hp;target.stamina=5;
   const roll=choose('Roll away');assert.ok(roll,id);
   play({},roll.command);
   assert.equal(target.stamina,0,id+' charges one roll');
   assert.deepEqual(groundDefenseCalls(m,target),[],id+' cannot roll twice');
   while(actor.mode==='mat'&&actor.age<actions[id].contact)play();
   assert.equal(target.hp,hp,id+' no damage after clear roll');
   assert.equal(m.events.find(e=>e.mat&&e.move===id&&e.outcome)?.outcome,'evade',id);
   const late=exchange(seat,id);late.at(actions[id].contact-6);
   assert.equal(late.choose('Roll away'),undefined,id+' does not promise a too-late roll');
  }
 });
 test('drag and apron grips expose an affordable pre-contact escape on seat '+seat,()=>{
  for(const id of ['hair_drag','pull_out']){
   const {m,actor,target,play,at,choose}=exchange(seat,id);
   at(actions[id].contact-5);
   target.stamina=4;assert.equal(choose('Slip free'),undefined,id+' requires stamina');
   target.stamina=5;
   const slip=choose('Slip free');assert.equal(slip?.command.act,'dodge',id);
   const hp=target.hp;play({},slip.command);
   assert.equal(actor.mode,'stun',id);assert.equal(target.mode,'down',id);
   assert.equal(target.hp,hp,id);assert.equal(target.stamina,0,id);
   assert.equal(m.events.filter(e=>e.type==='escape'&&e.mat).length,1,id);
   assert.deepEqual(groundDefenseCalls(m,target),[]);
   const late=exchange(seat,id);late.at(actions[id].contact-4);
   assert.equal(late.choose('Slip free'),undefined,id+' contact window closed');
  }
 });
 test('hair grip break needs the authored window but no additional stamina on seat '+seat,()=>{
  const {m,actor,target,play,at,choose}=exchange(seat,'hair_drag');
  at(actions.hair_drag.contact);
  target.stamina=0;
  const escape=choose('Break grip');assert.equal(escape?.command.act,'grapple');
  play({},escape.command);
  assert.equal(actor.mode,'stun');assert.equal(target.mode,'down');assert.equal(target.stamina,0);
  assert.equal(m.events.filter(e=>e.type==='escape'&&e.mat).length,1);
  const late=exchange(seat,'hair_drag');late.at(45);assert.equal(late.choose('Break grip'),undefined);
 });
 test('ordinary mounted escape and bridge use the live beat and stamina on seat '+seat,()=>{
  const {m,actor,target,play,at,choose}=exchange(seat);
  at(25);target.stamina=5;assert.equal(choose('Kick off'),undefined);
  target.stamina=6;const kick=choose('Kick off');assert.equal(kick?.command.act,'kick');
  const hp=target.hp;play({},kick.command);
  assert.equal(actor.mode,'stun');assert.equal(target.mode,'down');
  assert.equal(target.hp,hp);assert.equal(target.stamina,0);
  assert.equal(m.events.filter(e=>e.type==='escape'&&e.mat).length,1);
  const danger=exchange(seat);danger.at(34);assert.equal(danger.choose('Kick off'),undefined);
  const bridge=exchange(seat);bridge.at(25,{guard:true});
  bridge.target.stamina=8;assert.equal(bridge.choose('Bridge out'),undefined);
  bridge.target.stamina=9;const call=bridge.choose('Bridge out');assert.equal(call?.command.guard,true);
  bridge.play({},call.command);assert.ok(bridge.target.matPlay.bridge);assert.equal(bridge.target.stamina,0);
  assert.deepEqual(groundDefenseCalls(bridge.m,bridge.target),[]);
  for(let i=0;i<27;i++)bridge.play();
  assert.equal(bridge.actor.mode,'stun');assert.equal(bridge.target.mode,'ready');
  assert.equal(bridge.m.events.filter(e=>e.move==='bridge_escape').length,1);
  const expired=exchange(seat);expired.at(25,{guard:true});expired.at(40);
  assert.equal(expired.choose('Bridge out'),undefined);
 });
 test('open mount escape, hold and blocked-strike reversal remain distinct on seat '+seat,()=>{
  for(const hold of [false,true]){
   const {m,actor,target,play,at,choose}=exchange(seat,'mount',true);at(26);
   if(hold)play({act:'grapple'});
   assert.equal(!!actor.matPlay.freeHold,hold);
   target.stamina=5;assert.equal(choose('Escape mount'),undefined);assert.equal(choose('Dodge free'),undefined);
   target.stamina=6;const call=choose(hold?'Dodge free':'Escape mount');assert.ok(call);
   play({},call.command);assert.equal(actor.mode,'stun');assert.equal(target.mode,'down');assert.equal(target.stamina,0);
   assert.equal(m.events.filter(e=>e.type==='escape'&&e.mat).length,1);
  }
  const x=exchange(seat,'mount',true);x.at(26);
  assert.equal(x.choose('Reverse mount'),undefined,'pounce is not a strike reversal');
  x.play({act:'punch'},{guard:true});
  assert.ok(x.choose('Escape mount'),'early strike still leaves an escape');
  x.play({},{guard:true});
  assert.equal(x.choose('Escape mount'),undefined,'last four strike ticks cannot escape');
  while(!x.actor.matPlay.freeCount)x.play({},{guard:true});
  assert.equal(x.choose('Reverse mount'),undefined,'fresh contact is too early');
  x.play({},{guard:true});x.play({},{guard:true});
  x.target.stamina=8;assert.equal(x.choose('Reverse mount'),undefined);
  x.target.stamina=9;
  const reverse=x.choose('Reverse mount');assert.equal(reverse?.command.guard,true);
  x.play({},reverse.command);assert.ok(x.actor.matPlay.bridge);assert.equal(x.target.stamina,0);
  for(let i=0;i<27;i++)x.play();
  assert.equal(x.target.mode,'ready');assert.equal(x.actor.mode,'stun');
  assert.equal(x.m.events.filter(e=>e.move==='bridge_escape').length,1);
  const expired=exchange(seat,'mount',true);expired.at(26);
  expired.play({act:'punch'},{guard:true});
  while(!expired.actor.matPlay.freeCount)expired.play({},{guard:true});
  for(let i=0;i<10;i++)expired.play({},{guard:true});
  assert.equal(expired.choose('Reverse mount'),undefined,'blocked-strike reversal window closed');
  assert.ok(expired.choose('Escape mount'),'normal escape stays available after the reversal window');
 });
}

test('grounded shortcuts reject blocked clearance and incomplete ownership without changing the match',()=>{
 const {m,actor,target,choose}=exchange(0,'elbow_drop');
 // Ringside table occupies the entire roll sweep, including the grounded torso.
 actor.outside=target.outside=true;
 m.table={...m.table,x:target.matPlay.origin.x,z:target.matPlay.origin.z,broken:false};
 const before=JSON.stringify(m);assert.equal(choose('Roll away'),undefined);assert.equal(JSON.stringify(m),before);
 for(const patch of [
  {age:target.age+1},{age:NaN},{action:'mount'},
  {matPlay:{...target.matPlay,id:'missing'}},{matPlay:{...target.matPlay,t:-1}},
  {eliminated:true},{mode:'down'},{target:target.slot},{outside:false}
 ])assert.deepEqual(groundDefenseCalls(m,{...target,...patch}),[]);
 for(const patch of [{phase:'intro'},{version:38},{result:{}},{standCount:{}},{lock:{}},{pin:{}},{intermission:true}])
  assert.deepEqual(groundDefenseCalls({...m,...patch},target),[]);
});
