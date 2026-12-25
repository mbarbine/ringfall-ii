// src/filaments.js
// One draw per groom. Sample the fitted hair at the crown, then attach the
// strip roots and whiskers in bind coordinates to the animated skull.
import {BufferGeometry,Float32BufferAttribute,Mesh,MeshStandardMaterial,DoubleSide,Vector3,Color,Quaternion,MathUtils} from "three";
import {studio} from "./ultra.js";

// Use the same two world-space capsules for the skinned groom and the
// separate head-local ribbons. Their local axes diverge during a release.
export function hairContacts(){
  return {
    frOwnHip:{value:new Vector3()},frOwnChest:{value:new Vector3()},
    frOtherHip:{value:new Vector3()},frOtherHead:{value:new Vector3()},
    frRadii:{value:new Vector3()}
  };
}
const worldPosition=(bone,target)=>bone.getWorldPosition(target);
export function fitHairContacts(actor,partner,readWorld=worldPosition){
  if(!actor.hairMotion?.long)return;
  const c=actor.hairMotion.contacts;
  readWorld(actor.bones.pelvis,c.frOwnHip.value);
  readWorld(actor.bones.chest,c.frOwnChest.value);
  if(partner){
    readWorld(partner.bones.pelvis,c.frOtherHip.value);
    readWorld(partner.bones.head,c.frOtherHead.value);
  }
  c.frRadii.value.set(actor.creation?.build==="powerhouse" ? .223 : .194, partner ? .185 : 0, actor.root.position.y);
}
export const strandFields=`
  uniform vec3 frOwnHip,frOwnChest,frOtherHip,frOtherHead,frRadii;
  vec3 frComb(vec3 p,vec3 a,vec3 b,float radius){
    vec3 span=b-a;
    float u=clamp(dot(p-a,span)/max(.00001,dot(span,span)),0.,1.);
    vec3 radial=p-a-u*span;
    float dist=length(radial);
    return p+radial*(clamp(radius-dist,0.,.14)/max(.001,dist));
  }
`;
// Lift at the deck last, so the shoulder correction cannot bury the tips.
export const strandContact=`
  vec3 upRow=vec3(modelMatrix[0].y,modelMatrix[1].y,modelMatrix[2].y);
  float norm2=max(1.e-6,dot(upRow,upRow));
  vec3 worldHair=(modelMatrix*vec4(transformed,1.)).xyz;
  vec3 clearedHair=frComb(worldHair,frOwnHip,frOwnChest,frRadii.x);
  if(frRadii.y>0.)clearedHair=frComb(clearedHair,frOtherHip,frOtherHead,frRadii.y);
  transformed+=transpose(mat3(modelMatrix))*(clearedHair-worldHair)*(bend/norm2);
  float sink=max(0.,frRadii.z+.007-dot(upRow,transformed)-modelMatrix[3].y);
  vec3 tangentX=vec3(1.,0.,0.)-upRow*upRow.x/norm2;
  transformed+=upRow*(sink/norm2)+tangentX*min(.105,sink*.43)*
    inversesqrt(norm2)*tanh(position.x*37.);
`;

