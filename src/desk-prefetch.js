// src/desk-prefetch.js
// Warm only the latest selected cast, yielding the desk before optional loading begins.
export function createDeskPrefetch({loadRuntime,active=()=>true,schedule=run=>setTimeout(run,0)}) {
  const complete=new Set();
  let cast=[],work=null;
  const key=actor=>actor.id+(actor.creation?":custom":":original");
  const needsWarmup=()=>cast.some(actor=>!complete.has(key(actor)));
  function request({ids=[],designs=[]}={}) {
    const unique=new Map();
    for(const [index,id] of ids.entries()) {
      if(typeof id!=="string"||!id)continue;
      const actor={id,creation:designs[index]??null};
      unique.set(key(actor),actor);
    }
    cast=[...unique.values()];
    if(work)return work;
    if(!active()||!needsWarmup())return Promise.resolve();
    // Reserve ownership before calling the scheduler, which may fail or reenter.
    let begin,failed=false;
    const scheduled=new Promise(resolve=>{begin=resolve;});
    const task=scheduled.then(async()=>{
      if(failed)return;
      try {
        // The selected cast may have changed while the task was deferred.
        if(!active()||!needsWarmup())return;
        // A distinct selection admitted during a failed import deserves one
        // bounded attempt; duplicate notifications and inactive desks do not.
        const initialKeys=new Set(cast.map(key));
        let warm;
        try {warm=await loadRuntime();}
        catch(error){
          const changed=cast.length!==initialKeys.size||cast.some(actor=>!initialKeys.has(key(actor)));
          if(!changed||!active()||!needsWarmup())throw error;
          warm=await loadRuntime();
        }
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
        if(work===task)work=null;
      }
    });
    work=task;
    try {schedule(()=>begin());}
    catch {
      failed=true;
      if(work===task)work=null;
      begin();
    }
    return task;
  }
  return {request};
}
