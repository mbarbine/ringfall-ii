// Native athlete surfaces. All uniforms and textures belong to the fitted
// actor. Keep the skin, cloth and referee in one linear-light PBR pipeline.
import {BufferGeometry,InterleavedBuffer,InterleavedBufferAttribute} from "three/webgpu";
import {abs,attribute,cameraViewMatrix,dot,float,lightTargetDirection,materialColor,materialNormal,
 materialRoughness,mix,normalView,normalViewGeometry,positionGeometry,positionView,positionViewDirection,
 positionWorld,reference,smoothstep,step,texture,uniform,uniformArray,uv,varying,vec2,vec3,vec4,wgslFn} from "three/tsl";
import * as kit from "./gpu-arena-kit.js";
import * as textile from "./gpu-arena-textile.js";
import * as face from "./gpu-arena-face.js";

// WebGPU guarantees eight vertex buffer slots. Fold immutable pattern data
// into a single stream. The CPU's live normal, position, load and compression
// arrays and the actor's original geometry are never copied or repacked.
export function fittedGeometry(source){
 const geometry=new BufferGeometry();
 for(const key of ["index","drawRange","groups","morphAttributes","morphTargetsRelative","boundingBox","boundingSphere"])
  geometry[key]=source[key];
 geometry.attributes={...source.attributes};
 const names=["limbWeight","kitWeight","athleteSurface"];
 if(source.hasAttribute("clothPattern"))names.push("clothPattern");
 const count=source.attributes.position.count;
 const stride=names.reduce((sum,key)=>sum+source.attributes[key].itemSize,0);
 const stream=new InterleavedBuffer(new Float32Array(count*stride),stride);
 let offset=0;
 for(const key of names){
  const attr=source.attributes[key];
  for(let v=0;v<count;v++)for(let c=0;c<attr.itemSize;c++)
   stream.array[v*stride+offset+c]=attr.getComponent(v,c);
  geometry.setAttribute(key,new InterleavedBufferAttribute(stream,attr.itemSize,offset));
  offset+=attr.itemSize;
 }
 return geometry;
}

function shading(surface){
 const contacts=uniformArray(surface.contact.value,"vec3");
 let shade=float(0);
 for(let i=0;i<7;i++){
  const delta=positionWorld.sub(contacts.element(i)),radius=i<2?.29:i<4?.32:i===4?.36:.48;
  const falloff=smoothstep(radius*radius*.09,radius*radius,dot(delta,delta)).oneMinus();
  shade=shade.max(falloff.mul(i<4?.31:.41));
 }
 return varying(reference("value","bool",surface.overlap).select(shade,0));
}

function crest(map,panel){
 if(!map)return vec4(0);
 const front=step(0,panel.z);
 const number=vec2(panel.x.negate().div(.174),panel.y.sub(.684).div(.196)).add(.5);
 const badge=vec2(panel.x.sub(.048),panel.y.sub(.725)).div(.072).add(.5);
 const coord=mix(number,badge,front),limit=abs(coord.sub(.5));
 const clip=smoothstep(.466,.496,limit.x.max(limit.y)).oneMinus();
 const mark=texture(map,vec2(front.oneMinus().add(coord.x.clamp(.01,.99)).mul(.5),coord.y.clamp(.01,.99)));
 return vec4(mark.rgb,mark.a.mul(clip));
}

