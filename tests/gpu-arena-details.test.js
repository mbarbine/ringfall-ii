import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {DirectionalLight,Mesh,MeshStandardMaterial,PlaneGeometry,Scene,Texture} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {fittedActor} from "../tools/grip-continuity.mjs";
import art from "../src/data/visuals.json" with {type:"json"};
import {canvasMarks} from "../src/canvas-marks.js";
import {fitFibres} from "../src/filaments.js";
import {buildGallery} from "../src/gallery.js";
import {installNativeMaterials} from "../src/gpu-arena-nodes.js";
import {venues} from "../src/league.js";
import {uniform} from "../src/stands.js";

async function stockModel(url){
 const bytes=await readFile(new URL("../public"+url,import.meta.url));
 return (await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),"")).scene;
}
function graph(root){
 const all=new Set();
 root.traverse(node=>all.add(node));
 return [...all];
}
const holds=(nodes,object)=>nodes.some(n=>n.object===object||n.value===object);
const has=(nodes,name)=>nodes.some(n=>n.code?.startsWith("fn "+name+"("));

test("the skinned offset used by native grooms is valid for every shipped hair mesh",async()=>{
 const models=new Set(Object.values(art.fighters).map(record=>record.model));
 let grooms=0;
 for(const url of models){
  const scene=await stockModel(url);
  scene.traverse(mesh=>{
   if(mesh.material?.name!=="hair")return;
   grooms++;
   const head=mesh.skeleton.bones.findIndex(bone=>bone.name==="head");
   const {skinWeight,skinIndex}=mesh.geometry.attributes;
   assert(head>=0);
   for(let i=0;i<skinWeight.count;i++){
    if(skinIndex.getX(i)!==head||skinWeight.getX(i)!==1||skinWeight.getY(i)!==0||
       skinWeight.getZ(i)!==0||skinWeight.getW(i)!==0)
     assert.fail("Supported grooms require a single head influence at "+url+" vertex "+i);
   }
  });
 }
 assert(grooms>0);
});

test("Dale's long locks and his fitted ribbons share support, clock, reduced motion and jaw controls",()=>{
 const actor=fittedActor("dale"),scene=new Scene(),gear=[];
 const groom=actor.hairMotion,hair=groom.mesh;
 scene.add(actor.root);
 hair.material.map=new Texture();
 const motion=fitFibres(actor.root,actor.bones.head,hair,actor.surfaces[0],gear,actor.id);
 const ribbon=gear[0],originalGroom=hair.material,originalFibre=ribbon.material;
 const uniforms={};
 originalFibre.onBeforeCompile({uniforms,vertexShader:"",fragmentShader:""});
 const native=installNativeMaterials({scene,actors:[actor],key:new DirectionalLight()});
 try{
  const locks=graph(hair.material.positionNode),tips=graph(ribbon.material.positionNode);
  assert(has(locks,"frGroom"));assert(has(tips,"frRibbon"));
  for(const stream of [locks,tips]){
   assert(has(stream,"frHairContact"));
   assert(holds(stream,groom));
   for(const field of Object.values(groom.contacts))assert(holds(stream,field));
  }
  assert(holds(locks,groom.gravity));assert(holds(locks,groom.modern));
  assert(holds(locks,groom.clock));assert(holds(locks,groom.amplitude));
  assert(holds(locks,actor.bones.head.matrixWorld));
  assert(holds(tips,actor.surfaces[0].jaw));
  assert(holds(tips,uniforms.flowTime));assert(holds(tips,uniforms.motionGain));
  motion(actor,null,48,false,true);
  assert.equal(uniforms.motionGain.value,0);assert.equal(uniforms.flowTime.value,.8);
  motion(actor,null,49,true,false);assert.equal(ribbon.visible,false);
  assert.equal(hair.material.map,originalGroom.map);
  assert.equal(hair.material.alphaToCoverage,true);
  assert(hair.material.emissiveNode);
 }finally{
  native.dispose();
  assert.equal(hair.material,originalGroom);assert.equal(ribbon.material,originalFibre);
  for(const mesh of gear){mesh.removeFromParent();mesh.material.dispose();mesh.geometry.dispose();}
  originalGroom.map.dispose();actor.release();
 }
});

