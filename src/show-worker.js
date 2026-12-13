// src/show-worker.js
import { measureBout } from "./card-lab.js";
import { candidateLimit, showCard } from "./show.js";

let generation=0;

// One bounded batch per live bout. Yield between simulations so cancellation
// can be handled without competing with rendering on the foreground thread.
self.onmessage=async ({data})=>{
  const token=++generation;
  if(data?.type==="cancel")return;
  if(data?.type!=="scout" || !Number.isSafeInteger(data.id) || !Array.isArray(data.cards))return;
  const cards=data.cards.slice(0,candidateLimit).map(showCard).filter(Boolean);
  const deadline=performance.now()+4000;
  let measured=0;
  for(const card of cards) {
    if(token!==generation)return;
    if(performance.now()>deadline)break;
    try {
      const bout=measureBout(card);
      if(token!==generation)return;
      self.postMessage({type:"bout",id:data.id,bout});
      measured++;
    } catch {
      self.postMessage({type:"error",id:data.id,message:"A candidate did not finish cleanly."});
    }
    await new Promise(resolve=>setTimeout(resolve,30));
  }
  if(token===generation)self.postMessage({type:"complete",id:data.id,measured,total:cards.length});
};
