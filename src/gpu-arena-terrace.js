// Fetch the exact seated variant's fitting, painted tour shirts, and show
// wash from terrace.js. Retain the three packed motion fields and one draw
// per variant. No extra CPU update of spectator poses or atlas pixels.
import {InterleavedBufferAttribute,MeshStandardNodeMaterial} from "three/webgpu";
import {abs,attribute,cameraViewMatrix,cos,cross,dot,float,floor,instancedBufferAttribute,materialColor,
 mix,normalLocal,normalView,positionGeometry,positionLocal,reference,sign,sin,smoothstep,step,texture,
 uniform,uv,varying,vec2,vec3,vec4,wgslFn} from "three/tsl";

const outfit=wgslFn(`fn frTerrace(
 base:vec3f,fanCloth:vec3f,fanStyle:vec4f,fanShade:vec3f,fanEye:vec2f,transfer:vec4f) -> vec3f {
  var color=base;
  let h=fanCloth.y;
  let w=abs(fanCloth.x);
  let variant=fanStyle.w;
  var cuff=mix(.525,.679,smoothstep(.068,.109,w));
  let yoke=min(.844-.031*(1.-smoothstep(.013,.068,w)),h-fanStyle.y-.013);
  let sleeveEnd=.04*smoothstep(.12,.17,w);
  cuff+=sleeveEnd;
  if(h>cuff && h<yoke && (w<.109 || h<.8)) {
    let trim=1.-smoothstep(.004,.009,min(h-cuff,yoke-h));
    let band=step(.58,fanStyle.w)*(1.-smoothstep(.007,.011,abs(h-.696)));
    let crest=(1.-smoothstep(.012,.016,length(fanCloth.xy-vec2f(.041,.743))))*step(.04,fanCloth.z);
    let fold=.043*sin(h*173.+sin(fanCloth.x*54.)*1.65);
    let rib=sin(h*527.+w*34.);
    let collar=smoothstep(.738,.812,h)*smoothstep(.021,.044,w);
    let stripe=step(.79,fanStyle.w)*smoothstep(.2,.65,sin(203.*w+fold));
    let printMark=step(fanStyle.w,.32)*smoothstep(.041,.054,fanCloth.z)*
      (1.-smoothstep(.006,.011,abs(length(vec2f(w,h-.696))-.036)));
    let tee=fanShade*(.63+fold+.022*rib+.12*collar-.16*stripe);
    color=mix(tee,vec3f(.66,.56,.44),max(select(0.,max(printMark,max(.5*crest,.37*band)),variant>.67),.26*trim));
    if(variant<.67 && h>.561 && h<.793 && w<.111 && fanCloth.z>.012){
      color=mix(color,transfer.rgb*(.73+fold),transfer.a*smoothstep(.012,.036,fanCloth.z));
    }
  } else if(h<.51) {
    color=mix(color,vec3f(.021,.036,.064),.38);
    let denim=mix(vec3f(.011,.018,.027),vec3f(.071,.101,.155),fract(variant*12.39));
    let fade=.16*sin(83.*h+12.*w)+.12*sin(123.*w);
    let knee=exp(-pow(abs(h-.28)*16.,2.));
    let grain=sin(h*315.+w*95.)*sin(w*210.);
    color=mix(color,denim*(.84+fade+knee*(.22+.14*grain)),.57);
    if(h<.09){
      let sole=1.-smoothstep(.01,.018,h);
      let sock=smoothstep(.044,.056,h)*(1.-smoothstep(.064,.074,h));
      let lace=smoothstep(.009,.026,fanCloth.z)*smoothstep(.73,.91,sin(h*689.+w*28.));
      color=mix(vec3f(.017,.021,.03),vec3f(.28,.27,.22),max(.44*sole,sock*(.27+.46*lace)));
    }
  } else if(h>.85 && color.r<.14) {
    color+=vec3f(.033,.015,.009);
  }
  // Head-relative sockets, brows, lips and temples on each variant.
  let face=fanStyle.xyz;
  if(face.y>-.01 && w<.073){
    let d=vec2f(abs(face.x),face.y-fanEye.y);
    let front=smoothstep(.016,.039,face.z);
    let orbit=length((d-vec2f(fanEye.x,0.))/vec2f(.014,.009));
    let brow=length((d-vec2f(fanEye.x,.009-.19*d.x))/vec2f(.013,.0026));
    let eye=length((d-vec2f(fanEye.x,0.))/vec2f(.006,.0022));
    let lips=length(vec2f(d.x,d.y+1.96*fanEye.x-.08*d.x)/vec2f(.012,.0029));
    let stubble=smoothstep(.55,.61,fract(variant*6.7))*(1.-smoothstep(-.044,-.021,d.y-.28*d.x));
    var tone=mix(color,vec3f(.38,.192,.102),.10);
    tone*=1.-.25*(1.-smoothstep(.5,1.27,orbit))-.42*stubble;
    tone=mix(tone,vec3f(.023,.012,.009),.74*(1.-smoothstep(.64,1.4,min(brow,eye))));
    tone=mix(tone,vec3f(.087,.016,.012),.68*(1.-smoothstep(.41,1.18,lips)));
    color=mix(color,tone,front);
    let crop=fract(variant*4.38);
    let roots=.015+crop*.013+.0023*sin(face.x*188.+variant*12.);
    let hairline=mix(-.021,roots,smoothstep(-.021,.049,face.z));
    let sideburn=smoothstep(.032,.047,d.x)*(1.-smoothstep(.028,.048,face.z));
    let hairMask=smoothstep(hairline-.002,hairline+.002,d.y+.024*sideburn);
    var hair=mix(vec3f(.018,.011,.009),vec3f(.167,.087,.034),fract(variant*7.13));
    hair*=.83+.12*sin(378.*face.x+sin(131.*face.y))+.04*sin(639.*face.z);
    color=mix(color,hair,hairMask*.91);
  }
  // The bank of seats is lit by reflected arena light and cool spill.
  color*=vec3f(.63,.66,.76)*(1.-.17*variant);
  return color;
}`);

