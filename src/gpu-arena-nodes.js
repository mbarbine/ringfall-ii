// Loaded only for a native WebGPU device. Node graphs borrow the original
// maps, fitted geometry, rig uniforms and crowd attributes. GLSL materials
// stay available for a loss recovery or independent WebGL comparison.
import {MeshStandardNodeMaterial,MeshBasicNodeMaterial,PMREMGenerator,GPUTimer} from "three/webgpu";
import {abs,attribute,dot,float,length,materialColor,materialRoughness,mix,
 normalView,positionGeometry,positionLocal,positionViewDirection,reference,sign,sin,smoothstep,
 step,uniform,uv,vec2,vec3} from "three/tsl";
import {dress,fittedGeometry} from "./gpu-arena-athlete.js";
import {nativeFibres,nativeGroom} from "./gpu-arena-groom.js";
import {nativeMatMarks,nativeTerrace,nativeVisitor} from "./gpu-arena-terrace.js";
import {venueProbe} from "./venue-probe.js";

export const probe=(renderer,scene)=>venueProbe(renderer,scene,PMREMGenerator);
export const gpuTimer=renderer=>renderer.backend.device?.features.has("timestamp-query")?new GPUTimer(renderer):null;
const bind=(source,type="float")=>reference("value",type,source);
const fade=(start,end,value)=>smoothstep(start,end,value).oneMinus();
const sourceKeys=["name","color","map","alphaMap","alphaTest","alphaToCoverage","transparent","opacity","blending","side",
 "roughness","metalness","normalMap","normalScale","roughnessMap","metalnessMap","vertexColors",
 "depthTest","depthWrite","fog","toneMapped","polygonOffset","polygonOffsetFactor","polygonOffsetUnits"];
function settings(material){
 return Object.fromEntries(sourceKeys.filter(k=>material[k]!==undefined).map(k=>[k,material[k]]));
}

// Offset the two sides of the fitted lip seam before bone transforms, so
// the original teeth and jaw stay registered in side and reverse angles.
function facePosition(s){
 const mask=attribute("athleteSurface","vec3"),pos=positionGeometry,center=uniform(s.eyeCenter);
 const mouth=bind(s.face.mouth,"vec4"),eyes=bind(s.face.eyes,"vec2"),fit=s.face.fit;
 const below=center.y.sub(pos.y);
 const lower=smoothstep(.045,.09,below).mul(smoothstep(-.067,-.011,pos.z.sub(center.z)))
  .mul(fade(.17,.24,below)).mul(mask.x.min(1)).mul(smoothstep(.02,.45,mouth.z).mul(-.8).add(1));
 const jaw=lower.mul(bind(s.jaw));
 const wear=bind(s.wear,"vec2"),sideWear=mix(wear.x,wear.y,step(0,mask.z));
 const swelling=smoothstep(.21,.91,sideWear).mul(bind(s.firstBell));
 const offset=vec3(mask.z.mul(.0072).mul(swelling),jaw.mul(-.015),abs(mask.z).mul(.005).mul(swelling).sub(jaw.mul(.005)));
 if(!fit)return offset;
 const p=vec3(pos.x,float(fit.y).sub(pos.y),pos.z.sub(fit.z)).div(fit.unit);
 const x=abs(p.x),side=sign(p.x),front=smoothstep(-39,-18,p.z);
 const lip=front.mul(fade(27,54,x)).mul(fade(8,36,abs(p.y)));
 const bend=mouth.x.add(side.mul(mouth.w)),lift=smoothstep(4,31,x).mul(lip);
 const across=uv().x.mul(1024).sub(857.6),outer=uv().y.oneMinus().mul(1024).sub(528.7);
 const bottom=mix(smoothstep(71,75,across),fade(26,40,abs(across.sub(3.3))),step(120,abs(outer)));
 const gap=mouth.z.mul(fade(9,27,x)).mul(lip),grin=mouth.x.max(0),eyeY=below.div(fit.unit);
 const cheek=fade(.09,1,length(vec2(x.sub(42).div(31),eyeY.sub(32).div(34)))).mul(front);
 const brow=fade(.2,1,length(vec2(x.sub(32).div(34),eyeY.add(18).div(19)))).mul(front);
 const lid=fade(.1,1,length(vec2(x.sub(34).div(23),eyeY.sub(9).div(13)))).mul(front);
 const liftLid=lid.mul(mouth.y.mul(1.6).add(eyes.y.mul(1.1))).mul(smoothstep(0,5,eyeY));
 const move=vec3(
  p.x.div(27).clamp(-1,1).mul(lip).mul(grin.mul(6.3).add(mouth.z.mul(1.4))),
  lift.mul(bend).mul(11.1).add(gap.mul(float(6.5).sub(float(16.2).sub(grin.mul(6.85)).mul(bottom))))
   .add(cheek.mul(mouth.y).mul(5.6)).add(liftLid).add(brow.mul(eyes.x.mul(5.8).add(side.mul(mouth.w).mul(6)))),
  cheek.mul(mouth.y).mul(4.5).sub(lift.mul(grin).mul(3.7)).sub(bottom.mul(gap).mul(1.2)));
 const expressive=mask.x.greaterThan(.95).and(mask.x.lessThan(1.1)).and(mouth.y.max(mouth.z).greaterThan(0));
 return offset.add(expressive.select(move.mul(fit.unit),vec3(0)));
}

