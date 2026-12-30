import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Bone,Box3,BufferGeometry,Float32BufferAttribute,Skeleton,SkinnedMesh,Uint16BufferAttribute,Vector3} from 'three';
import {createMatch} from '../src/simulation.js';
import {poseCard} from '../src/ensemble.js';
import {fittedActor} from '../tools/grip-continuity.mjs';
import {sceneryCard} from '../tools/renaissance/scenery-approach.mjs';
import {measureScenery} from '../tools/renaissance/scenery-drive.mjs';
import {crossings,crossingDelta,fixtureCuts,posedSkin,posteriorGap,bootGap,firstBodyContact}
  from '../tools/renaissance/scenery-recoil-geometry.mjs';
import {withBrace} from '../tools/renaissance/scenery-recoil-rig.mjs';
import {bounds,recoilOffset,windowFor} from '../tools/renaissance/scenery-recoil-solve.mjs';
import {measureRecoil,recoilGoal,recoilIds} from '../tools/renaissance/scenery-recoil.mjs';
import {recoilRow,recoilSummary,recoilSchedule,angleSchedule} from '../tools/renaissance/scenery-recoil-job.mjs';

function surface(...points){
  const vertices=points.map(row=>new Vector3(...row));
  return {vertices,box:new Box3().setFromPoints(vertices)};
}

test('scenery intersection checks compare the actual triangle pairs in either direction',()=>{
  const floor=surface([-1,0,-1],[1,0,-1],[0,0,1]);
  const edge=surface([0,-1,0],[0,1,0],[.1,1,0]);
  const clear=surface([0,.01,0],[0,1,0],[.1,1,0]);
  assert.equal(crossings(edge,floor).size,1);
  assert.equal(crossings(floor,edge).size,1);
  assert.equal(crossings(clear,floor).size,0);
  assert.equal(crossingDelta(new Set(['3/1']),crossings(edge,floor)).added,1);
  edge.weights=[{name:'leftFoot'},{name:'leftFoot'},{name:'leftShin'}];
  assert.deepEqual(fixtureCuts(edge,floor),{total:1,boots:1});
});

test('a boot on the article cannot substitute for the rear body patch',()=>{
  const floor=surface([-1,0,-1],[1,0,-1],[0,0,1]);
  const skin={...surface([0,.4,0],[0,0,0],[0,.2,0]),rear:[0],boots:[1],
    weights:[{name:'pelvis',coreWeight:1},{name:'leftFoot'},{name:'leftThigh'}]};
  assert.equal(bootGap(skin,floor).gapM,0);
  assert.equal(posteriorGap(skin,floor).gapM,.4);
  const axis=new Vector3(0,0,1);
  assert.equal(firstBodyContact(skin,floor,axis,.5,.2),undefined);
  assert.ok(Math.abs(firstBodyContact(skin,floor,axis,.5,.9).travel-.8)<1e-9);
});

test('posterior skin requires majority core weighting, anatomical rear and the receipt direction',()=>{
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute([0,0,-.2,0,0,.2,0,0,-.1,0,0,-.15],3));
  geometry.setAttribute('skinIndex',new Uint16BufferAttribute([0,3,0,0, 0,0,0,0, 0,3,0,0, 3,0,0,0],4));
  geometry.setAttribute('skinWeight',new Float32BufferAttribute([.75,.25,0,0, 1,0,0,0, .5,.5,0,0, 1,0,0,0],4));
  const mesh=new SkinnedMesh(geometry);
  const bones=Object.fromEntries(['pelvis','abdomen','chest','leftFoot'].map(name=>{
    const bone=new Bone();bone.name=name;mesh.add(bone);return [name,bone];
  }));
  mesh.bind(new Skeleton(Object.values(bones)));
  mesh.updateMatrixWorld(true);
  try{
    const actor={surfaces:[{mesh}],bones};
    const back=posedSkin(actor,new Vector3(0,0,-1));
    assert.deepEqual(back.rear,[0]);
    assert.deepEqual(back.boots,[3]);
    assert.deepEqual(posedSkin(actor,new Vector3(0,0,1)).rear,[]);
  }finally{
    mesh.material.dispose();mesh.skeleton.dispose();geometry.dispose();
  }
});

test('the hit, airborne withdrawal, stance release and original recovery keep their own ticks',()=>{
  for(const move of ['side_kick','split_boot_kick']){
    const source={t:20,move,actors:[{}, {duration:10}]};
    const w=windowFor(source,{t:24}),plan={...w,deltaM:[0,0,w.limit]};
    assert.equal(w.start,move==='side_kick'?20:21);
    let last=new Vector3();
    for(let tick=19;tick<=31;tick++){
      const p=recoilOffset(plan,tick);
      if(tick<=w.start||tick>=w.end)assert.equal(p.length(),0);
      if(tick===24)assert.equal(p.z,w.limit);
      assert.ok(p.distanceTo(last)<=bounds.stepM+1e-10);
      last=p;
    }
    assert.equal(windowFor(source,{t:20}).limit,0);
    assert.throws(()=>windowFor(source,{t:19}));
    assert.throws(()=>windowFor(source,{t:Infinity}));
  }
});