function hinge(p,axis,angle){
 const c=cos(angle),s=sin(angle);
 return p.mul(c).add(cross(axis,p).mul(s)).add(axis.mul(dot(axis,p)).mul(c.oneMinus()));
}

function transfer(merch,cloth,variant){
 if(!merch)return vec4(0);
 const index=floor(variant.mul(8/.67)).min(7);
 const shirt=vec2(cloth.x.mul(4.94),float(.68).sub(cloth.y).mul(4.67)).add(.5).clamp(.013,.987);
 const coord=vec2(index.mod(4),floor(index.div(4))).add(shirt).mul(vec2(.25,.5));
 return texture(merch,vec2(coord.x,coord.y.oneMinus()));
}

function bindings(source){
 const uniforms={};
 source.onBeforeCompile({uniforms,vertexShader:"",fragmentShader:""});
 return uniforms;
}

export function nativeTerrace(material,mesh){
 const rig=mesh.userData.galleryRig,u=bindings(mesh.material);
 const angles=attribute("fanAngles","vec4"),forward=attribute("fanForward","vec4");
 const body=attribute("fanBody","vec4"),kit=attribute("fanKit","vec4");
 const X=vec3(1,0,0),Y=vec3(0,1,0),Z=vec3(0,0,1);
 const pos=positionGeometry,cloth=pos.div(rig.height),h=cloth.y;
 const neck=uniform(u.fanNeck.value),style=vec4(pos.sub(neck).div(rig.height),kit.w);
 const pelvis=vec3(0,rig.height*.51,0),hips=smoothstep(.25,.53,h);
 const turn=smoothstep(-.036,.009,style.y).mul(uv().x.add(uv().y).saturate().oneMinus());
 const elbows=[],curl=[],lift=[],yaw=[];
 for(const [i,arm] of [rig.left,rig.right].entries()){
  const weight=i?uv().y:uv().x,joint=uniform(arm.elbow),shoulder=uniform(arm.shoulder);
  const lever=smoothstep(joint.y.sub(.045),joint.y.add(.045),pos.y).oneMinus();
  elbows.push([joint,uniform(arm.axis),i?angles.w:angles.z,weight.mul(lever)]);
  curl.push([shoulder,X,(i?forward.y:forward.x).negate(),weight]);
  lift.push([shoulder,Z,i?angles.y:angles.x,weight]);
  yaw.push([shoulder,Y,i?forward.w:forward.z,weight]);
 }
 const joints=[...elbows,...curl,...lift,...yaw];
 material.setupPosition=function(builder){
  for(const [pivot,axis,angle,weight] of joints){
   positionLocal.assign(mix(positionLocal,pivot.add(hinge(positionLocal.sub(pivot),axis,angle)),weight));
   normalLocal.assign(mix(normalLocal,hinge(normalLocal,axis,angle),weight));
  }
  positionLocal.assign(mix(positionLocal,neck.add(hinge(positionLocal.sub(neck),Y,body.z)),turn));
  const seated=hinge(hinge(positionLocal.sub(pelvis),X,body.x),Z,body.y);
  positionLocal.assign(mix(positionLocal,pelvis.add(seated),hips));
  positionLocal.addAssign(vec3(0,smoothstep(.08,.53,h).negate(),
   smoothstep(.08,.24,h).mul(1.12).sub(smoothstep(.24,.51,h).mul(1.68))).mul(body.w));
  return MeshStandardNodeMaterial.prototype.setupPosition.call(this,builder);
 };
 const base=material.vertexColors?materialColor.rgb.mul(attribute("color","vec3")):materialColor.rgb;
 material.vertexColors=false;
 const shirt=transfer(u.fanMerch.value,cloth,kit.w);
 const colour=outfit(base,cloth,style,kit.rgb,uniform(u.fanEye.value),shirt).toVar("frSeatedFan");
 material.colorNode=vec4(colour,materialColor.a);
 // Read the translation column of the existing instanced matrix. Its XZ
 // coordinates identify a seat even when a cutaway hides the spectator.
 const seat=instancedBufferAttribute(new InterleavedBufferAttribute(mesh.instanceMatrix,4,12)).xz;
 const wash=reference("value","vec3",u.fanWash);
 const west=dot(seat,vec2(.49,.63)).sub(wash.x.mul(.57));
 const east=dot(seat,vec2(-.56,.44)).add(wash.x.mul(.48));
 const spill=vec3(.085,.105,.135).add(vec3(.086,.255,.51).mul(smoothstep(.38,1,cos(west))))
  .add(vec3(.47,.172,.075).mul(smoothstep(.48,1,sin(east))));
 const bounce=varying(spill.mul(hips.mul(.38).add(.62)).mul(wash.y.mul(.45).add(wash.z.mul(.42)).add(1)));
 const house=cameraViewMatrix.transformDirection(vec3(-.55,.59,.44));
 material.emissiveNode=bounce.mul(colour.mul(.75).add(.011)).mul(abs(dot(normalView,house)).mul(.77).add(.23));
 return material;
}

