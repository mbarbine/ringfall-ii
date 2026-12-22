// tests/mesh-climb.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {BufferGeometry,Float32BufferAttribute,Mesh,Group} from 'three';
import {compileSurface,deck,deckSite,moveOnMesh,surfaceAt} from '../src/mesh-surface.js';
import {bakeMesh,propData} from '../tools/bake-climb-mesh.mjs';
import props from '../src/climb-data.js';
import {cleanInput,createMatch,step} from '../src/simulation.js';
import {meshPolicy,freePolicy,meshClimb,supports,jumps,approach,inside} from '../src/support-map.js';
import {callChoices} from '../src/call-pad.js';
import {packFrame,readFrame,sampleFrame} from '../src/broadcast.js';
import {riseAt} from '../src/climb.js';
import {meshStart,physicsTake,physics} from '../tools/physics-sequence.mjs';
import {scene,options} from '../tools/climb-sequence.mjs';
import {wait} from '../tools/free-sequence.mjs';

test('regenerate the fitted GLB and reject invalid geometry before play',async()=>{
  assert.deepEqual(await propData(),props);
  for(const bad of [{vertices:[0,1,2]}, {...deck,indices:[0,-1,1]}, {...deck,indices:[0,2,99]},
    {vertices:[0,0,0,0,0,0,1,1,1]},{vertices:[Infinity,1,1]}])
    assert.throws(()=>compileSurface(bad),RangeError);
});

test('world transforms, non-indexed seams, air gaps, slopes and real rim normals',()=>{
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(deck.vertices,3));
  g.setIndex(deck.indices);
  const group=new Group(),ramp=new Mesh(g.toNonIndexed());
  group.add(ramp);group.rotation.y=Math.PI/2;group.position.set(2,.5,-3);
  const mesh=compileSurface(bakeMesh(group));
  assert.equal(mesh.edges.length,deck.outline.length);
  assert.equal(mesh.sample(2.52,-3.95),undefined);
  const top=mesh.sample(2,-3.84),low=mesh.sample(2,-2);
  assert.equal(top.height,1.407);
  assert.ok(low.height<top.height-.29&&low.normal[2]>.28);
  const rim=mesh.lip(3,-1.5);
  assert.ok(Math.abs(Math.cos(rim.face))>.4&&Math.abs(Math.sin(rim.face))>.4);
  const bridge=compileSurface({vertices:[-1,1,-1,-1,1,1,1,1,1,-1,2,-1,1,2,1,-1,2,1]});
  assert.equal(bridge.sample(-.5,0,1),undefined,'headroom below overhang');
  const steep=compileSurface({vertices:[-1,1,-1,-1,1,1,1,1,1,3,1,-1,3,1,1,4,3,1]});
  assert.equal(steep.sample(3.2,0),undefined);
});

test('neither the cutaway nor a steep change can be crossed on foot',()=>{
  const s={...deckSite('yard'),x:0,z:-5.45,height:.827};
  for(let i=0;i<40;i++)moveOnMesh(s,s.x+.03,s.z);
  assert.ok(s.x>0&&s.x<.25);
  assert.equal(surfaceAt(s,.5,s.z),undefined);
  assert.equal(surfaceAt(s,s.x,s.z).height,s.height);
});