// WGSL is assembled solely from the fixed roster layers. Keep the fragment
// evaluation shared across the colour, roughness, relief and bounce outputs.
// The outer shell never exposes skin, even at a frayed seam.
function program({chad,mondo,claw,royal,portrait,outer,official,map}){
 const skin=outer?"":face.perspiration+face.sweat+(chad&&portrait?face.chadFace:"")+
  face.complexion+face.beard+(map?face.faceLayer:"  let wetEye = 0.;")+(mondo?face.maskLayer:"");
 return wgslFn(`fn frArenaSurface(
  atlas:vec3f,frLocal:vec3f,frMask:vec3f,frKit:f32,frLimb:vec4f,frDrape:vec4f,
  frTeam:vec3f,frTrim:vec3f,frLayout:f32,frHeight:f32,frFinish:vec4f,frGroom:vec4f,frRegalia:f32,
  frThread:vec4f,frTime:f32,frModern:f32,frFirstBell:f32,frWet:f32,frFabric:f32,frBruises:vec4f,
  frBrow:vec2f,frWear:vec2f,frFresh:vec2f,frHeadInjury:vec2f,frEyeCenter:vec3f,frLook:vec2f,
  frMouth:vec4f,frEyes:vec2f,frIris:vec3f,frLid:vec3f,frPortrait:vec3f,frStamp:f32,
  vMapUv:vec2f,frShade:f32,frFacing:f32,frRough:f32,frTint:vec3f
 ) -> mat3x3f {
  var color = atlas;
  var roughnessFactor = frRough;
  ${kit.base + kit.sportswear + kit.embroidery}
  ${mondo?kit.mondoKit:chad?kit.chadKit:portrait?kit.dalePortrait:""}
  ${royal?kit.royalKit:""}
  ${kit.tailoring}
  ${outer?"skin=0.;":""}
  ${textile.textile}
  ${claw?kit.clawInk:""}
  ${outer?"let film=0.; let dermisMix=0.; let frOil=0.; let wetEye=0.;":skin}
  color*=vec3f(1.)-frShade*vec3f(.90,.98,1.);
  let flush = abs(frMask.z)*frWet*frFirstBell;
  color*=vec3f(1.+.043*flush,1.-.109*flush,1.-.142*flush);
  ${outer?textile.finish:""}
  color*=frTint;
  ${official?kit.official:""}
  ${face.rough}
  let relief = reliefGain+clothRelief+frInk*.00075+frTrimMask*.00051+film*.00045+
    skin*frWet*bead*.00011+dermisMix*.00018+frModern*clothCover*seamDetail*clothGrain*.00013;
  let exposed = skin*(1.-smoothstep(1.25,1.56,frMask.x))*(1.-frShade);
  return mat3x3f(color,vec3f(roughnessFactor,relief,exposed),vec3f(0.));
 }`);
}

const reliefNormal=wgslFn(`fn frRelief(normal:vec3f,view:vec3f,relief:f32) -> vec3f {
  let dx = dpdx(view);
  let dy = dpdy(view);
  let r1 = cross(dy,normal);
  let r2 = cross(normal,dx);
  let det = dot(dx,r1);
  let gradient = dpdx(relief)*r1+dpdy(relief)*r2;
  if(abs(det)>1e-10){return normalize(abs(det)*normal-sign(det)*gradient);}
  return normal;
}`);