export function fitFibres(root,head,hair,surface,gear,id){
  if(!hair || !head || !surface)return;
  const {eyeCenter:eye,mesh}=surface;
  const strand=hair.geometry.attributes.position;
  const box=hair.geometry.boundingBox;
  const long=box.max.y-box.min.y>.37;
  const colour=new Color(hair.material.color).multiplyScalar(.41);
  const verts=[],tones=[],factors=[],indices=[];
  let rng=1729+id.length*1553;
  const rand=()=>((rng=(Math.imul(1664525,rng)+1013904223)>>>0)/4294967296);
  const emit=(x,y,z,width,theta,t,phase,kind,brightness,first)=>{
    const v=verts.length/3;
    for(const side of [-1,1]){
      verts.push(x+Math.cos(theta)*width*side,y,z+Math.sin(theta)*width*side);
      tones.push(colour.r*brightness,colour.g*brightness,colour.b*brightness);
      factors.push(t,phase,kind);
    }
    if(!first)indices.push(v-2,v-1,v,v-1,v+1,v);
  };
  const scale=eye.y/1.72;
  // Root points are from this wrestler's mesh. Leave the mask and brow clear.
  const roots=[];
  for(let i=0;i<strand.count;i++){
    const x=strand.getX(i),y=strand.getY(i),z=strand.getZ(i);
    if(y<eye.y+.012 || y>eye.y+.089 || z>.067)continue;
    if(Math.hypot(x,z-.044)>.079*scale)roots.push(i);
  }
  if(roots.length)for(let i=0;i<(long?410:230);i++){
    const k=roots[Math.floor(rand()*roots.length)];
    const x=strand.getX(k),y=strand.getY(k),z=strand.getZ(k);
    const theta=Math.atan2(x,.044-z);
    const phase=rand()*6.283;
    const width=.00046+.00063*rand();
    const len=long?Math.min(y-box.min.y+.012,(.421+.318*rand())*scale):Math.min(y-box.min.y-.009,.062+.09*rand());
    const shine=.51+1.9*rand()**2;
    const locks=long?13:5;
    for(let j=0;j<=locks;j++){
      const u=j/locks,arc=Math.sin(u*3.14159);
      const spread=long?u*.021+.023*arc:.006*arc-.025*u*u;
      const theta2=theta*(1-.33*u);
      const curl=(.004+.005*arc)*Math.sin(u*10+phase)*u;
      const out=spread+curl;
      emit(x+Math.sin(theta2)*out, y-len*u, z-Math.cos(theta2)*out-(long?.116*u:0),
        width*(1-.94*u*u),theta2,u,phase,long?1:0,shine*(.78+.22*arc),!j);
    }
  }
  // Uniformly scatter follicles over the actual triangle area. A dense patch
  // of vertices around the mouth shouldn't create a clump of identical roots.
  const beard=surface.grooming.value.x;
  if(beard){
    const p=mesh.geometry.attributes.position;
    const mask=mesh.geometry.attributes.athleteSurface;
    colour.set(0x3b2419);
    const index=mesh.geometry.index?.array;
    const origin=new Vector3(),edge1=new Vector3(),edge2=new Vector3(),sample=new Vector3();
    for(let i=0;i<(index?.length??p.count);i+=3){
      const k=index?.[i]??i;
      if(mask.getX(k)<.79 || mask.getX(k)>1.4 || p.getY(k)<eye.y-.175 || p.getY(k)>eye.y)continue;
      origin.fromBufferAttribute(p,k);
      edge1.fromBufferAttribute(p,index?.[i+1]??i+1).sub(origin);
      edge2.fromBufferAttribute(p,index?.[i+2]??i+2).sub(origin);
      const area=.5*sample.crossVectors(edge1,edge2).length();
      const count=Math.min(56,Math.floor(area*102000*beard/(scale*scale)+rand()));
      for(let h=0;h<count;h++){
        const u=Math.sqrt(rand()),v=rand();
        const {x,y,z}=sample.copy(origin).addScaledVector(edge1,u*(1-v)).addScaledVector(edge2,u*v);
        const below=(eye.y-y)/scale,side=Math.abs(x)/scale;
        if(below>.138 || z<.052*scale || below<.029 ||
          below+side*.55<.088+.012*rand() || (side<.029 && below<.086))continue;
        const a=Math.atan2(x,z-.055);
        const len=.0017+(.005+.018*rand())*beard**2*(1-.54*side/.095);
        const bend=.004*(rand()-.5)*beard,tone=.29+rand()**2*1.31;
        const jaw=MathUtils.smoothstep(eye.y-y,.045,.09)*MathUtils.smoothstep(z-eye.z,-.067,-.011);
        const out=.0013+.003*beard;
        emit(x,y,z,.00061,-a,0,jaw,-1,tone,true);
        emit(x+out*Math.sin(a)+bend,y-len*.47,z+out*Math.cos(a),.00049,-a,.5,jaw,-1,tone,false);
        emit(x+.64*out*Math.sin(a)+bend*2,y-len,z+.73*out*Math.cos(a),.00006,-a,1,jaw,-1,tone*.74,false);
      }
    }
  }
  if(!verts.length)return;
  const g=new BufferGeometry();
  g.setAttribute("position",new Float32BufferAttribute(verts,3));
  g.setAttribute("color",new Float32BufferAttribute(tones,3));
  g.setAttribute("fibre",new Float32BufferAttribute(factors,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  const uniforms={jawOpen:surface.jaw,flowTime:{value:0},motionGain:{value:1},liftLeft:{value:new Vector3()},
    liftRight:{value:new Vector3()},tension:{value:0},gravity:{value:new Vector3()},sway:hair.motion,...hair.motion.contacts};
  const material=new MeshStandardMaterial({vertexColors:true,roughness:.44,side:DoubleSide});
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=strandFields+`attribute vec3 fibre;
      uniform float flowTime,motionGain,tension,jawOpen;
      uniform vec2 sway; uniform vec3 gravity,liftLeft,liftRight;\n`+
      shader.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
        if(fibre.z<0.){
          transformed.yz-=vec2(.015,.005)*fibre.y*jawOpen;
        }else{
          float u=fibre.x;
          float phase=fibre.y+position.x*32.;
          float w=u*u*(3.-2.*u);
          float pulse=sin(flowTime*4.7+phase-u*4.);
          transformed.xz += w*motionGain*(.003+.008*fibre.z)*vec2(pulse,cos(phase-u*5.+flowTime*3.));
          transformed.xz += sway*w*(.11+.85*fibre.z)*(.82+.16*sin(phase));
          transformed+=(gravity+vec3(0.,1.,0.))*w*(.01+.265*fibre.z);
          // Gather a bundle into each palm. Pin the roots, trail the tips.
          vec3 wrist=position.x<0.?liftLeft:liftRight;
          float bunch=smoothstep(.0,.35,u)*(1.-smoothstep(.36,1.,u));
          transformed=mix(transformed,wrist+vec3(.009*cos(phase),.01*sin(phase),.008*pulse),
            tension*bunch*(.65+.34*smoothstep(-1.,.3,cos(phase))));
          if(fibre.z>.5 && u>.1){
            float bend=smoothstep(.1,.7,u)*(1.-bunch*tension);
            ${strandContact}
          }
        }`);
  };
  material.customProgramCacheKey=()=>"frwf-hair-filaments-4";
  const locks=new Mesh(g,material);
  locks.name="Side light · fibres";
  locks.frustumCulled=false;
  locks.receiveShadow=true;
  locks.position.copy(mesh.localToWorld(new Vector3()));
  locks.quaternion.copy(mesh.getWorldQuaternion(locks.quaternion));
  locks.scale.copy(mesh.getWorldScale(locks.scale));
  root.add(locks);
  head.attach(locks);
  gear.push(locks);
  const a=new Vector3(),b=new Vector3();
  return (actor,partner,tick,performanceMode,reduced)=>{
    locks.visible=!performanceMode;
    uniforms.flowTime.value=tick/60;
    uniforms.motionGain.value=reduced?0:studio.locks;
    if(!locks.visible)return;
    locks.updateWorldMatrix(true,false);
    const down=uniforms.gravity.value;
    locks.getWorldQuaternion(inverse).invert();
    down.set(0,-1,0).applyQuaternion(inverse);
    const tug=partner && actor.matBeat?.receiver ? actor.matBeat.tug:0;
    uniforms.tension.value=tug||0;
    if(tug){
      locks.worldToLocal(partner.contacts[0].arm.tip.getWorldPosition(a));
      locks.worldToLocal(partner.contacts[1].arm.tip.getWorldPosition(b));
      uniforms.liftLeft.value.copy(a.x<b.x?a:b);
      uniforms.liftRight.value.copy(a.x<b.x?b:a);
    }
  };
}
const inverse=new Quaternion();
