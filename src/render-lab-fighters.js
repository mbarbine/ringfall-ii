// src/render-lab-fighters.js
// Equal stock-material baseline for both backends; custom WebGL shaders are
// deliberately excluded and remain a separate production parity requirement.
import * as T from "three";
import {loadActor} from "./actors.js";
import {createMatch,step,currentRules} from "./simulation.js";
import {poseCard} from "./ensemble.js";

export async function addFightFixture(scene){
 const ids=["chad","dale"],loaded=await Promise.allSettled(ids.map(id=>loadActor(id)));
 if(loaded.some(x=>x.status==="rejected")){
  for(const x of loaded)if(x.status==="fulfilled")x.value.release();
  throw loaded.find(x=>x.status==="rejected").reason;
 }
 const actors=loaded.map(x=>x.value),owned=new Set(),restore=[];
 const close=()=>{
  for(const [mesh,material] of restore)mesh.material=material;
  for(const material of owned)material.dispose();
  for(const actor of actors){actor.root.removeFromParent();actor.release();}
 };
 try{
  for(const actor of actors){
   actor.root.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.material)return;
    const original=mesh.material;
    const stock=material=>{
     const clone=material.clone();
     clone.onBeforeCompile=T.Material.prototype.onBeforeCompile;
     clone.customProgramCacheKey=T.Material.prototype.customProgramCacheKey;
     owned.add(clone);return clone;
    };
    mesh.material=Array.isArray(original)?original.map(stock):stock(original);
    restore.push([mesh,original]);
   });
   scene.add(actor.root);
  }
  const match=createMatch({ids,seed:418001,venue:"dome",rules:currentRules,closeStart:true,difficulty:"hard"});
  let current=-1;
  return {advance(frame){
    if(frame<current)throw Error("Fixture requires monotonic frames");
    while(current<frame){if(current>=0&&!match.result)step(match);current++;}
    poseCard(actors,match,false,true);
  },close};
 }catch(error){close();throw error;}
}