test("the native gallery borrows the fitted face, tour print, moving wash and original seat matrix",async()=>{
 const crowd=await stockModel("/characters/crowd.611818cc7545.glb");
 const scene=new Scene(),gallery=buildGallery(scene,crowd,venues.dome,"dome",true);
 const batches=scene.children.filter(mesh=>mesh.userData.galleryRig);
 const [batch]=batches,source=batch.material,bind=source.onBeforeCompile;
 let wash,eye,disposed=0;
 const atlas=new Texture();
 atlas.addEventListener("dispose",()=>disposed++);
 source.onBeforeCompile=shader=>{
  bind(shader);
  wash=shader.uniforms.fanWash;
  eye=shader.uniforms.fanEye.value;
  shader.uniforms.fanMerch.value=atlas;
 };
 const native=installNativeMaterials({scene,actors:[]});
 try{
  assert.equal(native.counts.crowd,batches.length);assert(batches.length>1);
  const colour=graph(batch.material.colorNode),bounce=graph(batch.material.emissiveNode);
  assert(has(colour,"frTerrace"));assert(holds(colour,atlas));assert(holds(colour,eye));
  assert(holds(bounce,wash));
  assert(bounce.some(n=>n.attribute?.data===batch.instanceMatrix&&n.attribute.offset===12));
  assert.equal(batch.geometry.attributes.fanAngles.data,batch.geometry.attributes.fanBody.data);
 }finally{
  native.dispose();assert.equal(disposed,0);assert.equal(batch.material,source);
  atlas.dispose();gallery.release();
 }
});

test("the lazily created mat atlas still honours the blood switch, ages with the event and survives restoration",()=>{
 const scene=new Scene(),marks=canvasMarks(scene);
 const m={version:39,tick:45,options:{seed:418001},spots:[{x:0,z:0,t:0,angle:.9}]};
 const context={save(){},restore(){},translate(){},beginPath(){},rect(){},clip(){},ellipse(){},fill(){}};
 const original=globalThis.document;
 try{
  globalThis.document={createElement:()=>({getContext:()=>context})};
  marks.draw(m,false,venues.dome);
 }finally{
  if(original===undefined)delete globalThis.document;
  else globalThis.document=original;
 }
 const [mesh]=scene.children,source=mesh.material,atlas=source.map;
 let retired=0;
 atlas.addEventListener("dispose",()=>retired++);
 const native=installNativeMaterials({scene,actors:[]});
 try{
  assert(!mesh.visible);assert.equal(mesh.material.map,atlas);
  assert(graph(mesh.material.roughnessNode).some(n=>n.getAttributeName?.()==="color"));
  marks.draw(m,true,venues.dome);assert(mesh.visible);
  const fresh=mesh.geometry.attributes.color.getX(0);
  marks.draw({...m,tick:1200},true,venues.dome);
  assert(mesh.geometry.attributes.color.getX(0)<fresh);
  marks.draw(m,false,venues.dome);assert(!mesh.visible);assert.equal(mesh.geometry.drawRange.count,0);
 }finally{
  native.dispose();assert.equal(mesh.material,source);assert.equal(retired,0);
  marks.release();assert.equal(retired,1);
 }
});

test("a guest's orange kit and stride are installed and restored separately from terrace spectators",()=>{
 const scene=new Scene(),mesh=new Mesh(new PlaneGeometry(),new MeshStandardMaterial());
 const original=mesh.material;
 uniform(mesh);scene.add(mesh);
 const source=mesh.material,native=installNativeMaterials({scene,actors:[]});
 try{
  assert(mesh.material.colorNode);
  assert.notEqual(mesh.material,source);
  assert.equal(native.counts.crowd,0);
 }finally{
  native.dispose();assert.equal(mesh.material,source);
  mesh.geometry.dispose();source.dispose();original.dispose();
 }
});
