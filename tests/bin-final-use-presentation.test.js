// tests/bin-final-use-presentation.test.js
// Preserve the existing released/broken branch while qualifying the other direction.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Box3,BoxGeometry,PlaneGeometry,InstancedMesh,MeshBasicMaterial,Triangle,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {preload,fittedActor} from '../tools/grip-continuity.mjs';
import {portableBinFinalUseScene} from '../tools/portable-contact-scenes.mjs';
import {segmentTriangleDistance} from '../tools/segment-triangle-distance.mjs';
import {poseCard} from '../src/ensemble.js';
import {drawEquipment} from '../src/environment-render.js';
import {fitVenueAsset} from '../src/scenery.js';
import {equipment} from '../src/environment.js';
import {binSweepReach} from '../src/prop-presentation.js';
import {moves} from '../src/league.js';

async function binRig(){
 const bytes=await readFile(new URL('../public/kit/'+equipment.bin.asset+'.glb',import.meta.url));
 const raw=(await new GLTFLoader().register(()=>({name:'geometry-only',loadTexture:()=>Promise.resolve(null)}))
  .parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')).scene;
 const model=fitVenueAsset(raw,equipment.bin.height,'y');
 // Production support bounds are required after ownership ends at the break.
 model.userData.supportBounds=new Box3().setFromObject(model,true);
 const set={models:{bin:model},scars:new InstancedMesh(new PlaneGeometry(1,1),new MeshBasicMaterial(),12),
  fragments:new InstancedMesh(new BoxGeometry(1,1,1),new MeshBasicMaterial(),36)};
 const meshes=[];raw.traverse(mesh=>{if(mesh.isMesh)meshes.push(mesh)});
 const vertices=()=>{
  model.updateWorldMatrix(true,true);const points=[];
  for(const mesh of meshes){const positions=mesh.geometry.getAttribute('position');
   for(let i=0;i<positions.count;i++)points.push(new Vector3().fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld));
  }
  return points;
 };
 const gap=leg=>{
  let minimum=Infinity;const triangle=new Triangle();model.updateWorldMatrix(true,true);
  for(const mesh of meshes){
   const positions=mesh.geometry.getAttribute('position'),index=mesh.geometry.index,count=index?.count??positions.count;
   for(let i=0;i<count;i+=3){
    triangle.a.fromBufferAttribute(positions,index?index.getX(i):i).applyMatrix4(mesh.matrixWorld);
    triangle.b.fromBufferAttribute(positions,index?index.getX(i+1):i+1).applyMatrix4(mesh.matrixWorld);
    triangle.c.fromBufferAttribute(positions,index?index.getX(i+2):i+2).applyMatrix4(mesh.matrixWorld);
    for(const [a,b] of [[leg.upper,leg.lower],[leg.lower,leg.tip]])
     minimum=Math.min(minimum,segmentTriangleDistance(a.getWorldPosition(new Vector3()),b.getWorldPosition(new Vector3()),triangle).distance);
   }
  }
  return minimum;
 };
 return {model,set,vertices,gap};
}

