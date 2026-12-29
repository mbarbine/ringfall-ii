// src/desk-prefetch.js
// Warm only the latest selected cast, yielding the desk before optional loading begins.
export function createDeskPrefetch({loadRuntime,active=()=>true,schedule=run=>setTimeout(run,0)}) {
  const complete=new Set();
  let cast=[],work=null;
  const key=actor=>actor.id+(actor.creation?":custom":":original");
  function request({ids=[],designs=[]}={}) {
    const unique=new Map();
    for(const [index,id] of ids.entries()) {
      if(typeof id!=="string"||!id)continue;
      const actor={id,creation:designs[index]??null};
      unique.set(key(actor),actor);
    }
    cast=[...unique.values()];
    if(work)return work;
    if(!active()||cast.every(actor=>complete.has(key(actor))))return Promise.resolve();
    work=new Promise(resolve=>schedule(resolve)).then(async()=>{
      try {
        if(!active())return;
        const warm=await loadRuntime();
        const attempted=new Set();
        while(active()) {
          const actor=cast.find(item=>!complete.has(key(item))&&!attempted.has(key(item)));
          if(!actor)return;
          const identity=key(actor);
          attempted.add(identity);
          try {
            await warm(actor.id,actor.creation);
            complete.add(identity);
          } catch {
            // The shared source cache removes failures; normal Start can retry.
          }
        }
      } catch {
        // Import failure must leave the desk and ordinary load path available.
      } finally {
        // Release the slot before the async callback settles to admit a new selection.
        work=null;
      }
    },()=>{work=null;});
    return work;
  }
  return {request};
}
