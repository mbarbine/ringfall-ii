import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import {installNativeMaterials} from "../src/gpu-arena-nodes.js";
import {nativeFilm} from "../src/gpu-arena-film.js";
import {contactShadows} from "../src/contact-shadows.js";
import {houseLight} from "../src/house-light.js";
import {seatShadows} from "../src/terrace.js";
import {venueProbe} from "../src/venue-probe.js";

const value=value=>({value});
function actor(scene){
 const geo=new T.BoxGeometry(.42,1.72,.2);geo.computeBoundingBox();
 geo.setAttribute("athleteSurface",new T.Float32BufferAttribute(new Float32Array(geo.attributes.position.count*3),3));
 const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({map:new T.Texture(),roughness:.71}));
 scene.add(mesh);
 return {id:"chad",surfaces:[{mesh,wet:value(.2),wear:value(new T.Vector2()),headInjury:value(new T.Vector2()),jaw:value(.2),
  look:value(new T.Vector2()),iris:value(new T.Color(0x503429)),eyeCenter:new T.Vector3(.035,1.5,.065),fabric:value(.18),
  face:{mouth:value(new T.Vector4()),eyes:value(new T.Vector2()),fit:{y:.77,z:.06,unit:.001}}}]};
}
function build(){
 const scene=new T.Scene();
 contactShadows(scene);houseLight(scene);seatShadows(scene,[{yaw:0,x:1,z:1,level:.2}]);
 return {scene,actors:[actor(scene),actor(scene)],decoration:{ref:{rig:actor(scene)}}};
}

test("native materials bind dynamic surfaces, both shadow types, referee and moving haze without retiring borrowed maps",()=>{
 const arena=build(),skin=arena.actors[0].surfaces[0].mesh,source=skin.material;
 const borrowed=[];arena.scene.traverse(mesh=>{if(mesh.material)borrowed.push([mesh,mesh.material]);});
 let originals=0,adapted=0;
 source.addEventListener("dispose",()=>originals++);source.map.addEventListener("dispose",()=>originals++);
 const installed=installNativeMaterials(arena);
 assert.deepEqual(installed.counts,{athletes:2,officials:1,cloth:0,crowd:0,beams:2,shadows:2});
 assert(skin.material.isMeshStandardNodeMaterial&&skin.material.roughnessNode&&skin.material.colorNode);
 assert.equal(skin.material.map,source.map);
 assert.equal(typeof nativeFilm,"function");
 for(const [mesh,original] of borrowed){
  assert(!mesh.material.isShaderMaterial);
  if(mesh.material!==original)mesh.material.addEventListener("dispose",()=>adapted++);
 }
 installed.dispose();installed.dispose();
 assert.equal(adapted,7);assert.equal(originals,0);
 for(const [mesh,original] of borrowed)assert.equal(mesh.material,original);
});

test("an unsupported native shader restores every prior material before fallback",()=>{
 const arena=build(),source=arena.actors[0].surfaces[0].mesh.material;
 arena.scene.add(new T.Mesh(new T.BoxGeometry(),new T.ShaderMaterial()));
 assert.throws(()=>installNativeMaterials(arena),/Unsupported arena shader/);
 assert.equal(arena.actors[0].surfaces[0].mesh.material,source);
});

test("native reflection probe uses filterable half float, detaches and disposes once",()=>{
 const scene=new T.Scene(),renderer={backend:{isWebGPUBackend:true}};
 const generated=new T.Texture();
 let type,constructs=0,retired=0,released=0,sourceReleased=0;
 class Probe{
  constructor(input){assert.equal(input,renderer);constructs++;}
  fromEquirectangular(source){
   type=source.type;assert(source.image.data instanceof Uint16Array);
   source.addEventListener("dispose",()=>sourceReleased++);
   return {texture:generated,dispose(){retired++;}};
  }
  dispose(){released++;}
 }
 const probe=venueProbe(renderer,scene,Probe);
 probe("dome",true);
 assert.equal(type,T.HalfFloatType);assert.equal(scene.environment,generated);
 probe("dome",false);assert.equal(scene.environment,null);
 probe("dome",true);assert.equal(constructs,1);
 probe.dispose();probe.dispose();
 assert.equal(scene.environment,null);assert.equal(released,1);assert.equal(retired,1);assert.equal(sourceReleased,1);
});
