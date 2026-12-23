// tests/guard-head-clearance.test.js
// Reproduce the fitted close-guard head collision through original native guard commands.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {buildActor} from '../src/actors.js';
import {poseCard} from '../src/ensemble.js';
import {clearGuards} from '../src/tie-pose.js';
import {palmCenter} from '../src/contact-patches.js';
import {createMatch,step} from '../src/simulation.js';
import art from '../src/data/visuals.json' with {type:'json'};

const sources=new Map(),point=bone=>bone.getWorldPosition(new Vector3());
async function rig(id) {
  if(!sources.has(id)) {
    const data=await readFile(new URL('../public'+art.fighters[id].model,import.meta.url));
    const {scene}=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
    sources.set(id,scene);
  }
  return buildActor(id,sources.get(id));
}
function placement(ids,angle,gap,policy='read-v1') {
  const m=createMatch({rules:39,ids,venue:'dome',seed:424,...(policy?{guardPolicy:policy}:{})});
  for(const [seat,p] of m.players.entries()) {
    const offset=gap*(seat-.5);
    Object.assign(p,{x:Math.sin(angle)*offset,z:Math.cos(angle)*offset,angle:angle+Math.PI*seat});
  }
  return m;
}
function landmarks(actors) {
  return actors.map(actor=>actor.contacts.map(c=>({
    side:c.side,palm:palmCenter(c.arm,new Vector3()),upper:point(c.arm.upper),elbow:point(c.arm.lower),wrist:point(c.arm.tip),
  })));
}
function assertClear(actors,m,previous=null) {
  const hands=landmarks(actors),heads=actors.map(actor=>point(actor.bones.head));
  for(const [seat,contacts] of hands.entries())for(const [index,hand] of contacts.entries()) {
    const label=m.players[seat].id+' side '+hand.side+' tick '+m.tick;
    for(const [headSeat,head] of heads.entries()) {
      const distance=hand.palm.distanceTo(head);
      assert.ok(distance>.10,label+' to '+m.players[headSeat].id+' head must exceed 100 mm: '+distance);
    }
    const chain=actors[seat].contacts[index].arm;
    assert.ok(Math.abs(hand.upper.distanceTo(hand.elbow)-chain.first)<1e-6,label+' upper-arm length');
    assert.ok(Math.abs(hand.elbow.distanceTo(hand.wrist)-chain.second)<1e-6,label+' forearm length');
    const bend=Math.acos(Math.max(-1,Math.min(1,hand.elbow.clone().sub(hand.upper).normalize()
      .dot(hand.wrist.clone().sub(hand.elbow).normalize()))));
    assert.ok(bend>=chain.limits.min-1e-6,label+' minimum elbow bend');
    assert.ok(bend<=chain.limits.max+1e-6,label+' maximum elbow bend');
    if(previous)for(const key of ['palm','elbow','wrist'])
      assert.ok(hand[key].distanceTo(previous[seat][index][key])<.18,label+' '+key+' must not snap between native frames');
  }
  for(const a of hands[0])for(const b of hands[1])
    assert.ok(a.palm.distanceTo(b.palm)>.10,'Opposing palms must exceed 100 mm at tick '+m.tick);
  return hands;
}
function poseWithoutAuthorityChange(actors,m) {
  const before=JSON.stringify(m);
  poseCard(actors,m);
  assert.equal(JSON.stringify(m),before,'Guard fitting must not alter native authority');
}

for(const ids of [['mondo','chad'],['chad','mondo']])for(const angle of [0,1.28])
test('read-v1 close guard clears both fitted heads: '+ids.join('/')+' angle '+angle,async()=>{
  const actors=await Promise.all(ids.map(rig));
  try {
    const m=placement(ids,angle,.65),saved=[];
    let previous=null,samples=0;
    for(let t=0;t<34;t++) {
      step(m,[{guard:true},{guard:true}]);
      poseWithoutAuthorityChange(actors,m);
      if(t<14)continue;
      assert.ok(m.players.every(p=>p.mode==='ready'&&p.guard));
      assert.ok(actors.every(actor=>actor.guardRead?.lane==='guard'&&actor.guardRead.load===0));
      previous=assertClear(actors,m,previous);
      saved.push({match:structuredClone(m),hands:previous});samples++;
    }
    assert.equal(samples,20,'Retain every originally sampled frame');
    // Revisit native snapshots backwards: articulated joints must not accumulate drift.
    // The palm surface retains its measured forward-history detail; every seek
    // still checks its strict head/palm clearance and the original joint limits.
    for(const row of saved.reverse()) {
      poseWithoutAuthorityChange(actors,row.match);
      const replay=assertClear(actors,row.match);
      for(const [seat,hands] of replay.entries())for(const [index,hand] of hands.entries())
        for(const key of ['elbow','wrist'])assert.ok(hand[key].distanceTo(row.hands[seat][index][key])<1e-8,
          ids.join('/')+' '+key+' changed on backward seek at tick '+row.match.tick);
    }
  }finally {actors.forEach(actor=>actor.release());}
});

for(const ids of [['mondo','chad'],['chad','mondo']])
test('native approach and guard release keep head clearance and arm continuity: '+ids.join('/'),async()=>{
  const actors=await Promise.all(ids.map(rig));
  try {
    const angle=1.28,m=placement(ids,angle,1.2);
    let previous=null,closeSamples=0,releasedSamples=0;
    for(let t=0;t<120;t++) {
      const approaching=t<80,guard=t<95;
      step(m,m.players.map((p,seat)=>({guard,
        x:Math.sin(angle)*(seat? -1:1)*(approaching?1:-1),
        z:Math.cos(angle)*(seat? -1:1)*(approaching?1:-1),
      })));
      poseWithoutAuthorityChange(actors,m);
      if(t<14)continue;
      assert.ok(m.players.every(p=>p.mode==='ready'),'The fixture must remain an ordinary close stance');
      previous=assertClear(actors,m,previous);
      if(guard&&Math.hypot(m.players[0].x-m.players[1].x,m.players[0].z-m.players[1].z)<.85)closeSamples++;
      if(!guard)releasedSamples++;
    }
    assert.ok(closeSamples>=20,'Real guarded movement must enter the witnessed close range');
    assert.equal(releasedSamples,25,'Retain all unguarded retreat frames');
  }finally {actors.forEach(actor=>actor.release());}
});

test('an already-clear classic guard keeps its original arm transforms exactly',async()=>{
  const actors=await Promise.all(['mondo','chad'].map(rig));
  try {
    const m=placement(['mondo','chad'],1.28,.65,null);
    for(let t=0;t<19;t++){step(m,[{guard:true},{guard:true}]);poseWithoutAuthorityChange(actors,m);}
    assert.ok(actors.every(actor=>actor.guardRead==null));
    const before=landmarks(actors);
    for(const hands of before)for(const hand of hands)
      for(const actor of actors)assert.ok(hand.palm.distanceTo(point(actor.bones.head))>.113);
    for(const a of before[0])for(const b of before[1])assert.ok(a.palm.distanceTo(b.palm)>.113);
    const transforms=()=>actors.map(actor=>actor.contacts.map(c=>[c.arm.upper,c.arm.lower,c.arm.tip]
      .map(bone=>({position:bone.position.toArray(),quaternion:bone.quaternion.toArray(),scale:bone.scale.toArray()}))));
    const original=transforms();
    clearGuards(actors[0],actors[1]);
    assert.deepEqual(transforms(),original,'The head-constraint fast path must not re-solve an already-clear pose');
  }finally {actors.forEach(actor=>actor.release());}
});
