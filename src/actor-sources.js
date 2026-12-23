// src/actor-sources.js
// Desk warming and playable actors share original decoded assets, never fitted instances.
import * as T from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {assetScheduler} from "./asset-scheduler.js";
import {prepareGarment} from "./garment.js";
import art from "./data/visuals.json" with {type:"json"};

export function createActorSourceCache({specs,loadModel,loadTexture,schedule,promote=()=>false}) {
  const sources=new Map(),textures=new Map();
  function cached(cache,key,load,priority,warming) {
    let entry=cache.get(key);
    if(!entry) {
      entry={foreground:!warming,speculative:warming,pending:true,task:null};
      const attempt=()=>entry.task=schedule(load,entry.foreground?priority:-1);
      const finish=value=>{entry.pending=false;return value;};
      const fail=error=>{
        entry.pending=false;
        if(cache.get(key)===entry)cache.delete(key);
        throw error;
      };
      entry.promise=Promise.resolve().then(attempt).then(finish,error=>{
        if(!entry.speculative||!entry.foreground)return fail(error);
        // All foreground joiners share this single retry of an adopted warm load.
        entry.speculative=false;
        return Promise.resolve().then(attempt).then(finish,fail);
      });
      cache.set(key,entry);
    } else if(!warming&&!entry.foreground) {
      entry.foreground=true;
      if(entry.pending&&entry.task)promote(entry.task,priority);
    }
    return entry.promise;
  }
  function texture(url,body,warming) {
    return cached(textures,(body?"body:":"hair:")+url,
      ()=>loadTexture(url,body),body?10:6,warming);
  }
  async function load(id,creation=null,warming=false) {
    const spec=Object.hasOwn(specs,id)?specs[id]:null;
    if(!spec)throw new RangeError("Unknown actor source: "+id);
    const [gltf,skin,hair,reference]=await Promise.all([
      cached(sources,spec.model,()=>loadModel(spec.model),12,warming),
      texture(spec.skin,true,warming),
      texture(spec.hair,spec.hair===spec.skin,warming),
      ["chad","dale"].includes(id)&&!creation
        ?texture("/portraits/"+id+".png",false,warming).catch(()=>null):null,
    ]);
    return {gltf,skin,hair,reference};
  }
  return {load,warm:(id,creation)=>load(id,creation,true)};
}

const models=new GLTFLoader(),images=new T.TextureLoader();
const actorSources=createActorSourceCache({
  specs:art.fighters,
  loadModel:url=>models.loadAsync(url),
  loadTexture:async(url,body)=>{
    const texture=await images.loadAsync(url);
    texture.colorSpace=T.SRGBColorSpace;
    texture.anisotropy=body?8:4;
    return body?prepareGarment(texture):texture;
  },
  schedule:(load,priority)=>assetScheduler.run(load,priority),
  promote:(request,priority)=>assetScheduler.promote(request,priority),
});
export const loadActorSources=actorSources.load;
export const prefetchActorSources=actorSources.warm;