export function dress(material,mesh,actor,surface,key,official,outer){
 // bindAthlete owns the lazy canvas print, fitted atlas, original portrait
 // and all controls. Resolve its bindings once, before replacing the skin.
 // No GLSL is compiled or interpreted, and the skin still retires its print.
 const u={};
 mesh.material.onBeforeCompile({uniforms:u,vertexShader:"",fragmentShader:""});
 if(u.frFinish!==surface.finish||!u.frTeam||!u.frTrim||!u.frGroom)
  throw Error("Missing native kit bindings for "+actor.id);
 const bind=(slot,type="float")=>reference("value",type,slot);
 const chad=u.frGroom.value.w>.5,mondo=actor.id==="mondo"&&!actor.creation;
 const portrait=u.frReference?.value,royal=u.frRegalia.value>.5,claw=actor.id==="holly_claw";
 const center=uniform(surface.eyeCenter),height=uniform(u.frHeight.value);
 const pattern=outer?attribute("clothPattern","vec4"):null;
 const local=outer?pattern.xyz:positionGeometry,panel=local.div(height);
 const cut=bind(u.frFinish,"vec4"),wet=bind(u.frWet),modern=bind(u.frModern);
 if(outer&&chad){
  const hem=smoothstep(.026,.104,abs(panel.x)).mul(.056).add(.426);
  material.maskNode=pattern.w.greaterThanEqual(0).or(cut.z.lessThanEqual(.5))
   .or(cut.z.greaterThanEqual(1.5)).or(panel.y.greaterThanEqual(hem));
 }
 let faceColor=vec3(0),stamp=float(0);
 if(portrait){
  const d=center.y.sub(local.y);
  if(!outer){
   const photo=chad?vec2(local.x.mul(1.86).add(.499),float(.922).sub(d.mul(2.30))).clamp(.01,.99):
    vec2(local.x.mul(796).add(d.mul(158)).add(447).mul(.001),
     d.mul(748).sub(local.x.mul(171)).add(104).div(614).oneMinus());
   faceColor=texture(portrait,photo).rgb;
  }
  if(!chad)stamp=texture(portrait,vec2(panel.x.mul(.93).add(.484),
   panel.y.sub(.684).mul(1.19).add(.455)).saturate()).r;
 }
 const eyes=!outer&&material.map?texture(material.map,vec2(.855,.485)).rgb:vec3(0);
 const tint=material.vertexColors&&mesh.geometry.hasAttribute("color")?attribute("color","vec3"):vec3(1);
 material.vertexColors=false;
 const shader=program({chad,mondo,claw,royal,portrait,outer,official,map:material.map});
 const result=shader({
  atlas:materialColor.rgb,frLocal:local,frMask:attribute("athleteSurface","vec3"),
  frKit:attribute("kitWeight","float"),frLimb:attribute("limbWeight","vec4"),
  frDrape:outer?vec4(attribute("clothLoad","vec3"),pattern.w):vec4(0),
  frTeam:uniform(u.frTeam.value),frTrim:uniform(u.frTrim.value),frLayout:uniform(u.frLayout.value),
  frHeight:height,frFinish:cut,frGroom:bind(u.frGroom,"vec4"),frRegalia:uniform(u.frRegalia.value),
  frThread:crest(u.frPrint.value,panel),frTime:bind(u.frTime),frModern:modern,frFirstBell:bind(u.frFirstBell),
  frWet:wet,frFabric:bind(u.frFabric),frBruises:bind(u.frBruises,"vec4"),
  frBrow:bind(u.frBrow,"vec2"),frWear:bind(u.frWear,"vec2"),frFresh:bind(u.frFresh,"vec2"),
  frHeadInjury:bind(u.frHeadInjury,"vec2"),frEyeCenter:center,frLook:bind(u.frLook,"vec2"),
  frMouth:bind(u.frMouth,"vec4"),frEyes:bind(u.frEyes,"vec2"),frIris:bind(u.frIris,"color"),
  frLid:eyes,frPortrait:faceColor,frStamp:stamp,vMapUv:uv(),frShade:shading(surface),
  frFacing:dot(positionViewDirection,normalViewGeometry),frRough:materialRoughness,frTint:tint
 }).toVar("frArenaFinish");
 const colour=result.element(0),finish=result.element(1);
 material.colorNode=vec4(colour,materialColor.a);
 material.roughnessNode=finish.x;
 material.normalNode=reliefNormal(materialNormal,positionView,finish.y);
 if(!outer){
  const down=cameraViewMatrix.transformDirection(vec3(0,-1,0));
  const bounce=colour.mul(vec3(.175,.113,.083)).mul(dot(normalView,down).max(0));
  const glow=dot(normalView,positionViewDirection).saturate().oneMinus().pow(3);
  const edge=vec3(.047,.062,.078).mul(glow).mul(wet.mul(.68).add(.32));
  let returned=bounce.add(edge);
  if(key?.isDirectionalLight){
   const wrap=smoothstep(0,.47,abs(dot(normalView,lightTargetDirection(key)).add(.06))).oneMinus();
   const energy=reference("color","color",key).mul(reference("intensity","float",key));
   returned=returned.add(energy.mul(colour).mul(vec3(.019,.006,.003)).mul(wrap).mul(modern));
  }
  material.emissiveNode=returned.mul(finish.z);
 }
 return material;
}
