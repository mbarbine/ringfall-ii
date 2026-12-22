// tests/stage-platforms.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {originalMesh,supports,jumps,inside,approach} from '../src/support-map.js';
import {clearSupports,riseAt} from '../src/climb.js';
import {cleanInput,step} from '../src/simulation.js';
import {packFrame,readFrame} from '../src/broadcast.js';
import {surfaceAt} from '../src/mesh-surface.js';
import {callChoices} from '../src/call-pad.js';
import {stageStart,physicsTake} from '../tools/physics-sequence.mjs';
import {wait} from '../tools/free-sequence.mjs';

for(const venue of ['yard','backstage','underground','dome','turkey_dome'])
for(const kind of ['cases','tower'])for(const slot of [0,1]){
  test(venue+' · '+kind+' · slot '+slot,()=>{
    const s=stageStart(venue,kind,slot);
    const {a,b,m}=s,site=supports(m).find(q=>q.kind===kind);
    const calls=()=>callChoices(m,a,b,{},false,null);
    const old={...m,options:{...m.options,traversal:originalMesh}};
    assert.ok(!supports(old).some(o=>o.kind===kind));
    if(kind==='tower')assert.equal(surfaceAt(site,site.cx+.96,site.cz+.58),undefined);
    const actor={...a,z:site.cz+(a.outside?-.3:.3)};
    clearSupports(m,actor);
    assert.ok(Math.abs(actor.z-site.cz)>site.rz);
    assert.equal(calls()[0].name,'Climb '+kind);
    s.play(calls()[0].command);wait(s,46);
    assert.ok(a.climb?.top);
    assert.equal(approach(m,{...b,x:a.x,z:a.z})?.kind===kind,false);
    assert.equal(riseAt(a),kind==='cases'?.65:1.51);
    wait(s,kind==='cases'?37:12,{x:1});
    assert.equal(riseAt(a),kind==='cases'?.865:1.51);
    assert.equal(riseAt(readFrame(s.initial,JSON.parse(JSON.stringify(packFrame(m)))).players[slot]),riseAt(a));
    const hops=calls().filter(c=>c.name.startsWith('Hop '));
    assert.ok(hops.length>0);
    for(const hop of hops)assert.equal('Hop '+jumps(m,a,cleanInput(hop.command))[0]?.dest.name,hop.name);
    s.play(calls().find(c=>c.name==='Climb down').command);wait(s,52);
    assert.ok(!a.climb&&inside(m,a.x,a.z));
    const replay=structuredClone(s.initial);
    for(const command of s.commands)step(replay,structuredClone(command));
    assert.deepEqual(replay.players,m.players);
    assert.deepEqual(replay.events,m.events);
  });
}
for(const kind of ['cases','tower'])for(const slot of [0,1])test('transfer from '+kind+' · '+slot,()=>{
  const {s,ticks}=physicsTake(kind,slot);
  assert.ok(ticks.every((t,i)=>!i||t>ticks[i-1]));
  const lands=s.m.events.filter(e=>e.type==='land-support');
  assert.equal(lands.length,1);
  assert.equal(lands[0].prop,kind==='cases'?'pallet':'rail');
  assert.ok(!s.a.climb);
});

test('the far tower approach clears the deck without reversing the shot',async()=>{
  const {Vector3}=await import('three');
  const {clearTowerView}=await import('../src/sightlines.js');
  const {s}=physicsTake('tower',0),[climber]=s.frames[0].players;
  const target=new Vector3(0,.6,5),eye=new Vector3(1,3,11);
  const radius=eye.distanceTo(target),start=eye.clone();
  clearTowerView(eye,target,[climber]);
  assert.ok(eye.y>start.y+2&&eye.z>target.z);
  assert.ok(Math.abs(eye.distanceTo(target)-radius)<1e-9);
  assert.ok(Math.abs((eye.x-target.x)/(eye.z-target.z)-1/6)<1e-9);
  const near=new Vector3(1,3,-1);
  clearTowerView(near,target,[climber]);
  assert.deepEqual(near.toArray(),[1,3,-1]);
  const onDeck=s.frames[46].players;
  clearTowerView(start,target,onDeck);
  assert.deepEqual(start.toArray(),[1,3,11]);
});