test('offline inverse kinematics always restores the fitted actor, including after a failed probe',()=>{
  const card=sceneryCard('env_chair_slam',0),actors=card.opts.ids.map(fittedActor);
  try{
    poseCard(actors,createMatch(card.opts));
    actors.forEach(actor=>actor.root.updateMatrixWorld(true));
    const b=actors[1],read=()=>JSON.stringify([b.pivot.position,...Object.values(b.bones).map(j=>j.matrixWorld.elements)]);
    const before=read();
    assert.throws(()=>withBrace(b,new Vector3(.02,-.01,0),support=>{
      assert.equal(support.length,2);
      assert.notEqual(read(),before);
      throw Error('stop probe');
    }),/stop probe/);
    assert.equal(read(),before);
  }finally{actors.forEach(a=>a.release());}
});

test('all paired strike goals are distinct from throw, carry and alternate approach observations',()=>{
  assert.equal(recoilIds.length,20);
  assert.equal(recoilSchedule.length,40);
  assert.equal(new Set(angleSchedule.map(r=>r.preset+':'+r.seat)).size,angleSchedule.length);
  assert.throws(()=>recoilSummary({},[]));
  assert.throws(()=>recoilSummary({angles:true},recoilSchedule));
  const sample=measureScenery(sceneryCard('env_chair_slam',0));
  for(const key of ['zone','sourceMove','axis']){
    const altered=structuredClone(sample);
    altered.clean.events.find(e=>e.moveId===sample.card.id)[key]=key==='zone'?'leg':null;
    assert.throws(()=>recoilGoal(altered),/body strike/);
  }
});

test('the recorded chair Slam Into explicitly holds the foot and body gaps apart',async t=>{
  const card=sceneryCard('env_chair_slam',0),s=measureScenery(card),before=JSON.stringify(s);
  const fit=await measureRecoil(s),row=recoilRow(card,s,fit);
  assert.equal(JSON.stringify(s),before);
  assert.equal(row.status,'held');
  assert.ok(row.issues.includes('recoil-budget'));
  assert.ok(!fit.plan&&!fit.changes);
  assert.equal(row.nearestJoint,'leftFoot');
  assert.ok(Math.abs(row.bootM-.3121056014)<1e-6);
  assert.ok(Math.abs(row.beforeM-.4141894099)<1e-6);
  assert.ok(row.beforeM>fit.timing.limit);
  assert.deepEqual([row.hit,row.at],[140,142]);
  t.diagnostic(JSON.stringify(row));
});

test('a close road-case landing stays held when the boot intersects three ticks early',async t=>{
  const card=sceneryCard('env_case_leap',0),preset=card.id+'-left-edge';
  const sample=measureScenery(card,preset),before=JSON.stringify(sample);
  const fit=await measureRecoil(sample),row=recoilRow(card,sample,fit,preset);
  assert.equal(before,JSON.stringify(sample));
  assert.equal(row.status,'held');
  assert.equal(row.nearestJoint,'leftThigh');
  assert.ok(row.beforeM<.005&&row.bootM>.01);
  assert.deepEqual(row.bootCatches,[row.at-3,row.at-2,row.at-1]);
  assert.ok(row.issues.includes('boot-catch'));
  assert.ok(!fit.plan&&!fit.changes);
  assert.throws(()=>recoilRow(card,sample,fit),/approach ID/);
  t.diagnostic(JSON.stringify(row));
});

for(const [verb,seat] of [['slam',0],['leap',1]])test('the door '+verb+' fits only the recorded recoil in seat '+seat,async t=>{
  const card=sceneryCard('env_door_'+verb,seat),sample=measureScenery(card);
  const before=JSON.stringify(sample);
  const fit=JSON.parse(JSON.stringify(await measureRecoil(sample))),row=recoilRow(card,sample,fit);
  t.diagnostic(JSON.stringify(row));
  assert.equal(before,JSON.stringify(sample));
  assert.equal(row.status,'candidate');
  assert.equal(fit.base.authority,sample.clean.replay);
  assert.equal(fit.guard.authority,sample.reply.replay);
  assert.equal(fit.base.contact.boots.length,verb==='slam'?1:2);
  assert.equal(fit.guard.contact.boots.length,fit.base.contact.boots.length);
  assert.equal(fit.base.contact.tick,row.hit);
  assert.equal(fit.base.transition.tick,row.at);
  assert.equal(fit.base.last,sample.clean.next.tick);
  assert.equal(fit.guard.last,sample.reply.next.tick);
  assert.equal(fit.changes[0].tick,row.hit+(verb==='slam'?1:2));
  assert.ok(fit.changes.at(-1).tick<fit.ready.tick);
  assert.ok(row.afterM<=.001&&row.beforeM>.05);
  assert.deepEqual(row.bootCatches,[]);
  assert.ok(fit.changes.every(f=>f.fixture.after===0&&f.pair.added===0&&f.self.added===0&&
    f.soles.every(s=>s.movedM<=.002)&&f.legs.every(l=>l.ankleM<=.001)));
  assert.ok(Buffer.byteLength(JSON.stringify({sample,fit}))<1024*1024);
  for(const mutate of [
    r=>r.base.authority='changed',r=>r.base.contact.tick++,r=>r.guard.contact.outcome='hit',
    r=>r.changes[0].pair.added++,r=>r.changes[0].legs[0].ankleM=.03,
    r=>r.changes[0].pose.legs[0].rotations[1].fill(0),
    r=>r.changes.find(c=>c.tick===row.at).back.joint='leftFoot',
    r=>r.changes.find(c=>c.tick===row.at).back.gapM=null,
    r=>r.plan.deltaM[0]+=.01,r=>r.changes.pop()
  ]){
    const altered=structuredClone(fit);
    mutate(altered);
    assert.throws(()=>recoilRow(card,sample,altered));
  }
});