for(const slot of [0,1])for(const kind of ['steps','ramp']){
  test('both seats can traverse '+kind+' through ordinary inputs, room frames and replay · '+slot,()=>{
    const {s}=physicsTake(kind,slot),{initial,frames,commands}=s;
    const replay=structuredClone(initial);
    for(const pair of commands)step(replay,structuredClone(pair));
    assert.deepEqual(replay.players,s.m.players);
    assert.deepEqual(replay.events,s.m.events);
    const top=frames.filter(m=>m.players[slot].climb?.kind===kind&&m.players[slot].climb.top);
    assert.ok(top.length>16);
    const heights=[];
    for(const m of top){
      const f=m.players[slot],h=riseAt(f);
      heights.push(h);
      assert.equal(surfaceAt(f.climb,f.x,f.z).height,h);
      const world=readFrame(initial,JSON.parse(JSON.stringify(packFrame(m))));
      assert.equal(riseAt(world.players[slot]),h);
      assert.ok(inside(m,f.x,f.z));
    }
    const i=heights.findIndex((h,i)=>i>0&&h!==heights[i-1]);
    assert.ok(i>0);
    const half=sampleFrame(top[i-1],top[i],top[i].tick-.5);
    assert.ok(Math.abs(riseAt(half.players[slot])-(heights[i-1]+heights[i])/2)<1e-6);
    if(kind==='steps'){
      assert.deepEqual([...new Set(heights)],[.675,.45,.225]);
      assert.equal(s.a.mode,'ready');
    }else{
      assert.ok(Math.max(...heights)-Math.min(...heights)>.10);
      assert.deepEqual(s.m.events.filter(e=>e.type==='land-support').map(e=>e.prop),['pallet','table']);
      assert.equal(s.m.events.filter(e=>e.type==='dive-hit').length,1);
    }
  });
}

test('mesh edge hang, reversed climb, occupied rim and untrusted or archived cards',()=>{
  const s=meshStart('ramp');
  wait(s,12,{z:-1});const h=riseAt(s.a);
  wait(s,5,{guard:true});assert.equal(riseAt(s.a),h);
  wait(s,4,{x:1});assert.ok(riseAt(s.a)>h);
  const challenger={...s.b,x:s.a.x,z:s.a.z};
  assert.notEqual(approach(s.m,challenger)?.kind,'ramp');
  wait(s,25,{z:1});assert.equal(s.a.mode,'ready');
  for(const m of [createMatch({traversal:meshPolicy}),createMatch({...options,rules:38,...physics}),
    createMatch({...options,venue:'yard',traversal:freePolicy}),createMatch({...options,traversal:{...deck}})]){
    assert.ok(!meshClimb(m));
    assert.ok(!supports(m).some(q=>q.mesh));
  }
});
test('the touch pad retains both table transfers with a jump on the selected bearing',()=>{
  const s=scene('yard','table',0,false,physics);
  s.play({act:'corner'});wait(s,11);
  const first=callChoices(s.m,s.a,s.b,{},false,null).slice(0,2).map(c=>c.name);
  for(let i=0;i<21;i++){
    s.play();
    assert.deepEqual(callChoices(s.m,s.a,s.b,{},false,null).slice(0,2).map(c=>c.name),first);
  }
  const calls=callChoices(s.m,s.a,s.b,{},false,null);
  for(const name of ['Pallet','Ramp']){
    const hop=calls.find(c=>c.name==='Hop '+name);
    assert.ok(hop);assert.equal(jumps(s.m,s.a,cleanInput(hop.command))[0].dest.name,name);
  }
});

test('both tilted stacks use the asset yaw and drop the climber if the stack breaks',()=>{
  for(const venue of ['yard','dome','turkey_dome','underground','backstage'])for(const side of [-1,1]){
    const s=scene(venue,'table',0,false,physics);
    const kind=side<0?'speakerLeft':'speakerRight';
    const site=supports(s.m).find(o=>o.kind===kind);
    Object.assign(s.a,{x:site.cx,z:site.cz+.86});
    const offer=s.offer();
    assert.equal(offer?.kind,kind,venue);
    assert.ok(Math.abs(Math.sin(offer.face)-side*Math.sin(.3))<.002);
    s.play({act:'corner'});wait(s,52);
    assert.ok(s.a.climb?.top);
    assert.equal(s.a.climb.height,surfaceAt(site,s.a.x,s.a.z).height);
    s.m.objects.find(o=>o.kind===kind).brokenAt=s.m.tick;
    s.play();assert.equal(s.a.mode,'down');
    assert.ok(!supports(s.m).some(o=>o.kind===kind));
  }
});
