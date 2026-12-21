import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {BoxGeometry,InstancedMesh,MeshBasicMaterial,Vector3} from 'three';
import {buildActor} from '../src/actors.js';
import {poseCard} from '../src/ensemble.js';
import {drawEquipment} from '../src/environment-render.js';
import {createMatch,step} from '../src/simulation.js';
import art from '../src/data/visuals.json' with {type:'json'};

async function rig(path){
 const b=await readFile(new URL('../public'+path,import.meta.url));
 return (await new GLTFLoader().register(()=>({name:"node-geometry-only",loadTexture:()=>Promise.resolve(null)})).parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'')).scene;
}

for(const [kind,path] of [['chair','/kit/folding-chair.glb'],['bin','/kit/galvanized-trash-bin.glb']])
test(kind+' overhead loads and lands in the same fitted prop and hand poses',async()=>{
 const actors=await Promise.all(['chad','dale'].map(async id=>buildActor(id,await rig(art.fighters[id].model))));
 const model=await rig(path);
 const helper=()=>new InstancedMesh(new BoxGeometry(),new MeshBasicMaterial(),14);
 const set={models:{[kind]:model},scars:helper(),fragments:helper()};
 const m=createMatch({mode:'singles',ids:['chad','dale'],venue:'dome',seed:17});
 const [a,b]=m.players,o=m.objects.find(p=>p.kind===kind);
 Object.assign(a,{x:o.x,z:o.z-.5,outside:true,angle:0,stamina:100});
 Object.assign(b,{x:o.x,z:o.z+1,outside:true,angle:Math.PI,stamina:100});
 const run=(input={})=>step(m,{0:input,1:{}});
 run({act:'prop'});for(let i=0;i<20;i++)run();
 run({act:'punch',guard:true});
 const sample=age=>{
  while(a.age<age&&a.mode==='attack')run();
  poseCard(actors,m);drawEquipment(set,m,actors);
  const left=actors[0].bones.leftHand.getWorldPosition(new Vector3());
  const right=actors[0].bones.rightHand.getWorldPosition(new Vector3());
  const midpoint=left.clone().lerp(right,.5);
  assert.ok([left,right,midpoint,model.position].every(v=>v.toArray().every(Number.isFinite)));
  assert.equal(model.visible,true);
  return {midpoint,pitch:model.rotation.x,age:a.age};
 };
 const load=sample(14),hit=sample(23);
 assert.equal(hit.age,23);
 assert.ok(kind==="chair"?load.pitch>.8&&hit.pitch<.17:load.pitch<-.7&&hit.pitch>.6);
 assert.ok(load.midpoint.y-hit.midpoint.y>.12,'hands lower into the contact');
 assert.ok(m.events.some(e=>e.outcome==='hit'&&e.move===`env_${kind}_overhead`),'authoritative hit at the sampled pose');
});

const names=['head','chest','leftHand','rightHand','leftFoot','rightFoot'];
const getShape=actor=>names.map(name=>actor.bones[name].getWorldPosition(new Vector3())
 .distanceTo(actor.bones.pelvis.getWorldPosition(new Vector3())));
const maxDelta=(one,two)=>Math.max(...one.map((n,i)=>Math.abs(n-two[i])));

for(const kind of ["chair","bin"])for(const seat of [0,1])for(const [verb,press] of [
 ['sweep',{act:'punch'}],['overhead',{act:'punch',guard:true}],['hurl',{act:'throw'}],
])test(`${kind} ${verb}: fitted held frames and visible receiver articulation (seat ${seat+1})`,async()=>{
 const {chairGrip,chairPalm}=await import('../src/object-pose.js');
 const ids=['chad','dale'];
 const sources=await Promise.all(ids.map(id=>rig(art.fighters[id].model)));
 const actors=ids.map((id,i)=>buildActor(id,sources[i]));
 const controlActors=ids.map((id,i)=>buildActor(id,sources[i]));
 const model=await rig(kind==='chair'?'/kit/folding-chair.glb':'/kit/galvanized-trash-bin.glb');
 const helper=()=>new InstancedMesh(new BoxGeometry(),new MeshBasicMaterial(),14);
 const set={models:{[kind]:model},scars:helper(),fragments:helper()};
 const setup=()=>{
  const m=createMatch({mode:'singles',ids,venue:'dome',seed:17});
  const [a,b]=[m.players[seat],m.players[1-seat]];
  const o=m.objects.find(p=>p.kind===kind);
  const sign=seat===0?1:-1;
  Object.assign(a,{x:o.x,z:o.z-.5*sign,outside:true,angle:seat?Math.PI:0,stamina:100});
  Object.assign(b,{x:o.x,z:o.z+1*sign,outside:true,angle:seat?0:Math.PI,stamina:100});
  const run=(input={})=>step(m,{[seat]:input,[1-seat]:{}});
  run({act:'prop'});for(let i=0;i<20;i++)run();
  return {m,run};
 };
 const {m,run}=setup(), control=setup();
 const id='env_'+kind+'_'+verb;
 let heldFrames=0,releaseTick=null,hit=null,reaction=0,gripGap=0;
 // Compare against the same character, placement, and clock without a hit.
 // A damage receipt or root-only translation cannot satisfy this test.
 for(let frame=0;frame<70;frame++){
  run(frame===1?press:{});
  control.run();
  const obj=m.objects.find(o=>o.kind===kind);
  if(obj.owner===seat||hit||m.events.some(e=>e.type==='gear-hit')){
   poseCard(actors,m);poseCard(controlActors,control.m);drawEquipment(set,m,actors);
  }
  if(obj.owner===seat){
   heldFrames++;
   if(kind==="chair")for(const side of [-1,1]){
    const point=new Vector3();
    assert.ok(chairPalm(actors[seat],side,point));
    model.worldToLocal(point);
    assert.ok(Math.abs(point.x)>.045&&Math.abs(point.x)<.164,`palm must remain on straight rail: ${point.x}`);
    gripGap=Math.max(gripGap,Math.hypot(point.y-chairGrip.y,point.z-chairGrip.z));
   }
  } else if(obj.releasedFrom===seat) releaseTick??=m.tick;
  hit??=m.events.find(e=>e.type==='gear-hit'&&(e.moveId??e.move)===id);
  if(hit&&m.tick>=hit.t&&m.tick<=hit.t+12)
   reaction=Math.max(reaction,maxDelta(getShape(actors[1-seat]),getShape(controlActors[1-seat])));
 }
 // Check the landmarks against the real asset, not just our own grip constant.
 let radialMin=Infinity,radialMax=0;
 model.traverse(node=>{
  const attr=node.geometry?.getAttribute('position');
  if(!attr)return;
  for(let i=0;i<attr.count;i++){
   const x=attr.getX(i),y=attr.getY(i),z=attr.getZ(i);
   if(Math.abs(x-.129)>.004||Math.abs(y-.905)>.016||Math.abs(z+.153)>.017)continue;
   const r=Math.hypot(y-chairGrip.y,z-chairGrip.z);
   radialMin=Math.min(radialMin,r);radialMax=Math.max(radialMax,r);
  }
 });
 if(kind==='chair')assert.ok(radialMin<.015&&radialMax>.010,'the dock is inside the modeled tubular top rail');
 assert.ok(heldFrames>=8);
 if(kind==='chair')assert.ok(gripGap<.004,`maximum dock error: ${gripGap} m`);
 assert.equal(hit?.target,1-seat);
 assert.ok(reaction>.04,`opponent shape departure vs no attack: ${reaction} m`);
 assert.equal(releaseTick!==null,verb==='hurl');
});
