// tests/object-strike-contact.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {Box3,BoxGeometry,Group,InstancedMesh,MeshBasicMaterial,Triangle,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {portableContactScene} from '../tools/portable-contact-scenes.mjs';
import {segmentTriangleDistance} from '../tools/segment-triangle-distance.mjs';
const root=process.env.FRWF_RIG_ROOT??fileURLToPath(new URL('..',import.meta.url));
const source=path=>import(pathToFileURL(resolve(root,path)).href);
const {preload,fittedActor}=await source('tools/grip-continuity.mjs');
const {poseCard}=await source('src/ensemble.js');
const {drawEquipment}=await source('src/environment-render.js');
const {chairGrip,chairPalm}=await source('src/object-pose.js');

// Use the shipping asset dimensions and triangles. The measured gap is from
// the prop surface to the recorded leg centreline, not a gameplay collider.
async function propRig(kind){
 const bytes=await readFile(new URL('../public/kit/'+(kind==='chair'?'folding-chair':'galvanized-trash-bin')+'.glb',import.meta.url));
 const raw=(await new GLTFLoader().register(()=>({name:'geometry-only',loadTexture:()=>Promise.resolve(null)}))
  .parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')).scene;
 const box=new Box3().setFromObject(raw,true),center=box.getCenter(new Vector3());
 const scale=(kind==='chair'?.91:.82)/box.getSize(new Vector3()).y;
 raw.scale.multiplyScalar(scale);raw.position.set(-center.x*scale,-box.min.y*scale,-center.z*scale);
 const model=new Group();model.add(raw);
 const helper=()=>new InstancedMesh(new BoxGeometry(),new MeshBasicMaterial(),14);
 const set={models:{[kind]:model},scars:helper(),fragments:helper()};
 const meshes=[];raw.traverse(mesh=>{if(mesh.isMesh)meshes.push(mesh)});
 const triangle=new Triangle(),point=new Vector3(),closest=new Vector3(),size=new Vector3();
 const distance=world=>{
  let minimum=Infinity;model.updateWorldMatrix(true,true);
  for(const mesh of meshes){
   point.copy(world);mesh.worldToLocal(point);const positions=mesh.geometry.getAttribute('position'),index=mesh.geometry.index;
   const scale=mesh.getWorldScale(size).x,count=index?.count??positions.count;
   for(let i=0;i<count;i+=3){
    triangle.a.fromBufferAttribute(positions,index?index.getX(i):i);
    triangle.b.fromBufferAttribute(positions,index?index.getX(i+1):i+1);
    triangle.c.fromBufferAttribute(positions,index?index.getX(i+2):i+2);
    triangle.closestPointToPoint(point,closest);
    minimum=Math.min(minimum,point.distanceTo(closest)*scale);
   }
  }
  return minimum;
 };
 const segmentDistance=(a,b)=>{
  let best={distance:Infinity};model.updateWorldMatrix(true,true);
  for(const [meshIndex,mesh] of meshes.entries()){
   const positions=mesh.geometry.getAttribute('position'),index=mesh.geometry.index,count=index?.count??positions.count;
   for(let i=0;i<count;i+=3){
    triangle.a.fromBufferAttribute(positions,index?index.getX(i):i).applyMatrix4(mesh.matrixWorld);
    triangle.b.fromBufferAttribute(positions,index?index.getX(i+1):i+1).applyMatrix4(mesh.matrixWorld);
    triangle.c.fromBufferAttribute(positions,index?index.getX(i+2):i+2).applyMatrix4(mesh.matrixWorld);
    const result=segmentTriangleDistance(a,b,triangle);
    if(result.distance<best.distance)best={...result,mesh:meshIndex,triangle:i/3};
   }
  }
  return best;
 };
 return {model,set,distance,segmentDistance};
}

const chairControl=[[.1412948494947085,.12615228495729094],[.09581070826068813,.0502778332542671]];
for(const kind of ['chair','bin'])for(const ids of process.env.FRWF_TEST_IDS?[process.env.FRWF_TEST_IDS.split(',')]:
 kind==='bin'?[['chad','dale'],['wrecking_ball','chelsea']]:[['chad','dale']])
for(const seat of [0,1])for(const guarded of [false,true])
test(kind+' sweep '+(kind==='chair'?'preserves its control geometry':'approaches the recorded low-contact leg')+' '+(guarded?'under Guard':'on hit')+' in seat '+(seat+1)+' · '+ids.join('/'),async t=>{
 await preload(ids);const actors=ids.map(fittedActor),prop=await propRig(kind);
 const scene=portableContactScene({kind,seat,ids,outcome:guarded?'guard':'hit'});
 try{
  let impact,measured,gripError=0;
  for(const {m} of scene.frames){
   const before=JSON.stringify(m);poseCard(actors,m);drawEquipment(prop.set,m,actors);assert.equal(JSON.stringify(m),before);
   if(kind==='chair' && m.objects.find(o=>o.kind===kind).owner===seat)for(const side of [-1,1]){
    const palm=new Vector3();assert.ok(chairPalm(actors[seat],side,palm));prop.model.worldToLocal(palm);
    gripError=Math.max(gripError,Math.hypot(palm.y-chairGrip.y,palm.z-chairGrip.z));
   }
   impact=m.events.find(e=>e.t===m.tick&&e.move==='env_'+kind+'_sweep'&&e.outcome);
   if(impact){
    const receiver=actors[1-seat];
    const thigh=receiver.contacts.flatMap(c=>[0,.25,.5,.75,1].map(k=>c.leg.upper.getWorldPosition(new Vector3())
     .lerp(c.leg.lower.getWorldPosition(new Vector3()),k)));
    const shin=receiver.contacts.flatMap(c=>[0,.25,.5,.75,1].map(k=>c.leg.lower.getWorldPosition(new Vector3())
     .lerp(c.leg.tip.getWorldPosition(new Vector3()),k)));
    const points=[...thigh,...shin],legSide=impact.legSide??m.players[1-seat].guardContact?.side;
    const leg=receiver.contacts.find(c=>c.side===legSide)?.leg;
    assert.ok(leg,'The actual receipt/reaction must identify the measured leg');
    const selected=[leg.upper,leg.lower].flatMap((bone,j)=>[0,.25,.5,.75,1].map(k=>bone.getWorldPosition(new Vector3())
     .lerp((j?leg.tip:leg.lower).getWorldPosition(new Vector3()),k)));
    const sampled=Math.min(...selected.map(prop.distance));
    const thighDistance=prop.segmentDistance(leg.upper.getWorldPosition(new Vector3()),leg.lower.getWorldPosition(new Vector3()));
    const shinDistance=prop.segmentDistance(leg.lower.getWorldPosition(new Vector3()),leg.tip.getWorldPosition(new Vector3()));
    const exact=thighDistance.distance<shinDistance.distance?{segment:'thigh',...thighDistance}:{segment:'shin',...shinDistance};
    measured=exact.distance;
    assert.ok(measured<=sampled+1e-10,'Continuous segment distance cannot exceed a five-point sample');
    const anyLeg=Math.min(...points.map(prop.distance));
    const forearm=receiver.contacts.map(c=>c.arm.tip.getWorldPosition(new Vector3()).lerp(c.arm.lower.getWorldPosition(new Vector3()),.45));
    t.diagnostic(JSON.stringify({ids,kind,seat,outcome:impact.outcome,zone:impact.zone,tick:m.tick,
     selectedLegSide:legSide,selectedLegGapM:measured,fivePointGapM:sampled,exact:{segment:exact.segment,method:exact.method,legPoint:exact.first.toArray(),propPoint:exact.second.toArray(),mesh:exact.mesh,triangle:exact.triangle},
     legGapM:anyLeg,shinGapM:Math.min(...shin.map(prop.distance)),forearmGapM:Math.min(...forearm.map(prop.distance)),
     legSide:impact.legSide??null,strikeSide:actors[seat].strikeSide,
     legs:receiver.contacts.map(c=>({side:c.side,gap:Math.min(...[0,.25,.5,.75,1].map(k=>prop.distance(c.leg.lower.getWorldPosition(new Vector3())
      .lerp(c.leg.tip.getWorldPosition(new Vector3()),k))))}))}));
    assert.equal(impact.outcome,guarded?'block':'hit');
    assert.equal(impact.attacker,seat);assert.equal(impact.defender,1-seat);
    // This unchanged chair control is not a new contact qualification.
    if(kind==='chair'&&!process.env.FRWF_TEST_IDS)assert.ok(Math.abs(anyLeg-chairControl[seat][Number(guarded)])<1e-9);
    break;
   }
  }
  assert.ok(impact,'The native sweep must resolve before the geometry is credited');
  if(kind==='bin'){
   assert.ok(measured<.12,'Gap from rendered bin surface to recorded finite leg segments: '+measured+' m');
   assert.ok(measured>0,'The recorded leg centreline must not pass through a prop triangle');
  }
  if(kind==='chair')assert.ok(gripError<.004,'Contact correction must preserve the actual rail docking: '+gripError);
 }finally{actors.forEach(a=>a.release())}
});

for(const seat of [0,1])for(const outcome of ['hit','guard','miss'])
test('bin sweep preserves grips, frame continuity and replay samples · seat '+(seat+1)+' '+outcome,async()=>{
 const ids=['chad','dale'];await preload(ids);
 const scene=portableContactScene({kind:'bin',seat,outcome});
 for(const mode of ['normal','light','reduced']){
  const actors=ids.map(fittedActor),prop=await propRig('bin');
  for(const actor of actors)actor.lightRig=mode==='light';
  const state=(rigs)=>({
   points:['leftHand','rightHand','leftFoot','rightFoot','pelvis'].map(key=>rigs[seat].bones[key].getWorldPosition(new Vector3())),
   position:prop.model.position.clone(),quaternion:prop.model.quaternion.clone()
  });
  const close=(a,b,label)=>{
   for(let i=0;i<a.points.length;i++)assert.ok(a.points[i].distanceTo(b.points[i])<1e-9,label+' fitted joint '+i);
   assert.ok(a.position.distanceTo(b.position)<1e-9,label+' prop position');
   assert.ok(1-Math.abs(a.quaternion.dot(b.quaternion))<1e-12,label+' prop rotation');
  };
  const draw=(rigs,m)=>{poseCard(rigs,m,true,mode==='reduced');drawEquipment(prop.set,m,rigs,mode==='reduced')};
  const selected=new Map();let previous;
  try{
   for(const {m,label} of scene.frames){
    const authority=JSON.stringify(m);draw(actors,m);const first=state(actors);
    draw(actors,m);close(first,state(actors),mode+' repeated tick '+m.tick);
    assert.equal(JSON.stringify(m),authority,'Rendering cannot alter outcome or next input');
    if(m.objects.find(o=>o.kind==='bin').owner===seat){
     for(const [index,key] of ['leftHand','rightHand'].entries()){
      const hand=actors[seat].bones[key].getWorldPosition(new Vector3());prop.model.worldToLocal(hand);
      assert.ok(hand.distanceTo(new Vector3(index?.24:-.24,.52,0))<1e-7,'Both wrists stay on the same dock');
     }
    }
    if(previous&&m.tick>=scene.started){
     assert.ok(first.position.distanceTo(previous.position)<.23,'No prop-position jump through contact or recovery');
     for(let i=0;i<2;i++)assert.ok(first.points[i].distanceTo(previous.points[i])<.20,'No hand-position jump');
     for(let i=2;i<4;i++)assert.ok(first.points[i].distanceTo(previous.points[i])<.09,'Support feet stay bounded');
    }
    if(label)selected.set(m.tick,first);
    previous=first;
   }
   for(const [tick,expected] of selected){
    const frame=scene.frames.find(f=>f.m.tick===tick).m,fresh=ids.map(fittedActor);
    try{
     for(const actor of fresh)actor.lightRig=mode==='light';
     draw(fresh,frame);close(expected,state(fresh),mode+' fresh tick '+tick);
     draw(actors,scene.frames.at(-1).m);draw(actors,frame);
     close(expected,state(actors),mode+' rewind tick '+tick);
    }finally{fresh.forEach(actor=>actor.release())}
   }
  }finally{actors.forEach(actor=>actor.release())}
 }
});

for(const kind of ['chair','bin'])for(const seat of [0,1])for(const outcome of ['hit','guard'])
for(const spacing of kind==='chair'?[.9,1.3,1.5]:[1.5])
test(kind+' thrust keeps both handles and reaches the body lane · seat '+(seat+1)+' '+outcome+' at '+spacing+' m',async t=>{
 const scene=portableContactScene({kind,seat,outcome,verb:'thrust',spacing});
 await preload(scene.ids);
 const actors=scene.ids.map(fittedActor),prop=await propRig(kind);
 const attacker=actors[seat],receiver=actors[1-seat];
 let previous,maxStep=0,measured;
 try{
  for(const {m} of scene.frames){
   if(m.tick<scene.started-1||m.tick>scene.recovery)continue;
   const before=JSON.stringify(m);
   poseCard(actors,m);drawEquipment(prop.set,m,actors);
   assert.equal(JSON.stringify(m),before);
   for(const side of [-1,1]){
    const hand=new Vector3();
    if(kind==='chair'){
     assert.ok(chairPalm(attacker,side,hand));prop.model.worldToLocal(hand);
     assert.ok(Math.hypot(hand.y-chairGrip.y,hand.z-chairGrip.z)<1e-6);
    }else{
     attacker.bones[side<0?'leftHand':'rightHand'].getWorldPosition(hand);prop.model.worldToLocal(hand);
     assert.ok(hand.distanceTo(new Vector3(side*.24,.52,0))<1e-6);
    }
   }
   if(previous)maxStep=Math.max(maxStep,previous.distanceTo(prop.model.position));
   previous=prop.model.position.clone();
   if(m.tick!==scene.impact)continue;
   const point=bone=>bone.getWorldPosition(new Vector3());
   assert.equal(scene.contact.zone,outcome==='hit'?'body':'guard');
   const torso=prop.segmentDistance(point(receiver.bones.pelvis),point(receiver.bones.chest)).distance;
   const guard=Math.min(...receiver.contacts.map(c=>prop.segmentDistance(point(c.arm.lower),point(c.arm.tip)).distance));
   // A nearby seat triangle can hide a chair leg passing through the
   // receiver. These fixtures face along +/-Z, so test the far edge too.
   if(kind==='chair'){
    const bounds=new Box3().setFromObject(prop.model,true);
    const chest=point(receiver.bones.chest);
    const beyond=seat?chest.z-bounds.min.z:bounds.max.z-chest.z;
    assert.ok(beyond<.065,'Chair extends past the chest plane by '+beyond+' m');
   }
   measured=outcome==='hit'?torso:guard;
   t.diagnostic(JSON.stringify({kind,seat,outcome,torso,guard,zone:scene.contact?.zone}));
  }
  assert.ok(maxStep<.23,'Unexpected prop jump at startup, contact or recovery');
  assert.ok(measured<.09,'Distance from the mesh to the responding body or guard segment in metres '+measured);
 }finally{actors.forEach(actor=>actor.release())}
});
