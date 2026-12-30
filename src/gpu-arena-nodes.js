// Loaded only for a native WebGPU device. Node graphs borrow the original
// maps, fitted geometry, rig uniforms and crowd attributes. GLSL materials
// stay available for a loss recovery or independent WebGL comparison.
import {Color,Vector3,MeshStandardNodeMaterial,MeshBasicNodeMaterial,PMREMGenerator,GPUTimer} from "three/webgpu";
import {abs,attribute,cos,cross,dot,exp,float,fract,fwidth,length,materialColor,mix,normalLocal,
 normalView,positionGeometry,positionLocal,positionViewDirection,reference,sign,sin,smoothstep,
 step,texture,uniform,uv,vec2,vec3,vec4} from "three/tsl";
import {fighters} from "./league.js";
import {printKit} from "./fight-kit.js";
import {venueProbe} from "./venue-probe.js";

export const probe=(renderer,scene)=>venueProbe(renderer,scene,PMREMGenerator);
export const gpuTimer=renderer=>renderer.backend.device?.features.has("timestamp-query")?new GPUTimer(renderer):null;
const bind=(source,type="float")=>reference("value",type,source);
const fade=(start,end,value)=>smoothstep(start,end,value).oneMinus();
const sourceKeys=["name","color","map","alphaMap","alphaTest","transparent","opacity","blending","side",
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
 const offset=vec3(0,jaw.mul(-.015),jaw.mul(-.005));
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
 const move=vec3(
  p.x.div(27).clamp(-1,1).mul(lip).mul(grin.mul(6.3).add(mouth.z.mul(1.4))),
  lift.mul(bend).mul(11.1).add(gap.mul(float(6.5).sub(float(16.2).sub(grin.mul(6.85)).mul(bottom))))
   .add(cheek.mul(mouth.y).mul(5.6)).add(brow.mul(eyes.x.mul(5.8).add(side.mul(mouth.w).mul(6)))),
  cheek.mul(mouth.y).mul(4.5).sub(lift.mul(grin).mul(3.7)).sub(bottom.mul(gap).mul(1.2)));
 return offset.add(move.mul(fit.unit).mul(step(.95,mask.x)).mul(fade(1,1.1,mask.x)));
}

function officialSuit(base,height){
 const suit=positionGeometry.div(height),w=abs(suit.x),h=suit.y,ink=vec3(.01,.013,.021);
 const cuff=mix(.556,.733,smoothstep(.126,.154,w));
 const lower=fade(.14,.143,w).mul(fade(cuff.sub(.002),cuff,h));
 const shirt=step(cuff,h).mul(fade(.874,.88,h)).mul(float(1).sub(step(.853,h).mul(fade(.05,.054,w))));
 const stripe=smoothstep(.21,.26,abs(fract(suit.x.mul(31).add(.5)).sub(.5)));
 const collar=fade(.058,.063,length(vec2(suit.x,h.sub(.867).mul(1.48))));
 const uniformTop=mix(vec3(.80,.81,.79),ink,stripe.max(collar));
 return mix(mix(base.mul(vec3(.68,.54,.46)),ink,lower),uniformTop,shirt);
}