// Native two-use runs from the unchanged 9aedf0cd baseline. These are controls
// for an existing broken-bin discontinuity, not contact-acceptance thresholds.
const controls=[
 {ids:['chad','dale'],seat:0,originJump:.842399287089196,vertexJump:1.0404321178216314,
  pre:[.6799746354379526,.4878651158854918],broken:[1.3073808033802692,1.0860414079981626]},
 {ids:['chad','dale'],seat:1,originJump:.8553258735175707,vertexJump:1.480627587369899,
  pre:[.5324768392429148,.34459577935884067],broken:[1.1510166127579073,.9434797211555757]},
 {ids:['wrecking_ball','chelsea'],seat:0,originJump:.8832460300749311,vertexJump:1.0792566699833999,
  pre:[.6696193071643365,.4328715046355294],broken:[1.2977236290399947,1.0422062794458768]},
 {ids:['wrecking_ball','chelsea'],seat:1,originJump:.7184867559519897,vertexJump:1.3928022575401318,
  pre:[.4451022506608582,.33282404364580237],broken:[1.1364684052269343,.9564005499653055]}
];
const equal=(actual,expected,label)=>assert.ok(Math.abs(actual-expected)<1e-9,label+': '+actual+' vs '+expected);
for(const control of controls)for(const outcome of ['hit','guard'])
test('bin final use preserves the native break handoff and next input · '+control.ids.join('/')+' seat '+(control.seat+1)+' '+outcome,async()=>{
 const {ids,seat}=control,guarded=Number(outcome==='guard');await preload(ids);
 const scene=portableBinFinalUseScene({ids,seat,outcome}),actors=ids.map(fittedActor),prop=await binRig();
 const [first,second]=scene.attacks;
 assert.deepEqual([first.side,second.side],[-1,1]);
 assert.deepEqual([first.usesBefore,first.usesAfter,second.usesBefore,second.usesAfter],[2,1,1,0]);
 assert.deepEqual([first.started,first.contact.t,second.started,second.contact.t],[17,35,69,87]);
 assert.equal(second.owner,null);assert.equal(second.brokenAt,second.contact.t);
 for(const attack of scene.attacks){assert.equal(attack.contact.attacker,seat);assert.equal(attack.contact.defender,1-seat)}
 const contactFrame=scene.frames.find(({m})=>m.tick===second.contact.t).m;
 const legSide=second.contact.legSide??contactFrame.players[1-seat].guardContact?.side;
 let previous,observedBreak=false;
 try{
  for(const {m} of scene.frames){
   const authority=JSON.stringify(m);poseCard(actors,m);drawEquipment(prop.set,m,actors);
   assert.equal(JSON.stringify(m),authority);
   const obj=m.objects.find(o=>o.kind==='bin'),f=m.players[seat],vertices=prop.vertices(),position=prop.model.position.clone();
   if(m.tick>=second.started&&f.mode==='attack')assert.equal(binSweepReach(f,moves[f.action],m.version),0);
   if(obj.owner===seat&&obj.brokenAt==null)for(const [i,key] of ['leftHand','rightHand'].entries()){
    const hand=actors[seat].bones[key].getWorldPosition(new Vector3()),handle=prop.model.localToWorld(new Vector3(i?.24:-.24,.52,0));
    assert.ok(hand.distanceTo(handle)<1e-7,'Both docks remain attached while authority owns the prop');
   }
   if(m.tick===second.contact.t-1||m.tick===second.contact.t){
    assert.equal(prop.model.visible,true,'Measure the actual visible branch');
    const leg=actors[1-seat].contacts.find(c=>c.side===legSide)?.leg;assert.ok(leg);
    const measured=prop.gap(leg),broken=m.tick===second.contact.t;
    equal(measured,(broken?control.broken:control.pre)[guarded],'Recorded-leg baseline geometry');
    if(broken){
     observedBreak=true;assert.equal(obj.owner,null);assert.equal(obj.uses,0);assert.equal(prop.set.fragments.count,3);
     equal(position.distanceTo(previous.position),control.originJump,'Do not amplify the existing origin jump');
     equal(Math.max(...vertices.map((p,i)=>p.distanceTo(previous.vertices[i]))),control.vertexJump,'Do not amplify visible surface travel');
     const ground=obj.outside?-.67:0;
     assert.ok(new Box3().setFromObject(prop.model,true).min.y>=ground-1e-9,'The actual broken mesh retains floor support');
    }
   }
   previous={position,vertices};
  }
  assert.ok(observedBreak);
  assert.equal(scene.nextMode,'dodge');assert.equal(scene.next.players[seat].age,0);
  const next=scene.next.players[seat].inputReceipts.filter(r=>r.act==='dodge'&&r.status==='started');
  assert.equal(next.length,1);assert.equal(next[0].tick,scene.recovery+1);
 }finally{actors.forEach(a=>a.release())}
});
