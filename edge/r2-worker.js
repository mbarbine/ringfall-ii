// edge/r2-worker.js
// Opt-in entrypoint. The normal Worker remains the rollback configuration.
import worker from "./worker.js";
export * from "./worker.js";
import manifest from "./media-manifest.generated.json" with {type:"json"};
import {deliverMedia} from "./media-delivery.js";
export default {
 scheduled:worker.scheduled,
 async fetch(request,env,ctx){
   const media=await deliverMedia(request,env,ctx,manifest,globalThis.caches?.default);
   return media??worker.fetch(request,env,ctx);
 }
};
