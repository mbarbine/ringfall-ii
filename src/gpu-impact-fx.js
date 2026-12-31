// src/gpu-impact-fx.js
// Stock instanced materials for both WebGPU and WebGL. One bounded draw pool.
import * as T from "three";
import {impactKind,impactSamples,impactGroundFeedback} from "./gpu-impact-samples.js";
const CAP=144;
export function gpuImpactFX(scene){
 const geometry=new T.SphereGeometry(1,5,4),material=new T.MeshBasicMaterial({color:0xffffff});
 const mesh=new T.InstancedMesh(geometry,material,CAP);
 const dummy=new T.Object3D(),color=new T.Color(),point=new T.Vector3();
 const packets=new Map();
 mesh.count=0;mesh.frustumCulled=false;mesh.visible=false;
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.setColorAt(0,color);
 scene.add(mesh);
 let previous=-1;
 return {draw(match,actors,blood,reduced){
  if(!Number.isFinite(match.tick)){mesh.count=0;mesh.visible=false;return;}
  if(match.tick<previous)packets.clear();
  previous=match.tick;
  for(const [id,p] of packets)if(match.tick-p.event.t>=30)packets.delete(id);
  for(const event of match.events){
   const kind=impactKind(event);
   if(!kind)continue;
   const age=match.tick-event.t;
   if(age<0||age>5||packets.has(event.n))continue;
   const slot=event.defender??event.target,victim=actors[slot],fighter=match.players[slot];
   if(!victim||!fighter)continue;
   const floor=fighter.outside?-.67:0;
   const bone=event.zone==="leg"?(event.legSide>0?"rightShin":"leftShin"):event.zone==="body"?"chest":"head";
   const ground=impactGroundFeedback(event);
   (victim.bones[kind==="mat"&&!ground?"pelvis":bone]??victim.root).getWorldPosition(point);
   if(kind==="mat")point.y=ground?Math.max(floor+.055,point.y):floor+.055;
   const axis=event.axis??0;
   if(Number.isFinite(axis)&&kind!=="mat"){point.x-=Math.sin(axis)*.11;point.z-=Math.cos(axis)*.11;}
   packets.set(event.n,{event,origin:{x:point.x,y:point.y,z:point.z},floor});
  }
  let n=0;
  for(const p of [...packets.values()].sort((a,b)=>b.event.n-a.event.n).slice(0,4)){
   for(const s of impactSamples(p,match.tick,blood,reduced)){
    if(n>=CAP)break;
    dummy.position.set(s.x,s.y,s.z);dummy.rotation.set(0,s.angle,0);
    dummy.scale.set(s.size,s.size*.8,s.size*s.stretch);dummy.updateMatrix();
    mesh.setMatrixAt(n,dummy.matrix);mesh.setColorAt(n++,color.setHex(s.color));
   }
  }
  mesh.count=n;mesh.visible=n>0;
  if(n){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;}
 },close(){mesh.removeFromParent();mesh.dispose();geometry.dispose();material.dispose();packets.clear();}};
}
