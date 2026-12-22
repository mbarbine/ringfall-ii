// tests/paired-ragdoll.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {rigidLink,integrateBodies} from '../src/rigid-solver.js';
import {poseCard} from '../src/ensemble.js';
import {preload,fittedActor} from '../tools/grip-continuity.mjs';
import {physicsTake} from '../tools/physics-sequence.mjs';
import {step} from '../src/simulation.js';
import {measureCloth} from '../tools/cloth-intersections.mjs';
import {originalMesh} from '../src/support-map.js';

const material={damping:0,restitution:.3,tipFriction:.6};
function ball(x,v,mass,layer=false){
  const p=new Vector3(x,1,0);
  const b=rigidLink('hip',p,p,.1,mass);
  b.velocity.x=v;
  return {links:[b],seconds:1/60,gravity:0,drive:0,material,layer};
}
test('opposing bodies exchange normal momentum and conserve their centre of mass',()=>{
  const a=ball(-.11,2,5),b=ball(.11,-1,10);
  const stats=integrateBodies([a,b]);
  const [u,v]=[a.links[0],b.links[0]];
  assert.ok(stats[0].external>0&&stats[0].external===stats[1].external);
  assert.ok(Math.abs(5*u.velocity.x+10*v.velocity.x)<1e-8);
  assert.ok(Math.abs(v.velocity.x-u.velocity.x-.9)<1e-8);
  assert.ok(u.velocity.x<0&&v.velocity.x>0&&v.center.x-u.center.x>=.2-1e-8);
});
test('off-centre friction turns the links, separate floors and paused windows do not interact',()=>{
  const a=ball(-.11,2,5),b=ball(.11,-1,10);
  a.links[0].velocity.z=1.5;
  integrateBodies([a,b]);
  assert.ok(Math.abs(a.links[0].spin.y)>.1&&Math.abs(b.links[0].spin.y)>.1);
  for(const other of [ball(.11,-1,10,true),{...ball(.11,-1,10),seconds:0}]){
    const [r]=integrateBodies([ball(-.11,2,5),other]);
    assert.equal(r.external,0);
  }
});
test('a late fall joins only the overlapping part of the earlier fall',()=>{
  // The first body travels through the second one's future starting
  // position before that wrestler is released from the authored pose.
  const early=ball(-.25,6,5),late=ball(0,0,10);
  early.seconds=.1;
  late.seconds=.01;
  const [miss]=integrateBodies([early,late]);
  assert.equal(miss.external,0);
  assert.ok(Math.abs(early.links[0].center.x-.35)<1e-8);
  assert.equal(late.links[0].velocity.length(),0);

  // Moving the release into the path produces a two-way impulse even
  // when its first step is a fraction of the 120 Hz integration step.
  const left=ball(-.77,6,5),right=ball(0,0,10);
  left.seconds=.1;
  right.seconds=.006;
  const [hit]=integrateBodies([left,right]);
  assert.ok(hit.external>0);
  assert.ok(left.links[0].velocity.x<6&&right.links[0].velocity.x>0);
  assert.ok(Math.abs(5*left.links[0].velocity.x+10*right.links[0].velocity.x-30)<1e-8);
});
for(const slot of [0,1])test('a barricade check produces a paired fall through ordinary controls · '+slot,async()=>{
  const {s,ticks}=physicsTake('railFall',slot),ids=s.m.options.ids;
  assert.equal(s.m.events.filter(e=>e.type==='climb-fall').length,2);
  const replay=structuredClone(s.initial);
  for(const cmd of s.commands)step(replay,structuredClone(cmd));
  assert.deepEqual(replay.players,s.m.players);
  assert.deepEqual(replay.events,s.m.events);
  await preload(ids);
  const actors=ids.map(fittedActor);
  try{
    for(const light of [false,true]){
      for(const a of actors){a.qualification={};a.lightRig=light;}
      let contact=0;
      for(const t of ticks){
        const m=s.frames[t-1],before=structuredClone(m);
        poseCard(actors,m);
        const [a,b]=actors.map(q=>q.qualification.rigid);
        if(a?.external){
          assert.equal(a.external,b.external);
          assert.equal(a.bodies+b.bodies,32);
          contact++;
        }
        assert.deepEqual(before,m);
        assert.deepEqual(measureCloth(actors),{self:0,waist:0,pair:0},'cloth at '+t);
      }
      assert.ok(contact>=2);
      const m=s.frames[ticks[4]-1];
      poseCard(actors,m,true,true);
      assert.ok(actors.every(a=>!a.qualification.rigid));
      poseCard(actors,{...m,options:{...m.options,traversal:originalMesh}});
      assert.ok(actors.every(a=>a.qualification.rigid?.external===0));
    }
  }finally{actors.forEach(a=>a.release());}
});
