// tests/presentation-ringside-continuity.test.js
// Local spectators retain their own visible impact response across unrelated events.
import test from 'node:test';
import assert from 'node:assert/strict';
import {drawFrontRow,ringsideImpact,recoilFromSeat} from '../src/front-row.js';
import {studio} from '../src/ultra.js';

const impact=(n,t,x,z)=>({n,t,type:'break',prop:'chair',slot:0,target:1,x,z});
const scene=(events,tick=90)=>({version:39,tick,phase:'live',options:{seed:739,mode:'singles'},
  players:[{slot:0,x:-1,z:0,mode:'ready',outside:true},{slot:1,x:1,z:0,mode:'ready',outside:true}],events});
// Sign bearers exercise the actual front-row draw path without a Three mixer.
const fan=(x,z)=>({group:{position:{x,y:0,z},rotation:{},scale:{}},base:0,angle:0,sign:{}});
const pose=f=>({retreat:f.retreat,x:f.group.position.x,z:f.group.position.z});
const render=(set,m,reduced=false)=>{drawFrontRow(set,m,0,reduced);return set.fans.map(pose);};

test('a distant later break cannot cancel the earlier local retreat',()=>{
  const near=impact(1,55,0,0),far=impact(2,72,25,0),set={fans:[fan(1,0)]};
  const expected=render(set,scene([near]));assert.ok(expected[0].retreat>.5);
  assert.deepEqual(render(set,scene([near,far])),expected);
});
test('two separate impact zones retain independent spatial reactions',()=>{
  const left=impact(1,55,0,0),right=impact(2,65,20,0),set={fans:[fan(1,0),fan(19,0)]};
  const [a,b]=render(set,scene([left,right]));
  assert.ok(a.retreat>.5);assert.ok(b.retreat>.5);assert.ok(a.x>1);assert.ok(b.x<19);
});
test('nested landing coordinates use the parent authority tick even when no contact time exists',()=>{
  const e={t:55,n:1,type:'dive-miss',slot:0,target:1,contact:{surface:'floor',x:0,z:0}};
  const m=scene([e]),before=structuredClone(m),set={fans:[fan(1,0)]};
  const at=ringsideImpact(m);assert.equal(at.t,e.t);assert.ok(recoilFromSeat({x:1,z:0},at,m.tick)>.5);
  assert.ok(render(set,m)[0].retreat>.5);assert.deepEqual(m,before);
});
test('unrelated future impacts never consume a local response or its bounded replay search',()=>{
  const near=impact(1,55,0,0),future=Array.from({length:40000},(_,i)=>impact(i+2,200+i,20,0));
  let reads=0;const events=new Proxy([near,...future],{get(target,key,receiver){if(typeof key==='string'&&/^\d+$/.test(key))reads++;return Reflect.get(target,key,receiver);}});
  const set={fans:[fan(1,0)]};assert.deepEqual(render(set,scene(events)),render(set,scene([near])));
  assert.ok(reads<400,`future history was scanned: ${reads} indexed reads`);
});
test('repeated renders, rewind and reduced motion retain exact assigned seats and do not mutate events',()=>{
  const m=scene([impact(1,55,0,0),impact(2,65,20,0)]),before=structuredClone(m),set={fans:[fan(1,0),fan(19,0)]};
  const first=render(set,m);assert.ok(first.every(p=>p.retreat>0));
  for(let i=0;i<5;i++)assert.deepEqual(render(set,m),first);
  const seats=[{retreat:0,x:1,z:0},{retreat:0,x:19,z:0}];
  assert.deepEqual(render(set,{...m,tick:10}),seats);assert.deepEqual(render(set,m),first);
  assert.deepEqual(render(set,m,true),seats);assert.deepEqual(render(set,m),first);
  assert.deepEqual(render(set,{...m,tick:300}),seats);assert.deepEqual(m,before);
});
test('legacy table fallback, future exclusion, and the crowd-energy control remain intact',()=>{
  const m=scene([{n:1,t:55,type:'break',label:'Through the table',slot:0,target:1}]);m.table={x:0,z:0,broken:true,brokeAt:55};
  assert.deepEqual(ringsideImpact(m),{x:0,z:0,t:55});assert.equal(ringsideImpact({...m,tick:50}),undefined);
  assert.equal(ringsideImpact({...m,version:38}),undefined);
  const saved=studio.crowd;try{studio.crowd=0;assert.deepEqual(render({fans:[fan(1,0)]},m),[{retreat:0,x:1,z:0}]);}finally{studio.crowd=saved;}
});
