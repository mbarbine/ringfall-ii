// src/surface-contact.js
import {Vector4} from 'three';
import {supports,extended} from './support-map.js';
import {venues} from './league.js';

// Keep one field per actor. All its layers sample the same world positions,
// including UV splits and the hair depth pass. Never feed deformations into IK.
const fields=new WeakMap();
const array=n=>({value:Array.from({length:n},()=>new Vector4())});
const declarations=`
uniform vec4 frShell[40],frSolid[4],frHalf[4];
uniform int frSites,frBoxes;
uniform float frFloor;
`;
const fit=`
if(frFloor > -5.){
  vec3 wp=(modelMatrix*vec4(transformed,1.)).xyz;
  vec3 shift=vec3(0.);
  float deepest=0.;
  for(int i=0;i<frSites;i++){
    vec3 v=wp-frShell[i].xyz;
    float d2=dot(v,v),r=frShell[i].w;
    if(d2<r*r && d2>1.e-9){
      float d=sqrt(d2);
      if(r-d>deepest){deepest=r-d;shift=v*(deepest/d);}
    }
  }
  for(int i=0;i<frBoxes;i++){
    vec3 v=wp+shift-frSolid[i].xyz;
    vec3 gap=frHalf[i].xyz-abs(v);
    if(all(greaterThan(gap,vec3(0.)))){
      int axis=gap.x<gap.y?0:1;
      if(gap.z<gap[axis])axis=2;
      shift[axis]+=v[axis]<0.?-gap[axis]:gap[axis];
    }
  }
  shift.y=max(shift.y,frFloor-wp.y);
  if(dot(shift,shift)>0.){
    shift*=min(1.,.032/length(shift));
    transformed+=inverse(mat3(modelMatrix))*shift;
  }
}
#include <project_vertex>`;

function bind(actor){
  const field={frShell:array(40),frSolid:array(4),frHalf:array(4),frSites:{value:0},frBoxes:{value:0},frFloor:{value:-10}};
  const seen=new Set();
  actor.root.traverse(mesh=>{
    if(!mesh.isSkinnedMesh)return;
    for(const material of [mesh.material,mesh.customDepthMaterial]){
      if(!material||seen.has(material))continue;
      seen.add(material);
      const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
      material.onBeforeCompile=function(shader,renderer,...args){
        compile.call(this,shader,renderer,...args);
        // Ringwear delegates compilation to the skin shader first.
        if(args[0]===true||shader.uniforms.frShell)return;
        Object.assign(shader.uniforms,field);
        shader.vertexShader=declarations+shader.vertexShader.replace('#include <project_vertex>',fit);
      };
      material.customProgramCacheKey=()=>key+'-surface1';
      material.needsUpdate=true;
    }
  });
  fields.set(actor,field);
  return field;
}

export function surfaceContact(actors,m){
  const active=extended(m),sites=active?supports(m):[];
  const base=active&&venues[m.options.venue].ring?-.67:0;
  for(const [index,a] of actors.entries()){
    if(!active){
      const field=fields.get(a);
      if(field)field.frFloor.value=-10;
      continue;
    }
    const field=fields.get(a)??bind(a);
    const {frSites,frBoxes,frShell,frSolid,frHalf}=field;
    frSites.value=frBoxes.value=0;
    const f=m.players[index];
    field.frFloor.value=f.outside||f.spillLanding||a.root.position.y<-.01?base:0;
    const {x,z}=a.root.position;
    for(const s of sites){
      if(s.mesh==='ramp'||Math.abs(x-s.cx)>s.rx+1.65||Math.abs(z-s.cz)>s.rz+1.65)continue;
      const half=s.kind==='table'?.045:s.height/2;
      const i=frBoxes.value++;
      frSolid.value[i].set(s.cx,base+s.height-half,s.cz,0);
      frHalf.value[i].set(s.rx,half,s.rz,0);
      if(frBoxes.value===4)break;
    }
    for(const other of actors){
      if(a===other||Math.hypot(other.root.position.x-x,other.root.position.z-z)>2.4)continue;
      const bones=other.bones;
      const scale=other.hipBind?.y||1;
      function site(name,r,end,t=0){
        const p=bones[name]?.matrixWorld.elements,q=bones[end]?.matrixWorld.elements??p;
        if(!p||frSites.value>=40)return;
        frShell.value[frSites.value++].set(...[12,13,14].map(k=>p[k]+(q[k]-p[k])*t),r*scale);
      }
      site('head',.102);site('chest',.15);site('abdomen',.135);site('pelvis',.146);
      for(const side of ['left','right']){
        for(const [start,end,r] of [['UpperArm','Forearm',.064],['Forearm','Hand',.048],['Thigh','Shin',.082],['Shin','Foot',.057]]){
          for(const t of [0,.33,.66])site(side+start,r,side+end,t);
        }
        site(side+'Foot',.065);site(side+'Hand',.044);
        for(const finger of ['Thumb','Index','Middle','Ring'])site(side+finger+'3',.013);
      }
    }
  }
}
