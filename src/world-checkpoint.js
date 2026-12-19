// src/world-checkpoint.js
// Store a bounded local navigation checkpoint, never a match or authority snapshot.
import {groundBounds} from "./ground-route.js";
export function worldCheckpoint(value,blocked){
 if(!value||![value.x,value.z,value.angle].every(Number.isFinite))return null;
 const {minX,maxX,minZ,maxZ}=groundBounds;
 if(value.x<minX||value.x>maxX||value.z<minZ||value.z>maxZ)return null;
 const x=Math.round(value.x*1000)/1000,z=Math.round(value.z*1000)/1000;
 if(blocked(x,z))return null;
 return {x,z,angle:Math.atan2(Math.sin(value.angle),Math.cos(value.angle))};
}
export function checkpointChanged(a,b){
 return !!b&&(!a||![a.x,a.z,a.angle].every(Number.isFinite)||Math.hypot(a.x-b.x,a.z-b.z)>.25||
  Math.abs(Math.atan2(Math.sin(a.angle-b.angle),Math.cos(a.angle-b.angle)))>.3);
}
