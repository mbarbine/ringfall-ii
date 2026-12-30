import assert from "node:assert/strict";
import test from "node:test";
import {DirectionalLight,Scene,Texture} from "three";
import WGSLNodeParser from "three/src/renderers/webgpu/nodes/WGSLNodeParser.js";
import {fittedActor,preload} from "../tools/grip-continuity.mjs";
import {wardrobe} from "../src/ultra.js";
import {installNativeMaterials} from "../src/gpu-arena-nodes.js";

// These tests follow the actual TSL dependency graph from the assigned
// material, including the live uniforms. They do not emulate a GPU compiler.
function graph(root){
 const all=new Set();
 root.traverse(node=>all.add(node));
 return [...all];
}
function invocation(material){
 const all=graph(material.colorNode);
 const call=all.find(node=>node.functionNode?.code?.startsWith("fn frArenaSurface("));
 assert(call,"the skin shader must reach the assigned diffuse colour");
 const fn=new WGSLNodeParser().parseFunction(call.functionNode.code);
 assert.deepEqual(fn.inputs.map(x=>x.name),Object.keys(call.parameters));
 assert(graph(material.normalNode).includes(call),"relief must follow the same printed material");
 assert(graph(material.roughnessNode).includes(call),"wear and wetness must share the same masks");
 return {code:call.functionNode.code,inputs:call.parameters};
}
function linked(node,source){
 return graph(node).some(n=>n.object===source||n.value===source);
}

// The 960 tick 12 comparison for seed 418001 exposed a solid black cloth
// covering the patterned body. Check the outer layer on the real fitted
// triangle stream, including real vertices both inside and outside the tape.
function checkCut(mesh,height){
 const {clothPattern,kitWeight,limbWeight}=mesh.geometry.attributes;
 let stripe=0,field=0,shirt=0;
 for(let i=0;i<clothPattern.count;i++){
  if(kitWeight.getX(i)<.98)continue;
  const x=Math.abs(clothPattern.getX(i)/height),y=clothPattern.getY(i)/height;
  if(y>.306&&y<.53){
   const line=Math.abs(y-.367-x*.38),distance=Math.min(line,Math.abs(line-.019));
   if(distance<.002)stripe++;
   if(distance>.017)field++;
  }
  if(y>.58&&y<.78&&limbWeight.getW(i)>.98)shirt++;
 }
 assert(stripe>10&&field>100&&shirt>100,JSON.stringify({stripe,field,shirt}));
}