// The run-in spectator uses a separate rig and stride in stands.js.
export function nativeVisitor(material,source){
 const u=bindings(source);
 const point=positionGeometry,kit=point.sub(uniform(u.kitOrigin.value)).div(uniform(u.kitSize.value));
 const shoe=smoothstep(.080,.133,kit.y).oneMinus(),side=sign(point.x);
 const stride=reference("value","float",u.stride).mul(side);
 const leg=smoothstep(.01,.48,kit.y).oneMinus();
 material.setupPosition=function(builder){
  const last=side.mul(.145).add(point.x.sub(side.mul(.166)).mul(.65));
  positionLocal.assign(vec3(mix(point.x,last,shoe),
   point.y.sub(shoe.mul(.038).mul(smoothstep(.013,.07,kit.y))).add(leg.mul(.12).mul(stride.negate().max(0))),
   point.z.mul(shoe.mul(.35).oneMinus()).add(leg.mul(.32).mul(stride))));
  return MeshStandardNodeMaterial.prototype.setupPosition.call(this,builder);
 };
 const torso=kit.y.greaterThan(.47).and(kit.y.lessThan(.79)).and(abs(kit.x.sub(.5)).lessThan(.31));
 const fabric=mix(vec3(.88,.26,.024),vec3(.10,.023,.008),step(.6,kit.y).mul(step(kit.y,.66)));
 const base=material.vertexColors?materialColor.rgb.mul(attribute("color","vec3")):materialColor.rgb;
 material.vertexColors=false;
 material.colorNode=vec4(torso.select(fabric,base),materialColor.a);
 return material;
}

export function nativeMatMarks(material){
 const pool=smoothstep(.23,1,attribute("color","vec3").r);
 const wet=smoothstep(.78,.995,materialColor.a);
 material.roughnessNode=mix(.93,.34,pool.mul(wet));
 return material;
}
