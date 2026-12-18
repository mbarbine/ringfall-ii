// Three walk-in practice mats on the federation concourse.
import * as T from "three";
export const gym={id:"gym",x:9,z:-10};
export const stations=[
  ["switch", "Switch Mat"],
  ["pressure", "Clutch Mat"],
  ["iron", "Escape Mat"],
].map(([skill,name],i)=>({id:"gym/"+skill,name,x:gym.x+(i-1)*2.55,z:gym.z}));
export function obstructsGym(x,z){
  const dx=Math.abs(x-gym.x),dz=z-gym.z;
  return dx<4.52&&((dz< -1.95&&dz> -3.2)||(dx>3.83&&dz<2.15&&dz> -3.2));
}
export function buildGym(arena,{metal,timber,concrete,amber},visit){
  const {x,z}=gym;
  const rubber=new T.MeshStandardMaterial({color:0x1b292d,roughness:.8});
  arena.box(x,.01,z,8.2,.045,4.5,rubber);
  arena.box(x,1.9,z-2.58,8.45,3.8,.24,concrete);
  arena.box(x,3.75,z-2.45,8.5,.18,.54,metal);
  arena.mesh(new T.PlaneGeometry(6.3,1.12),arena.placard("FRONT ROYAL","TRAINING HALL"),x,2.97,z-2.38);
  for(const side of [-1,1]){
    arena.box(x+side*4.14,1.4,z-.4,.14,2.8,4.23,timber);
    for(const dz of [-2.2,1.6]){
      arena.box(x+side*4.13,1.53,z+dz,.22,3.06,.22,metal);
      arena.box(x+side*4.13,3.13,z+dz,.23,.17,.23,amber);
    }
    arena.box(x+side*3.84,2.42,z-2.37,.1,2.15,.1,amber);
  }
  const rings=stations.map((station,i)=>{
    const done=visit.drills?.includes(station.id);
    const color=done?0x66ffad:[0xff9e55,0x84e2ca,0xe4b7ff][i];
    const lamp=new T.MeshBasicMaterial({color}),sx=station.x;
    arena.mesh(new T.PlaneGeometry(2.26,.61),arena.placard(station.name.replace(/ Mat$/, "").toUpperCase(),done?"CLEARED":"MAT 0"+(i+1)),sx,1.66,z-2.37);
    arena.box(sx,.04,z,2.5,.035,3.35,rubber);
    arena.box(sx,.95,z-2.28,2.21,.035,.12,lamp);
    for(const h of [.31,.67])arena.box(sx,h,z-2.1,2.18,.33,.31,timber);
    const ring=arena.mesh(new T.RingGeometry(.89,.96,48),lamp,sx,.065,z);
    ring.rotation.x=-Math.PI/2;
    return ring;
  });
  return f=>rings.forEach((ring,i)=>{
    const near=Math.hypot(stations[i].x-f.x,z-f.z)<1.24;
    ring.scale.setScalar(near?1.21:1);
  });
}
