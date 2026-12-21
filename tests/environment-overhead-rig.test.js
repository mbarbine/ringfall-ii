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
 assert.ok(load.pitch<-.7&&hit.pitch>.6);
 assert.ok(load.midpoint.y-hit.midpoint.y>.12,'hands lower into the contact');
 assert.ok(m.events.some(e=>e.outcome==='hit'&&e.move===`env_${kind}_overhead`),'authoritative hit at the sampled pose');
});
