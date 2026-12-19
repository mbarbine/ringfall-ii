// src/render-lab-fighters.js
// Equal stock-material baseline for both backends; custom WebGL shaders are
// deliberately excluded and remain a separate production parity requirement.
import * as T from "three";
import {loadActor} from "./actors.js";
import {createMatch,step,currentRules} from "./simulation.js";
import {poseCard} from "./ensemble.js";

export async function addFightFixture(scene,{ids=["chad","dale"],seed=418001,difficulty="hard",blood=false,reduced=true}={}){
 const loaded=await Promise.allSettled(ids.map(id=>loadActor(id)));
 if(loaded.some(x=>x.status==="rejected")){
  for(const x of loaded)if(x.status==="fulfilled")x.value.release();
  throw loaded.find(x=>x.status==="rejected").reason;
 }
 const actors=loaded.map(x=>x.value),owned=new Set(),restore=[];
 let closed=false;
 const close=()=>{
  if(closed)return;closed=true;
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
  const match=createMatch({ids,seed,venue:"dome",rules:currentRules,closeStart:true,difficulty});
  let current=-1;
  return {match,actors,advance(frame){
    if(frame<current)throw Error("Fixture requires monotonic frames");
    while(current<frame){if(current>=0&&!match.result)step(match);current++;}
    poseCard(actors,match,blood,reduced);
  },tick(command){if(!match.result)step(match,{0:command});},
  draw(options={}){poseCard(actors,match,options.blood??blood,options.reduced??reduced);},close};
 }catch(error){close();throw error;}
}