function athleteMaterial(s,official){
 const source=s.mesh.material;
 const material=new MeshStandardNodeMaterial(settings(source));
 const move=facePosition(s);
 material.setupPosition=function(builder){
  positionLocal.addAssign(move);
  return MeshStandardNodeMaterial.prototype.setupPosition.call(this,builder);
 };
 const pos=positionGeometry,mask=attribute("athleteSurface","vec3"),center=uniform(s.eyeCenter);
 const wet=bind(s.wet),look=bind(s.look,"vec2"),iris=bind(s.iris,"color");
 const eye=vec2(pos.x.sub(sign(pos.x).mul(center.x)),pos.y.sub(center.y)).mul(1720).div(center.y.max(1.15));
 const q=eye.sub(vec2(look.x.mul(1.85),.15)),radius=length(q),aa=fwidth(radius).clamp(.32,2);
 const pupil=mix(vec3(.003,.004,.006),iris.mul(.76),smoothstep(2.24,aa.add(2.52),radius));
 const globe=mix(pupil,vec3(.35,.32,.29),smoothstep(float(5.4).sub(aa.mul(.4)),aa.mul(.4).add(5.7),radius));
 const glint=q.sub(vec2(1.5,1.6));
 const closed=smoothstep(.13,.53,look.y.add(eye.y.mul(.052).clamp(-.4,.4))).mul(smoothstep(0,.3,look.y));
 const arch=eye.x.mul(eye.x).div(240).saturate().oneMinus();
 const lid=mix(arch.mul(3.45).sub(.26),float(-4),closed);
 const cover=closed.max(smoothstep(lid.sub(.35),lid.add(.35),eye.y))
  .max(fade(-5,-3.6,eye.y));
 const lidTint=source.map?texture(source.map,vec2(.855,.485)).rgb.mul(.82):vec3(.32,.16,.091);
 const eyeColour=mix(globe.add(exp(dot(glint,glint).mul(-1.67)).mul(.28)),lidTint,cover);
 const side=step(0,pos.x),wear=bind(s.wear,"vec2"),bruise=bind(s.headInjury,"vec2");
 const cheek=abs(mask.z).saturate();
 const stain=cheek.mul(mix(wear.x,wear.y,side).saturate());
 const injury=cheek.mul(mix(bruise.x,bruise.y,side).saturate());
 const skin=mask.x.add(mask.y).saturate(),socket=step(1.5,mask.x);
 const edge=dot(normalView,positionViewDirection).saturate().oneMinus().pow(3);
 const diffuse=materialColor.rgb.mul(vec3(1.0,.975,.958)).add(vec3(.036,.009,.004).mul(edge).mul(skin));
 const flushed=mix(diffuse,vec3(.109,.034,.053),injury.mul(.53));
 const tone=mix(flushed,vec3(.168,.009,.014),stain.mul(.86));
 const colour=official?officialSuit(tone,s.mesh.geometry.boundingBox.max.y):tone;
 material.colorNode=vec4(mix(colour,eyeColour,socket),materialColor.a);
 material.roughnessNode=mix(float(.78).sub(skin.mul(wet.mul(.31).add(.12))).sub(stain.mul(.14)).max(.29),
  float(.21),socket.mul(cover.oneMinus()));
 return material;
}

function clothMaterial(actor,owned){
 const mesh=actor.ringwear.cloth,material=new MeshStandardNodeMaterial(settings(mesh.material));
 const id=actor.id,record=fighters[id]??fighters.chad,creation=actor.creation;
 const print=printKit(id,creation,record,Math.max(0,Object.keys(fighters).indexOf(id)));
 const pattern=attribute("clothPattern","vec4"),load=attribute("clothLoad","vec3");
 const panel=pattern.xyz.div(Math.max(.5,actor.surfaces[0].mesh.geometry.boundingBox.max.y));
 const team=uniform(new Color(creation?.color??record.palette.primary));
 const trim=uniform(new Color(creation?.trim??record.palette.emissive));
 const edge=abs(pattern.w),binding=fade(.004,float(.0053).add(fwidth(edge)),edge);
 const seam=fade(.0003,fwidth(edge).add(.00072),abs(edge.sub(.0065)));
 const fabric=bind(actor.surfaces[0].fabric),top=step(0,pattern.w);
 const worn=mix(materialColor.rgb,team,top.mul(.24));
 let dyed=mix(mix(worn,team.mul(.27),binding.mul(.67)),trim,seam.mul(.47));
 if(print){
  owned.push(print);
  const front=step(0,panel.z);
  const number=vec2(panel.x.negate().div(.174),panel.y.sub(.684).div(.196)).add(.5);
  const badge=vec2(panel.x.sub(.048),panel.y.sub(.725)).div(.072).add(.5);
  const coord=mix(number,badge,front),limit=abs(coord.sub(.5));
  const clip=fade(.466,.496,limit.x.max(limit.y));
  const mark=texture(print,vec2(front.oneMinus().add(coord.x.clamp(.01,.99)).mul(.5),coord.y.clamp(.01,.99)));
  dyed=mix(dyed,mark.rgb,mark.a.mul(clip).mul(top));
 }
 const fold=smoothstep(-3.6,-1.7,load.z).mul(.4).add(.6);
 material.colorNode=vec4(dyed.mul(fold).mul(float(1).sub(fabric.mul(.12))),materialColor.a);
 material.roughnessNode=float(.88).sub(load.x.saturate().mul(.12)).add(load.y.saturate().mul(.06));
 return material;
}

