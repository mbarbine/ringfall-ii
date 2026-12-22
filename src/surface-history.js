// src/surface-history.js
import {DataTexture,FloatType,RGBAFormat,Matrix4,Vector4} from 'three';
import props from './climb-data.js';
import {platforms} from './stage-platforms.js';
import {deck} from './mesh-surface.js';

const surfaces={...props,...platforms,ramp:deck};
const capacity=64;
const scratch=new Matrix4();
const history=new WeakMap();
const rows=capacity+4*36;

// One four-texel row per joint or arena face. Use a private texture so
// low uniform limits and two copies of the same fighter are both safe.
export function bindHistory(actor,field){
  const data=new Float32Array(rows*16);
  const texture=new DataTexture(data,4,rows,RGBAFormat,FloatType);
  const rig=actor.ringwear?.cloth.skeleton;
  history.set(actor,{data,texture,rig,last:new Float32Array(capacity*16),
    before:new Float32Array(capacity*16),sites:field.frShell.value.map(()=>new Vector4())});
  field.frPast={value:texture};
  field.frOld={value:field.frShell.value.map(()=>new Vector4())};
  field.frMoving={value:false};
  field.frPair={value:false};
}
export function releaseHistory(actor){
  history.get(actor)?.texture.dispose();
  history.delete(actor);
}
export function resetHistory(actor){
  const h=history.get(actor);
  if(h)h.tick=h.prior=undefined;
}

export function updateHistory(actor,field,tick,opponent,venue){
  const h=history.get(actor);
  const {rig,data,texture}=h;
  if(!rig||rig.bones.length>capacity||!Number.isFinite(tick)){
    resetHistory(actor);
    field.frMoving.value=field.frPair.value=false;
    texture.needsUpdate=true;
    return;
  }
  if(h.tick!==tick){
    h.prior=h.tick;
    h.tick=tick;
    h.before.set(h.last);
    h.previous=h.other;
    h.lastVenue=h.venue;
    field.frOld.value.forEach((p,i)=>p.copy(h.sites[i]));
  }
  h.other=opponent;
  h.venue=venue;
  field.frMoving.value=tick>h.prior&&tick-h.prior<=6&&venue===h.lastVenue;
  field.frPair.value=field.frMoving.value&&!!opponent&&h.previous===opponent;
  field.frShell.value.forEach((p,i)=>h.sites[i].copy(p));
  for(let i=0;i<rig.bones.length;i++){
    scratch.multiplyMatrices(rig.bones[i].matrixWorld,rig.boneInverses[i]).multiply(actor.ringwear.cloth.bindMatrix);
    const j=i*16;
    scratch.toArray(h.last,j);
    for(let k=j;k<j+16;k++)data[k]=h.before[k]-h.last[k];
  }
  texture.needsUpdate=true;
}

export function stageFaces(actor,site,base,index){
  const mesh=surfaces[site.mesh];
  if(!mesh)return 0;
  const {vertices,indices}=mesh;
  const {data}=history.get(actor);
  for(let j=0;j<indices.length;j++){
    const k=indices[j]*3,o=(capacity+index*36+Math.floor(j/3))*16+j%3*4;
    data[o]=vertices[k]+site.cx;
    data[o+1]=vertices[k+1]+base;
    data[o+2]=vertices[k+2]+site.cz;
  }
  return indices.length/3;
}

export const sweepUniforms=`
uniform highp sampler2D frPast;
uniform vec4 frOld[40];
uniform bool frMoving,frPair;
mat4 frMotion(int i){
  return mat4(texelFetch(frPast,ivec2(0,i),0),texelFetch(frPast,ivec2(1,i),0),
    texelFetch(frPast,ivec2(2,i),0),texelFetch(frPast,ivec2(3,i),0));
}
// Intersect a vertex path with both sides of the original arena triangle.
// Return a normal correction, preserving motion along a slope or step.
vec3 frFace(int i,vec3 prior,vec3 now){
  vec3 a=texelFetch(frPast,ivec2(0,i),0).xyz;
  vec3 u=texelFetch(frPast,ivec2(1,i),0).xyz-a;
  vec3 v=texelFetch(frPast,ivec2(2,i),0).xyz-a;
  vec3 n=cross(u,v);
  float p=dot(prior-a,n),q=dot(now-a,n),nn=dot(n,n);
  if(nn<1.e-12 || p*q>0. || abs(p-q)<1.e-9)return vec3(0.);
  vec3 x=mix(prior,now,p/(p-q))-a;
  float b=dot(cross(x,v),n),c=dot(cross(u,x),n);
  if(b<0.||c<0.||b+c>nn)return vec3(0.);
  return n*((sign(p)*.001*sqrt(nn)-q)/nn);
}
`;
