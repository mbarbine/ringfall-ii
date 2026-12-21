// tests/ground-defense-calls.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,step} from '../src/simulation.js';
import {groundDefenseCalls} from '../src/ground-defense-calls.js';
import {callChoices,attachCalls} from '../src/call-pad.js';
import {guidance} from '../src/controls.js';
import {callPanel} from './call-pad-fixture.js';

function fixture(seat){
 const m=createMatch({rules:39,mode:'singles',ids:['chad','dale'],closeStart:true,seed:8801});
 const actor=m.players[seat],target=m.players[1-seat];
 Object.assign(actor,{x:0,z:-1.35,angle:0,stamina:100});
 Object.assign(target,{x:0,z:.55,angle:0,mode:'down',age:30,duration:150,landed:true,stamina:100});
 const play=(command={},defense={})=>step(m,seat?[defense,command]:[command,defense]);
 return {m,actor,target,play};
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
