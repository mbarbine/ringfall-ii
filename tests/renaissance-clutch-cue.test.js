import test from 'node:test';
import assert from 'node:assert/strict';
import {clutchLayout,clutchReadout} from '../src/clutch-controls.js';

const defender={slot:1};
function at(tick,custom={}){
  const battle={title:'Break hold',kind:'lock',points:2,need:7,last:100,...custom};
  const m={version:39,phase:'live',tick,lock:{age:22,owner:0,defender:1}};
  const layout=clutchLayout(m,defender,battle);
  return {layout,paced:clutchReadout(layout.clutch,battle,tick,true),
    ordinary:clutchReadout(layout.clutch,battle,tick,false)};
}
test('paced defender sees the six-tick cue while a three-tick press stays available',()=>{
  for(let t=100;t<=107;t++){
    const {layout,paced,ordinary}=at(t);
    assert.equal(layout.clutch.ready,t+1>=103);
    assert.equal(layout.buttons.grapple,'Break hold');
    assert.equal(paced.title,'Break hold · 2 / 7');
    assert.equal(paced.note,(t+1>=106?'Tap now':'Release between taps')+' · Riverbend clutch');
    assert.equal(ordinary.title,'Riverbend clutch · 2 / 7');
    assert.equal(ordinary.note,layout.clutch.note);
  }
});
test('paced setting never offers the exhausted defender a tap',()=>{
  const {paced,layout}=at(121,{out:true});
  assert.deepEqual(layout.buttons,{});
  assert.deepEqual(paced,{title:'Riverbend clutch',note:'No strength left'});
});
test('owner, bystander, and timed-only seats retain their actual hold prompts',()=>{
  const m={version:39,phase:'live',tick:81,lock:{age:18,owner:0,defender:1,move:'clutch'}};
  for(const slot of [0,1,2]){
    const layout=clutchLayout(m,{slot},null);
    assert.deepEqual(clutchReadout(layout.clutch,null,m.tick,true),
      {title:'Claw choke',note:slot===2?'':'Wait for the green zone'});
  }
});
