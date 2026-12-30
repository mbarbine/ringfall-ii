import test from 'node:test';
import assert from 'node:assert/strict';
import {Bone,BufferGeometry,Float32BufferAttribute,Group,Mesh,PlaneGeometry,Skeleton,
  SkinnedMesh,Uint16BufferAttribute} from 'three';
import {createMatch} from '../src/simulation.js';
import {sceneryMesh,skinToFixture} from '../tools/renaissance/scenery-mesh.mjs';
import {sceneryCard,sceneryIds} from '../tools/renaissance/scenery-approach.mjs';
import {measureScenery} from '../tools/renaissance/scenery-drive.mjs';

test('surface distance uses triangle interiors, visible geometry and current skinning transforms',()=>{
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute([.17,.21,.4, 2,1,.3, 1,2,.2],3));
  geometry.setAttribute('skinIndex',new Uint16BufferAttribute(Array(12).fill(0),4));
  geometry.setAttribute('skinWeight',new Float32BufferAttribute([1,0,0,0,1,0,0,0,1,0,0,0],4));
  const body=new SkinnedMesh(geometry),joint=new Bone(),group=new Group();
  body.add(joint);
  body.bind(new Skeleton([joint]));
  joint.name='measured';
  joint.position.z=-.2;
  body.updateMatrixWorld(true);
  const face=new Mesh(new PlaneGeometry(2,2,6,6)),occluded=face.clone();
  occluded.visible=false;
  occluded.position.z=.2;
  group.add(face,occluded);
  group.updateMatrixWorld(true);
  const receiver={surfaces:[{mesh:body}]};
  const closest=skinToFixture(receiver,group);
  assert.equal(closest.vertex,0);
  assert.equal(closest.triangles,72);
  assert.equal(closest.dominantJoint,'measured');
  assert.ok(Math.abs(closest.gapM-.2)<1e-6);
  assert.ok(Math.abs(closest.worldM[1][0]-.17)<1e-6&&Math.abs(closest.worldM[1][1]-.21)<1e-6);
  face.visible=false;
  assert.equal(skinToFixture(receiver,group),null);
  for(const node of [face,body]){node.material.dispose();node.geometry.dispose();}
  body.skeleton.dispose();
});

test('real authored equipment, fixed fixtures and sections load at the native opening without any gameplay writes',async()=>{
  const cards=sceneryIds.filter(id=>id.endsWith('_slam')).map(id=>sceneryCard(id,0));
  assert.equal(cards.length,10);
  for(const card of cards){
    const m=createMatch(card.opts),before=JSON.stringify(m);
    const mesh=await sceneryMesh(card.piece);
    try{
      const placement=mesh.draw(m,[]);
      assert.equal(placement.roots.length,1);
      assert.equal(placement.debris,0);
      assert.ok(/^[0-9a-f]{64}$/.test(mesh.asset.sha256));
      assert.equal(JSON.stringify(m),before);
      const o=card.piece==='table'?m.table:m.objects.find(o=>o.kind===card.piece);
      const pos=placement.roots[0].matrix.slice(12,15);
      assert.ok(Math.abs(pos[0]-o.x)<1e-6&&Math.abs(pos[2]-o.z)<1e-6);
      assert.equal(pos[1],o.outside?-.67:0);
    }finally{mesh.dispose();}
  }
});

for(const [id,seat,name] of [['env_chair_slam',0,'clean'],['env_table_drop',1,'clean'],
    ['env_case_leap',0,'reply']]){
  test('fitted '+id+' '+name+' follows the exact contact and detector clock',async t=>{
    const {fitScenery}=await import('../tools/renaissance/scenery-fit.mjs');
    const card=sceneryCard(id,seat),sample=measureScenery(card);
    assert.deepEqual(sample.analysis.issues,[]);
    const run=sample[name],audit=sample.analysis[name==='clean'?'main':'defense'];
    const fit=await fitScenery(card,run,audit);
    assert.equal(fit.authority,run.authority);
    assert.equal(fit.contact.tick,audit.contact.tick);
    assert.equal(fit.contact.serial,audit.contact.n);
    assert.equal(fit.frames.at(-1).tick,run.next.tick);
    assert.ok(fit.frames.every((f,i)=>f.tick===fit.first+i));
    assert.ok(fit.models.every(m=>/^[0-9a-f]{64}$/.test(m.sha256)));
    assert.ok(Buffer.byteLength(JSON.stringify(fit))<1024*1024);
    const event=fit.measurements.find(r=>r.tick===fit.at);
    assert.ok(event.skin?.triangles>0&&event.skin.vertices>0&&event.skin.gapM>=0);
    const [a,b]=event.skin.worldM;
    assert.ok(Math.abs(Math.hypot(...a.map((v,i)=>v-b[i]))-event.skin.gapM)<1e-9);
    if(name==='clean'){
      assert.equal(fit.transition.tick,audit.conditionalTick);
      assert.equal(fit.transition.moveId,id);
      assert.equal(fit.scope,'conditional');
    }else{
      assert.equal(fit.transition,undefined);
      assert.equal(fit.scope,'defense');
      assert.equal(fit.contact.boots.length,2);
    }
    if(card.piece==='table'){
      assert.ok(fit.transition.tick<fit.contact.tick);
      assert.equal(fit.frames[fit.at-fit.first-1].geometry.roots.length,1);
      assert.equal(fit.frames[fit.at-fit.first].geometry.roots.length,3);
    }
    if(card.piece==='chair')assert.ok(fit.transition.tick>fit.contact.tick);
    t.diagnostic(JSON.stringify({id,name,gapM:event.skin.gapM,vertex:event.skin.vertex,flags:fit.issues}));
  });
}
