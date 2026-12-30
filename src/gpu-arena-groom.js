// Native counterpart of closeup.js and filaments.js. Both the skinned
// locks and the separate head-local ribbons reference the same contact
// field. Position nodes also drive the renderer's shadow passes.
import {abs,attribute,dot,float,fwidth,lightTargetDirection,materialColor,modelViewMatrix,
 modelWorldMatrix,normalView,normalViewGeometry,positionGeometry,positionLocal,positionViewDirection,
 reference,sin,smoothstep,uniform,uv,varying,vec3,vec4,wgslFn} from "three/tsl";

const link=(owner,type="float")=>reference("value",type,owner);
const comb=wgslFn(`fn frComb(p:vec3f,a:vec3f,b:vec3f,radius:f32) -> vec3f {
 let span=b-a;
 let u=clamp(dot(p-a,span)/max(.00001,dot(span,span)),0.,1.);
 let radial=p-a-u*span;
 let dist=length(radial);
 return p+radial*(clamp(radius-dist,0.,.14)/max(.001,dist));
}`);
const clear=wgslFn(`fn frHairContact(
 point:vec3f,restX:f32,bend:f32,model:mat4x4f,ownHip:vec3f,ownChest:vec3f,
 otherHip:vec3f,otherHead:vec3f,radii:vec3f) -> vec3f {
 if(bend<0.){return point;}
 let upRow=vec3f(model[0].y,model[1].y,model[2].y);
 let norm2=max(1.e-6,dot(upRow,upRow));
 let worldHair=(model*vec4f(point,1.)).xyz;
 var clearHair=frComb(worldHair,ownHip,ownChest,radii.x);
 if(radii.y>0.){clearHair=frComb(clearHair,otherHip,otherHead,radii.y);}
 let basis=mat3x3f(model[0].xyz,model[1].xyz,model[2].xyz);
 let moved=point+transpose(basis)*(clearHair-worldHair)*(bend/norm2);
 let sink=max(0.,radii.z+.007-dot(upRow,moved)-model[3].y);
 let tangentX=vec3f(1.,0.,0.)-upRow*upRow.x/norm2;
 return moved+upRow*(sink/norm2)+tangentX*min(.105,sink*.43)*inverseSqrt(norm2)*tanh(restX*37.);
}`,[comb]);

function withContact(point,bend,u){
 return clear(point,positionGeometry.x,bend,modelWorldMatrix,link(u.frOwnHip,"vec3"),
  link(u.frOwnChest,"vec3"),link(u.frOtherHip,"vec3"),link(u.frOtherHead,"vec3"),link(u.frRadii,"vec3"));
}

const ribbon=wgslFn(`fn frRibbon(
 p:vec3f,fibre:vec3f,jawOpen:f32,flowTime:f32,motionGain:f32,sway:vec2f,gravity:vec3f,
 liftLeft:vec3f,liftRight:vec3f,tension:f32) -> vec4f {
 if(fibre.z<0.){return vec4f(p-vec3f(0.,.015,.005)*fibre.y*jawOpen,-1.);}
 let u=fibre.x;
 let phase=fibre.y+p.x*32.;
 let weight=u*u*(3.-2.*u);
 let pulse=sin(flowTime*4.7+phase-u*4.);
 let flutter=weight*motionGain*(.003+.008*fibre.z)*vec2f(pulse,cos(phase-u*5.+flowTime*3.));
 let drift=flutter+sway*weight*(.11+.85*fibre.z)*(.82+.16*sin(phase));
 let free=p+vec3f(drift.x,0.,drift.y)+(gravity+vec3f(0.,1.,0.))*weight*(.01+.265*fibre.z);
 let wrist=select(liftRight,liftLeft,p.x<0.);
 let bunch=smoothstep(.0,.35,u)*(1.-smoothstep(.36,1.,u));
 let pulled=mix(free,wrist+vec3f(.009*cos(phase),.01*sin(phase),.008*pulse),
   tension*bunch*(.65+.34*smoothstep(-1.,.3,cos(phase))));
 let bend=select(-1.,smoothstep(.1,.7,u)*(1.-bunch*tension),fibre.z>.5 && u>.1);
 return vec4f(pulled,bend);
}`);

export function nativeFibres(material,source){
 const u={};
 source.onBeforeCompile({uniforms:u,vertexShader:"",fragmentShader:""});
 const moved=ribbon(positionGeometry,attribute("fibre","vec3"),link(u.jawOpen),link(u.flowTime),
  link(u.motionGain),link(u.sway,"vec2"),link(u.gravity,"vec3"),link(u.liftLeft,"vec3"),
  link(u.liftRight,"vec3"),link(u.tension)).toVar("frPulled");
 material.positionNode=withContact(moved.xyz,moved.w,u);
 return material;
}

