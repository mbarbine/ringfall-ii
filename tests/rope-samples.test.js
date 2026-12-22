// tests/rope-samples.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRopeSampleCache,ropeReboundContact,sampleRebounds} from '../src/rope-samples.js';
const point=()=>({x:0,y:0,z:0});
test('one paint shares rig samples across rope spans; a same-tick repaint reads fresh positions',()=>{
  let x=1,reads=0;
  const actor={bones:{chest:{getWorldPosition(p){reads++;p.x=x;return p;}}}};
  const sample=createRopeSampleCache(point);
  for(let i=0;i<12;i++)assert.equal(sample(actor,'chest').x,1);
  assert.equal(reads,1);
  x=2;
  const repaint=createRopeSampleCache(point);
  assert.equal(repaint(actor,'chest').x,2);assert.equal(reads,2);
  assert.equal(sample(actor,'chest').x,1);
  assert.equal(repaint(actor,'missing'),null);
});
test('opposite sides and axes retain their own rebound record',()=>{
  const events=[{contact:{kind:'rebound',t:90,x:4,z:0}},{contact:{kind:'rebound',t:96,x:-4,z:0}},{contact:{kind:'rebound',t:98,x:0,z:3}},{contact:{kind:'rebound',t:100,x:0,z:-3}}];
  const m={tick:100,events};
  for(const [edge,plane,index] of [['x',4,0],['x',-4,1],['z',3,2],['z',-3,3]])assert.equal(ropeReboundContact(m,edge,plane),events[index].contact);
  assert.equal(ropeReboundContact(m,'x',2),null);
});
test('replay seeks reject future and expired contacts and select the newest valid span load',()=>{
  const events=[{contact:{kind:'rebound',t:85,x:4}},{contact:{kind:'rebound',t:90,x:4}},{contact:{kind:'rebound',t:99,x:4}},{contact:{kind:'rebound',t:101,x:4}},{contact:{kind:'splash',t:100,x:4}}];
  assert.equal(ropeReboundContact({tick:100,events},'x',4),events[2].contact);
  assert.equal(ropeReboundContact({tick:90,events},'x',4),events[1].contact);
  assert.equal(ropeReboundContact({tick:115,events},'x',4),null);
});

test("one event scan per draw handles idle spans, opposed loads and a same-tick seek",()=>{
  let reads=0;
  const m={tick:100,events:Array.from({length:24},()=>({get contact(){reads++;return null;}}))};
  const sample=sampleRebounds(m);
  for(const [edge,plane] of [["x",-4],["x",4],["z",-3],["z",3]])
    for(let height=0;height<3;height++)assert.equal(sample(edge,plane),null);
  assert.equal(reads,24);
  const corner={kind:"rebound",t:94,x:4,z:-3},opposite={kind:"rebound",t:98,x:-4,z:1};
  m.events=[{contact:corner},{contact:opposite}];
  const seek=sampleRebounds(m);
  assert.equal(seek("x",4),corner);
  assert.equal(seek("z",-3),corner);
  assert.equal(seek("x",-4),opposite);
  assert.equal(seek("z",3),null);
  assert.equal(sample("x",4),null);
});