for(const [slot,id] of ["chad","dale"].entries()){
 test(id+" keeps its Render Lab thigh tape, jersey and fitted portrait on the native material",t=>{
  const scene=new Scene(),actor=fittedActor(id),surface=actor.surfaces[0];
  t.after(()=>actor.release());
  scene.add(actor.root);
  const skin=surface.mesh,cloth=actor.ringwear.cloth;
  const atlas=new Texture(),portrait=new Texture(),print=new Texture();
  const originals=[skin,cloth].map(mesh=>[mesh,mesh.material,mesh.geometry]);
  let retired=0;
  for(const map of [atlas,portrait,print])map.addEventListener("dispose",()=>retired++);
  // Headless fixtures omit images and the canvas. Inject sampler identities
  // in the same fitted closure used by the browser, without replacing it.
  skin.material.map=cloth.material.map=atlas;
  const bind=skin.material.onBeforeCompile;
  skin.material.onBeforeCompile=(shader,...args)=>{
   bind(shader,...args);
   shader.uniforms.frReference={value:portrait};
   shader.uniforms.frPrint.value=print;
  };
  const native=installNativeMaterials({scene,actors:[actor],key:new DirectionalLight()});
  t.after(()=>native.dispose());
  const cut=wardrobe(418001,id,slot);
  assert.equal(cut,slot===0?2:3);
  surface.finish.value.z=cut;
  surface.firstBell.value=1;
  assert.equal(native.counts.cloth,1);
  checkCut(cloth,skin.geometry.boundingBox.max.y);
  for(const [mesh,,source] of originals){
   const {code,inputs}=invocation(mesh.material);
   assert.equal(inputs.frFinish.object,surface.finish);
   assert.equal(inputs.frFinish.object.value.z,cut);
   assert.equal(inputs.frFirstBell.object,surface.firstBell);
   assert.equal(inputs.frFabric.object,surface.fabric);
   assert.equal(inputs.frBruises.object,surface.bruises);
   assert.equal(inputs.frGroom.object,surface.grooming);
   assert.equal(inputs.frFresh.object,surface.fresh);
   assert.equal(inputs.frWear.object,surface.wear);
   assert.equal(inputs.frKit.getAttributeName(),"kitWeight");
   assert.equal(inputs.frLimb.getAttributeName(),"limbWeight");
   assert.equal(mesh.material.map,atlas);
   assert(linked(inputs.frThread,print));
   assert.match(code,/cut = frFinish\.z/);
   assert.match(code,/chevron = abs\(y-\.367-x\*\.38\)/);
   assert.match(code,/color=mix\(color,tights,lower\)/);
   assert.match(code,/color=mix\(color,dyeTone,cling/);
   assert.match(code,/frTrimMask=mix\(frTrimMask,twill,lower\)/);
   assert.match(code,/frWear\[si\]\*frGroom\.y/);
   const attrs=mesh.geometry.attributes;
   assert.equal(attrs.position,source.attributes.position);
   assert.equal(attrs.normal,source.attributes.normal);
   assert.equal(attrs.skinWeight,source.attributes.skinWeight);
   assert.equal(attrs.limbWeight.data,attrs.kitWeight.data);
   for(const key of ["limbWeight","kitWeight","athleteSurface","clothPattern"]){
    if(!attrs[key])continue;
    for(let i=0;i<attrs[key].count;i+=313)for(let c=0;c<attrs[key].itemSize;c++)
     assert.equal(attrs[key].getComponent(i,c),source.attributes[key].getComponent(i,c));
   }
   if(mesh===cloth){
    assert.equal(attrs.clothLoad,source.attributes.clothLoad);
    assert(graph(inputs.frLocal).some(n=>n.getAttributeName?.()==="clothPattern"));
    assert(graph(inputs.frDrape).some(n=>n.getAttributeName?.()==="clothLoad"));
    assert.match(code,/clothRelief\+=\.0021\*fold/);
    if(id==="chad")assert(linked(mesh.material.maskNode,surface.finish));
    if(id==="dale")assert(linked(inputs.frStamp,portrait));
   }else{
    assert.equal(attrs.kitCompression,source.attributes.kitCompression);
    assert(linked(inputs.frPortrait,portrait));
    assert(linked(inputs.frLid,atlas));
    assert.match(code,/wetEye = 1\.-skinCover/);
    assert.match(code,id==="chad"?/faceOval/:/beardZone/);
   }
  }
  native.dispose();
  for(const [mesh,material,geometry] of originals){
   assert.equal(mesh.material,material);assert.equal(mesh.geometry,geometry);
  }
  assert.equal(retired,0);
 });
}

test("Mondo keeps the shoulder dyes and fitted mask with cutouts on his own skin",async t=>{
 await preload(["mondo"]);
 const actor=fittedActor("mondo"),scene=new Scene();
 t.after(()=>actor.release());scene.add(actor.root);
 const native=installNativeMaterials({scene,actors:[actor]});
 try{
  const body=invocation(actor.surfaces[0].mesh.material);
  assert.match(body.code,/leather = smoothstep/);
  assert.match(body.code,/cutout = min\(hole,mouth\)/);
  assert.match(body.code,/mix\(dye,atlas,emblem\)/);
  assert.doesNotMatch(body.code,/faceOval/);
 }finally{native.dispose();}
});
