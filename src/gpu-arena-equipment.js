// src/gpu-arena-equipment.js
// Borrow the production prop assets and presentation; no independent authority.
import * as T from "three";
import {loadVenueAsset,fitVenueAsset} from "./scenery.js";
import {stageEquipment,drawEquipment} from "./environment-render.js";
import {equipment,setPieces} from "./environment.js";
import {splitTop,tableSize} from "./table.js";
import {tableFragment} from "./table-fragments.js";
import {clearDebris} from "./canvas-marks.js";
import {venues} from "./league.js";
const fixtures={
 speakerLeft:["/venue/completion/speakers-818f1c6cb2ee.glb",1.65,.3],
 speakerRight:["/venue/completion/speakers-818f1c6cb2ee.glb",1.65,-.3],
 lampLeft:["/venue/completion/workLight-02ef3acf8ab4.glb",2.5,.5],
 lampRight:["/venue/completion/workLight-02ef3acf8ab4.glb",2.5,-.5],
 steps:["/kit/ring-entry-steps.glb",.68,Math.PI/2]
};
const tableURL="/venue/completion/table-1d9a25f276bf.glb";
export async function stageGpuEquipment(scene,venue="dome"){
 const v=venues[venue],root=new T.Group(),fixed={};
 if(!v?.ring)throw Error("GPU equipment fixture requires a ring venue");
 // Preload every source before creating mutable scene resources. The shared
 // scheduler/cache owns these immutable geometries, textures and materials.
 const urls=new Set([tableURL,...Object.values(fixtures).map(a=>a[0]),
   ...Object.values(equipment).filter(e=>e.asset).map(e=>"/kit/"+e.asset+".glb")]);
 const sources=new Map(await Promise.all([...urls].map(async url=>[url,await loadVenueAsset(url)])));
 const get=async url=>{if(!sources.has(url))throw Error("Unstaged equipment: "+url);return sources.get(url);};
 for(const item of setPieces(venue)){
  const spec=fixtures[item.kind];if(!spec)continue;
  const [url,height,angle]=spec;
  const model=fitVenueAsset(sources.get(url).scene.clone(),height);
  model.position.set(item.x,-.67,item.z);model.rotation.y=angle;root.add(model);fixed[item.kind]=model;
 }
 const table=fitVenueAsset(sources.get(tableURL).scene.clone(),tableSize.width,"x");
 table.position.set(v.x+1.4,-.67,0);root.add(table);
 const fold=splitTop(table,root);
 const set=await stageEquipment(get,fitVenueAsset,root,v.ring,fixed);
 const debris=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshStandardMaterial({color:0xffffff,roughness:.86}),12);
 const color=new T.Color(),dummy=new T.Object3D();
 debris.count=0;debris.frustumCulled=false;debris.visible=false;debris.setColorAt(0,color);
 root.add(debris);scene.add(root);
 let closed=false;
 return {draw(match,actors,reduced=false){
  drawEquipment(set,match,actors,reduced);
  const record=match.table;if(!record)return;
  table.position.set(record.x,-.67,record.z);
  const broken=!!record.broken&&(record.brokeAt==null||match.tick>=record.brokeAt);
  const at=record.brokeAt??match.tick-120;
  table.visible=!broken;
  fold(broken,reduced?1.2:Math.max(0,Math.min(1.2,(match.tick-at)/60)));
  let n=0;
  if(broken)for(let i=0;i<12;i++){
   const part=tableFragment({...record,brokeAt:at},i,match.tick,-.67,reduced);
   if(!part)continue;
   dummy.position.set(part.x,part.y,part.z);clearDebris(dummy.position,actors,match.players,.64);
   dummy.rotation.set(part.rx,part.ry,part.rz,"YXZ");dummy.scale.set(part.sx,part.sy,part.sz);
   dummy.updateMatrix();debris.setMatrixAt(n,dummy.matrix);
   debris.setColorAt(n++,color.setHex(part.metal?0x87909a:[0x99673b,0xc09158,0x76502c][i%3]));
  }
  debris.count=n;debris.visible=n>0;
  if(n){debris.instanceMatrix.needsUpdate=true;debris.instanceColor.needsUpdate=true;}
 },close(){
  if(closed)return;closed=true;root.removeFromParent();
  // These buffers are per arena, unlike the borrowed GLTF resources.
  set.dispose();set.scars.dispose();set.fragments.dispose();
  debris.dispose();debris.geometry.dispose();debris.material.dispose();
 }};
}