// Offsets are added after the ordinary skinning pass. Every fitted groom is
// rigidly bound to the head, so one bone matrix also turns the offset and the
// strand axis. No extra bone stream or CPU deformation is needed.
const locks=wgslFn(`fn frGroom(
 p:vec3f,sway:vec2f,clock:f32,amplitude:f32,crown:f32,hairLength:f32,gravity:f32,modern:f32,
 model:mat4x4f,skin:mat4x4f) -> mat3x3f {
 let freeEnd=smoothstep(.16,.56,crown-p.y);
 let locks=sin(p.x*82.+p.z*29.+p.y*6.);
 let tips=freeEnd*min(1.,hairLength*2.);
 let lag=(crown-p.y)*8.;
 let shift=sin(clock*4.2+locks*1.6+p.x*31.-lag);
 let drift=sway*tips*(.88+.21*locks+.19*shift)
   +amplitude*tips*vec2f(.013*shift,.009*cos(lag-clock*4.+locks));
 let depthAlong=(crown-p.y)/max(.001,hairLength);
 let parting=p.x+.28*p.z+.005*sin(15.*p.y+locks);
 let hem=depthAlong*step(.4,hairLength);
 let feather=smoothstep(.67,.98,hem);
 let x=drift.x+tips*(.011*locks+.005*sin(p.x*148.-p.y*12.))+
   feather*(.015*sin(parting*61.+shift)+.012*locks);
 let y=tips*.012*sin(p.x*58.+p.z*12.)
   +feather*(.026+.023*sin(parting*82.)+.016*sin(parting*264.)+.24*abs(p.x));
 let basis=mat3x3f(skin[0].xyz,skin[1].xyz,skin[2].xyz);
 let hanging=normalize(-vec3f(model[0].y,model[1].y,model[2].y));
 let down=basis*vec3f(0.,-1.,0.);
 let fall=clamp(crown-p.y-.17,0.,.45);
 let pitch=1.-clamp(dot(hanging,down),0.,1.);
 let sag=gravity*(hanging-down)*freeEnd*(.31+.19*pitch);
 let offset=basis*vec3f(x,y,drift.y)+sag*fall+
   gravity*(basis*vec3f(.021*sign(p.x),0.,-.025))*freeEnd*pitch;
 let growth=basis*vec3f(.09*locks,-1.,-.13+.15*shift*tips)+.86*sag;
 let bend=select(-1.,smoothstep(.12,.68,depthAlong),modern>.5 && hairLength>.37 && freeEnd>.03);
 return mat3x3f(offset,growth,vec3f(parting,hem,bend));
}`);

export function nativeGroom(material,groom,key){
 const mesh=groom.mesh,{bones,boneInverses}=mesh.skeleton;
 const head=bones.findIndex(bone=>bone.name==="head");
 if(head<0)throw Error("Missing fitted groom joint");
 const {min,max}=mesh.geometry.boundingBox;
 const skin=uniform(mesh.bindMatrixInverse).mul(uniform(bones[head].matrixWorld))
  .mul(uniform(boneInverses[head])).mul(uniform(mesh.bindMatrix));
 const motion=locks(positionGeometry,link(groom,"vec2"),link(groom.clock),link(groom.amplitude),
  float(max.y),float(max.y-min.y),link(groom.gravity),link(groom.modern),modelWorldMatrix,skin).toVar("frLocks");
 const point=positionLocal.add(motion.element(0)),part=motion.element(2);
 material.positionNode=groom.long?withContact(point,part.z,groom.contacts):point;
 const cut=varying(part.xy),pixel=fwidth(cut.x);
 const wave=sin(cut.x.mul(319).add(sin(cut.x.mul(92)).mul(1.1))).mul(smoothstep(.003,.012,pixel).oneMinus());
 const wisp=sin(cut.x.mul(1103).add(wave.mul(1.4))).mul(smoothstep(.001,.004,pixel).oneMinus());
 const hem=wave.mul(.035).add(wisp.mul(.024)).add(.943);
 const alpha=smoothstep(hem.sub(.024),hem.add(.014),cut.y).oneMinus();
 let colour=materialColor.rgb.mul(smoothstep(.08,.77,cut.y).mul(.27).add(.86).add(wave.mul(.057)).add(wisp.mul(.041)));
 if(material.map){
  const phase=uv().x.mul(184).add(sin(uv().y.mul(19)).mul(.78));
  const ridge=sin(phase).mul(smoothstep(.9,3.1,fwidth(phase)).oneMinus());
  const ribbon=smoothstep(.50,1,ridge).mul(.082);
  const edge=abs(dot(positionViewDirection,normalViewGeometry)).oneMinus().max(0).pow(2.8);
  const shine=vec3(.043,.037,.030).mul(edge).mul(ridge.mul(.24).add(.75));
  const comb=uv().x.mul(1050).add(sin(uv().y.mul(28).add(uv().x.mul(31))).mul(2.2));
  const strand=sin(comb).mul(.11).add(sin(comb.mul(2.21)).mul(.08));
  colour=colour.mul(ribbon.mul(1.8).add(ridge.mul(.087)).add(1.04)).add(shine)
   .mul(strand.mul(smoothstep(.7,3,fwidth(comb)).oneMinus()).add(1));
 }
 material.colorNode=vec4(colour,materialColor.a.mul(alpha));
 if(key?.isDirectionalLight){
  const axis=varying(modelViewMatrix.transformDirection(motion.element(1))).normalize();
  const light=lightTargetDirection(key),half=positionViewDirection.add(light).normalize();
  const shift=wave.mul(.035).add(wisp.mul(.016));
  const lobe=(offset,power)=>{
   const along=dot(axis.add(normalView.mul(shift.add(offset))).normalize(),half);
   return along.mul(along).oneMinus().max(0).pow(power);
  };
  const colour=reference("color","color",key).mul(reference("intensity","float",key));
  const energy=wave.mul(.12).add(wisp.mul(.08)).add(.86).mul(dot(normalView,light).max(0));
  material.emissiveNode=colour.mul(energy).mul(vec3(.013,.008,.005).mul(lobe(-.19,24)).add(lobe(.09,58).mul(.024)));
 }
 return material;
}