function hinge(p,axis,angle){
 const c=cos(angle),s=sin(angle);
 return p.mul(c).add(cross(axis,p).mul(s)).add(axis.mul(dot(axis,p)).mul(c.oneMinus()));
}

// UV0 holds each arm's original influence. These transforms run before the
// instance transform, keeping one draw per crowd variant.
function crowdMaterial(mesh){
 const rig=mesh.userData.galleryRig,material=new MeshStandardNodeMaterial(settings(mesh.material));
 const angles=attribute("fanAngles","vec4"),forward=attribute("fanForward","vec4");
 const body=attribute("fanBody","vec4"),kit=attribute("fanKit","vec4");
 const X=vec3(1,0,0),Y=vec3(0,1,0),Z=vec3(0,0,1);
 const pos=positionGeometry,h=pos.y.div(rig.height);
 const neck=uniform(new Vector3(...rig.head).sub(new Vector3(0,.124,0)));
 const pelvis=vec3(0,rig.height*.51,0);
 const joints=[];
 for(const [i,arm] of [rig.left,rig.right].entries()){
  const weight=i?uv().y:uv().x;
  const joint=uniform(arm.elbow),shoulder=uniform(arm.shoulder);
  joints.push([joint,uniform(arm.axis),i?angles.w:angles.z,weight.mul(fade(joint.y.sub(.045),joint.y.add(.045),pos.y))],
   [shoulder,X,(i?forward.y:forward.x).negate(),weight],[shoulder,Z,i?angles.y:angles.x,weight],[shoulder,Y,i?forward.w:forward.z,weight]);
 }
 const hips=smoothstep(.25,.53,h);
 joints.push([neck,Y,body.z,smoothstep(-.036,.009,pos.y.sub(neck.y).div(rig.height)).mul(uv().x.add(uv().y).saturate().oneMinus())],
  [pelvis,X,body.x,hips],[pelvis,Z,body.y,hips]);
 material.setupPosition=function(builder){
  for(const [pivot,axis,angle,weight] of joints){
   positionLocal.assign(mix(positionLocal,pivot.add(hinge(positionLocal.sub(pivot),axis,angle)),weight));
   normalLocal.assign(mix(normalLocal,hinge(normalLocal,axis,angle),weight));
  }
  positionLocal.addAssign(vec3(0,smoothstep(.08,.53,h).negate(),
   smoothstep(.08,.24,h).mul(1.12).sub(smoothstep(.24,.51,h).mul(1.68))).mul(body.w));
  return MeshStandardNodeMaterial.prototype.setupPosition.call(this,builder);
 };
 const w=abs(pos.x).div(rig.height);
 const shirt=smoothstep(.52,.54,h).mul(fade(.79,.815,h)).mul(fade(.118,.155,w));
 const base=material.vertexColors?materialColor.rgb.mul(attribute("color","vec3")):materialColor.rgb;
 material.vertexColors=false;
 material.colorNode=vec4(mix(base,kit.rgb,shirt),materialColor.a);
 return material;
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
 const replace=(mesh,material)=>{restore.push([mesh,mesh.material]);owned.push(material);mesh.material=material;};
 const dispose=()=>{
  for(const [mesh,material] of restore)mesh.material=material;
  for(const resource of owned)resource.dispose();
  owned.length=restore.length=0;
 };
 try{
  const ref=arena.decoration?.ref?.rig;
  for(const actor of [...arena.actors,...(ref?[ref]:[])]){
   for(const surface of actor.surfaces){
    replace(surface.mesh,athleteMaterial(surface,actor===ref));
    counts[actor===ref?"officials":"athletes"]++;
   }
   if(actor!==ref&&actor.ringwear?.cloth){
    replace(actor.ringwear.cloth,clothMaterial(actor,owned));counts.cloth++;
   }
  }
  arena.scene.traverse(mesh=>{
   if(mesh.userData.galleryRig){
    replace(mesh,crowdMaterial(mesh));counts.crowd++;
   }else if(mesh.material?.isShaderMaterial)replace(mesh,translucent(mesh,counts));
  });
  return {counts,dispose};
 }catch(error){dispose();throw error;}
}
