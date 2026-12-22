// src/surface-contact.js
import {bindHistory,resetHistory,updateHistory,stageFaces,sweepUniforms} from './surface-history.js';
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
${sweepUniforms}
`;
const fit=`
if(frFloor > -5.){
  vec3 wp=(modelMatrix*vec4(transformed,1.)).xyz;
  vec3 prior=wp;
  if(frMoving && (frBoxes>0||frPair)){
    #ifdef FR_CLOTH_HISTORY
      prior=frLastCloth;
    #else
      vec4 restPoint=vec4(position,1.);
      for(int j=0;j<4;j++){
        if(skinWeight[j]>0.)prior+=skinWeight[j]*(frMotion(int(skinIndex[j]))*restPoint).xyz;
      }
    #endif
  }
  vec3 shift=vec3(0.);
  float deepest=0.;
  for(int i=0;i<frSites;i++){
    vec3 v=wp-frShell[i].xyz;
    float d2=dot(v,v),r=frShell[i].w;
    // Relative segment against the moving support. A fast forearm can
    // enter and leave the volume between two displayed frames.
    if(frPair){
      vec3 start=prior-frOld[i].xyz;
      vec3 delta=v-start;
      float speed=dot(delta,delta),along=dot(start,delta),gap=dot(start,start)-r*r;
      float disc=along*along-speed*gap;
      if(gap>0. && along<0. && speed>1.e-9 && disc>0.){
        float t=gap/(sqrt(disc)-along);
        if(t<=1.){
          vec3 normal=(start+t*delta)/r;
          float push=r-dot(v,normal);
          if(push>deepest){deepest=push;shift=normal*push;}
          continue;
        }
      }
    }
    if(d2<r*r && d2>1.e-9){
      float d=sqrt(d2);
      if(r-d>deepest){deepest=r-d;shift=v*(deepest/d);}
    }
  }
  for(int i=0;i<frBoxes;i++){
    vec3 v=wp+shift-frSolid[i].xyz;
    if(frSolid[i].w>0.){
      vec3 old=prior-frSolid[i].xyz;
      if(any(greaterThan(min(old,v),frHalf[i].xyz))||any(lessThan(max(old,v),-frHalf[i].xyz)))continue;
      vec3 best=vec3(0.);
      for(int j=0;j<int(frSolid[i].w);j++){
        vec3 fix=frFace(64+i*36+j,prior,wp+shift);
        if(dot(fix,fix)>dot(best,best))best=fix;
      }
      shift+=best;
      continue;
    }
    vec3 gap=frHalf[i].xyz-abs(v);
    if(frMoving){
      vec3 start=prior-frSolid[i].xyz;
      vec3 dir=v-start;
      vec3 inv=1./mix(dir,vec3(1.e-8),lessThan(abs(dir),vec3(1.e-8)));
      vec3 lo=(-frHalf[i].xyz-start)*inv,hi=(frHalf[i].xyz-start)*inv;
      vec3 enter=min(lo,hi),leave=max(lo,hi);
      int k=enter.x>enter.y?0:1;
      if(enter.z>enter[k])k=2;
      if(enter[k]>=0. && enter[k]<=min(1.,min(leave.x,min(leave.y,leave.z)))){
        shift[k]+=dir[k]*(enter[k]-1.);
        continue;
      }
    }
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
  bindHistory(actor,field);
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
        const history=mesh===actor.ringwear?.cloth?'#define FR_CLOTH_HISTORY\nattribute vec3 frLastCloth;\n':'';
        shader.vertexShader=history+declarations+shader.vertexShader.replace('#include <project_vertex>',fit);
      };
      material.customProgramCacheKey=()=>key+'-surface2';
      material.needsUpdate=true;
    }
  });
  fields.set(actor,field);
  return field;
}

export function surfaceContact(actors,m,reduced=false){
  const active=extended(m),sites=active?supports(m):[];
  const base=active&&venues[m.options.venue].ring?-.67:0;
  for(const [index,a] of actors.entries()){
    if(!active){
      const field=fields.get(a);
      if(field){field.frFloor.value=-10;resetHistory(a);}
      continue;
    }
    const field=fields.get(a)??bind(a);
    const {frSites,frBoxes,frShell,frSolid,frHalf}=field;
    frSites.value=frBoxes.value=0;
    const f=m.players[index];
    field.frFloor.value=f.outside||f.spillLanding||a.root.position.y<-.01?base:0;
    const {x,z}=a.root.position;
    for(const s of sites){
      if(Math.abs(x-s.cx)>s.rx+1.65||Math.abs(z-s.cz)>s.rz+1.65)continue;
      const half=s.kind==='table'?.045:s.height/2;
      const i=frBoxes.value++;
      const faces=stageFaces(a,s,base,i);
      frSolid.value[i].set(s.cx,base+s.height-half,s.cz,faces);
      frHalf.value[i].set(s.rx+.005,half+.005,s.rz+.005,0);
      if(frBoxes.value===4)break;
    }
    let opponent,nearest=2.4;
    for(const candidate of actors){
      if(a===candidate)continue;
      const d=Math.hypot(candidate.root.position.x-x,candidate.root.position.z-z);
      if(d<nearest){opponent=candidate;nearest=d;}
    }
    if(opponent){
      const other=opponent;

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
    updateHistory(a,field,reduced?null:m.tick,opponent,m.options.venue);
  }
}