function athleteMaterial(mesh,actor,surface,key,official,outer){
 const material=new MeshStandardNodeMaterial(settings(mesh.material));
 // Plain, unfitted assets have neither a fitted shader nor a cloth pattern.
 if(!surface.finish&&!mesh.geometry.hasAttribute("kitWeight")){
  material.colorNode=materialColor;
  material.roughnessNode=materialRoughness;
  return material;
 }
 try{
  const move=outer?null:facePosition(surface);
  const compression=mesh.geometry.hasAttribute("kitCompression")?attribute("kitCompression","vec3"):null;
  material.setupPosition=function(builder){
   if(move)positionLocal.addAssign(move);
   const position=MeshStandardNodeMaterial.prototype.setupPosition.call(this,builder);
   if(compression)positionLocal.addAssign(compression);
   return position;
  };
  return dress(material,mesh,actor,surface,key,official,outer);
 }catch(error){material.dispose();throw error;}
}

function detailed(mesh,binder,...args){
 const material=new MeshStandardNodeMaterial(settings(mesh.material));
 try{return binder(material,...args);}
 catch(error){material.dispose();throw error;}
}

function translucent(mesh,counts){
 const src=mesh.material,u=src.uniforms;
 const material=new MeshBasicNodeMaterial(settings(src));
 if(u?.tint){
  material.uniforms=u;
  material.colorNode=bind(u.tint,"color");
  if(u.glow){
   const chord=dot(normalView,positionViewDirection).max(0);
   const fade=smoothstep(0,.8,uv().y).mul(uv().y.mul(.75).add(.25));
   const ray=sin(uv().x.mul(87.9646)).mul(.09).add(.86).add(sin(uv().x.mul(144.513)).mul(.05));
   material.opacityNode=bind(u.glow).mul(fade).mul(ray).mul(chord.mul(chord));
  }else{
   const beam=sin(uv().y.mul(Math.PI));
   material.opacityNode=beam.mul(beam).mul(uv().y.mul(.03).add(.016));
  }
  counts.beams++;
 }else if(mesh.isInstancedMesh&&mesh.geometry.hasAttribute("uv")&&mesh.geometry.type==="PlaneGeometry"){
  const coord=uv().mul(2).sub(1),alpha=dot(coord,coord).oneMinus().max(0);
  const weighted=mesh.geometry.hasAttribute("weight");
  material.colorNode=weighted?vec3(.026,.019,.024):vec3(.01,.008,.019);
  material.opacityNode=weighted?alpha.mul(alpha).mul(attribute("weight","float")):alpha.mul(.68);
  counts.shadows++;
 }else{
  material.dispose();
  throw Error("Unsupported arena shader on "+(mesh.name||mesh.geometry.type));
 }
 return material;
}

export function installNativeMaterials(arena){
 const counts={athletes:0,officials:0,cloth:0,crowd:0,beams:0,shadows:0};
 const owned=[],restore=[];
 const replace=(mesh,material)=>{
  restore.push([mesh,mesh.material,mesh.geometry]);owned.push(material);mesh.material=material;
  if(mesh.geometry.hasAttribute("kitWeight")){
   mesh.geometry=fittedGeometry(mesh.geometry);owned.push(mesh.geometry);
  }
 };
 const dispose=()=>{
  for(const [mesh,material,geometry] of restore){
   mesh.material=material;mesh.geometry=geometry;
  }
  for(const resource of owned)resource.dispose();
  owned.length=restore.length=0;
 };
 try{
  const ref=arena.decoration?.ref?.rig;
  for(const actor of [...arena.actors,...(ref?[ref]:[])]){
   for(const surface of actor.surfaces){
    replace(surface.mesh,athleteMaterial(surface.mesh,actor,surface,arena.key,actor===ref,false));
    counts[actor===ref?"officials":"athletes"]++;
   }
   const groom=actor.hairMotion;
   if(groom?.mesh)replace(groom.mesh,detailed(groom.mesh,nativeGroom,groom,arena.key));
   if(actor!==ref&&actor.ringwear?.cloth){
    const mesh=actor.ringwear.cloth;
    replace(mesh,athleteMaterial(mesh,actor,actor.surfaces[0],arena.key,false,true));counts.cloth++;
   }
  }
  arena.scene.traverse(mesh=>{
   if(mesh.userData.galleryRig){
    replace(mesh,detailed(mesh,nativeTerrace,mesh));counts.crowd++;
   }else if(mesh.material?.isShaderMaterial)replace(mesh,translucent(mesh,counts));
   else if(mesh.material&&Object.hasOwn(mesh.material,"customProgramCacheKey")){
    switch(mesh.material.customProgramCacheKey()){
     case "frwf-hair-filaments-4":replace(mesh,detailed(mesh,nativeFibres,mesh.material));break;
     case "frwf-wet-canvas-1":replace(mesh,detailed(mesh,nativeMatMarks));break;
     case "frwf-away-1":replace(mesh,detailed(mesh,nativeVisitor,mesh.material));break;
    }
   }
  });
  return {counts,dispose};
 }catch(error){dispose();throw error;}
}
