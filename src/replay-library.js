// src/replay-library.js — Private browser replay storage, expiring after 12 hours.
import {validateReplayTape,replayAvailable,replayDescriptor,migrateLegacyReplay} from './replay-tape.js';
const LEGACY_KEY='ringfall2.replay';
const newest=(a,b)=>b.createdAt-a.createdAt||a.id.localeCompare(b.id);
// A stale cleanup cutoff must not delete a valid row created after that cutoff.
const prunable=(tape,at)=>!replayAvailable(tape,tape?.createdAt)||at>=tape.expiresAt;
export function indexedReplayStore(factory){
  let opening=null;
  function db(){
    if(!factory)return Promise.reject(Error('IndexedDB unavailable'));
    if(!opening){
      let abandoned=false;
      const attempt=new Promise((resolve,reject)=>{
        const request=factory.open('ringfall2-replays',1);
        const fail=error=>{abandoned=true;reject(error);};
        request.onupgradeneeded=()=>{request.result.createObjectStore('tapes',{keyPath:'id'});};
        request.onerror=()=>fail(request.error??Error('Replay database unavailable'));
        request.onblocked=()=>fail(Error('Replay database upgrade blocked'));
        request.onsuccess=()=>{
          const database=request.result;
          // IndexedDB cannot cancel an open that was abandoned while blocked.
          if(abandoned){database.close();return;}
          const invalidate=()=>{if(opening===attempt)opening=null;};
          database.onversionchange=()=>{database.close();invalidate();};
          database.onclose=invalidate;
          resolve(database);
        };
      }).catch(error=>{if(opening===attempt)opening=null;throw error;});
      opening=attempt;
    }
    return opening;
  }
  async function transaction(work){
    const attempt=db(),database=await attempt;
    return new Promise((resolve,reject)=>{
      let tx;
      try{tx=database.transaction('tapes','readwrite');}catch(error){
        // A closing connection can reject transactions before its close event.
        // Invalidate only this connection; never retry the failed operation.
        if(error?.name==='InvalidStateError'&&opening===attempt)opening=null;
        reject(error);return;
      }
      const store=tx.objectStore('tapes');let value;
      tx.oncomplete=()=>resolve(value);tx.onerror=()=>reject(tx.error??Error('Replay storage failed'));tx.onabort=()=>reject(tx.error??Error('Replay storage aborted'));
      try{work(store,v=>{value=v;});}catch(error){try{tx.abort();}catch{}reject(error);}
    });
  }
  function listSnapshot(now){return transaction((store,done)=>{const rows=[],deadlines=new Set(),r=store.openCursor();r.onsuccess=()=>{
    const c=r.result;if(!c){done({rows:rows.sort(newest),deadlines:[...deadlines]});return;}
    if(prunable(c.value,now)){c.delete();c.continue();return;}
    // Keep the deadline even when a damaged descriptor cannot be displayed.
    // A presentation failure must not delete a recording before expiry.
    deadlines.add(c.value.expiresAt);
    if(replayAvailable(c.value,now)&&typeof c.value.id==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(c.value.id)){
      try{rows.push(replayDescriptor(c.value));}catch{/* Hidden until its original expiry. */}
    }
    c.continue();
  };});}
  return {
    put(tape){return transaction((store,done)=>{const r=store.get(tape.id);r.onsuccess=()=>{
      if(r.result){done(JSON.stringify(r.result)===JSON.stringify(tape));return;}store.add(tape);done(true);
    };});},
    get(id,now){return transaction((store,done)=>{const r=store.get(id);r.onsuccess=()=>{
      if(r.result&&replayAvailable(r.result,now))done(r.result);else{if(r.result&&prunable(r.result,now))store.delete(id);done(null);}
    };});},
    prune(now){return transaction((store,done)=>{const deadlines=new Set(),r=store.openCursor();r.onsuccess=()=>{
      const c=r.result;if(!c){done([...deadlines]);return;}
      if(prunable(c.value,now))c.delete();else deadlines.add(c.value.expiresAt);
      c.continue();
    };});},
    listSnapshot,
    async list(now){return (await listSnapshot(now)).rows;},
  };
}
export function createReplayLibrary({store,legacyStorage,now=Date.now,maxRules=Number.MAX_SAFE_INTEGER}){
  let volatile=null,migrated=null,migrationPending=false,migratedIdentity=null,observedAt=0;
  // Never reopen a deadline already observed in this library instance when
  // the wall clock moves backwards, including across failed storage reads.
  function retentionTime(){
    const at=now();
    if(!Number.isSafeInteger(at)||at<0)throw Error('Invalid replay clock');
    observedAt=Math.max(observedAt,at);return observedAt;
  }
  async function pruneDurable(id,at){
    // The storage adapter checks the current row against the cutoff before
    // deleting it. A newer, unexpired row must not be removed.
    try{await store.get(id,at);}catch{/* Retry cleanup on later access. */}
  }
  // Sweep after a completed storage operation, without building replay descriptors or
  // reopening an unavailable store. Bound follow-ups by the first snapshot.
  async function pruneDurableRows(){
    if(typeof store.prune!=='function')return;
    let sweptAt=retentionTime();
    try{
      const deadlines=await store.prune(sweptAt);let cutoff=retentionTime();
      while(deadlines.some(at=>at>sweptAt&&at<=cutoff)){
        sweptAt=cutoff;await store.prune(sweptAt);cutoff=retentionTime();
      }
    }catch{/* Retry cleanup on later access. */}
  }
  const readLegacy=()=>{try{return legacyStorage?.getItem(LEGACY_KEY)??null;}catch{return null;}};
  function discardLegacy(raw){try{if(readLegacy()===raw)legacyStorage.removeItem(LEGACY_KEY);}catch{}}
  // Migration runs once, but an expired dated fallback must not survive a
  // later access simply because IndexedDB was unavailable during migration.
  function pruneLegacy(at){
    const raw=readLegacy();if(!raw)return;
    try{
      const tape=JSON.parse(raw);
      // Retention applies to recognized dated formats regardless of playback rules.
      if(tape?.schema===1 && tape.expiresAt<=(at??retentionTime())){validateReplayTape(tape);discardLegacy(raw);}
    }catch{/* Preserve undated, unknown-format or damaged pre-upgrade data. */}
  }
  function memory(at){if(volatile&&!replayAvailable(volatile,at??retentionTime()))volatile=null;return volatile;}
  async function save(tape){
    // Own the exact validated bytes before yielding to browser storage. The
    // caller and later playback sessions cannot mutate the retained copy.
    let snapshot,invalid;
    try{snapshot=structuredClone(tape);validateReplayTape(snapshot,maxRules);}
    catch(error){invalid={error};}
    const startedAt=retentionTime();pruneLegacy(startedAt);
    // A save is also a retention boundary, including rejected admissions.
    try{
      const compatible=current=>{
        if(current?.id===snapshot.id&&JSON.stringify(current)!==JSON.stringify(snapshot))throw Error('Replay identity conflict');
      };
      try{
        if(invalid)throw invalid.error;
        if(!replayAvailable(snapshot,startedAt))throw Error('Replay is expired');
        compatible(memory());
      }catch(error){
        // Sweep existing storage without submitting rejected bytes. A failed
        // put below is different: do not reopen an unavailable store.
        memory();await pruneDurableRows();memory();throw error;
      }
      let accepted;
      try{accepted=await store.put(snapshot);}catch{
        // A storage outage may preserve the latest recording in memory, but a
        // rejected identity or an expired in-flight recording is not a fallback.
        const current=memory();compatible(current);
        if(replayAvailable(snapshot,retentionTime())&&(!current||newest(snapshot,current)<=0))volatile=snapshot;
        return {durable:false};
      }
      await pruneDurableRows();
      const current=memory();
      if(accepted!==true){if(current?.id===snapshot.id)volatile=null;throw Error('Replay identity conflict');}
      const at=retentionTime();
      if(!replayAvailable(snapshot,at)){
        if(current?.id===snapshot.id)volatile=null;
        await pruneDurable(snapshot.id,at);return {durable:false};
      }
      if(current&&newest(snapshot,current)<=0)volatile=null;
    }finally{
      const at=retentionTime();pruneLegacy(at);
      if(volatile&&!replayAvailable(volatile,at))volatile=null;
    }
    // Final legacy cleanup also observes retention time. Never report a
    // durable recording whose deadline was reached at that boundary.
    if(!replayAvailable(snapshot,observedAt)){
      await pruneDurable(snapshot.id,observedAt);return {durable:false};
    }
    return {durable:true};
  }
  async function migrate(){
    // A caller joining an earlier migration may have observed a replacement.
    // Recheck once after it settles; concurrent joiners share any new attempt.
    if(migrationPending){await migrated;if(migrationPending)return migrated;}
    const raw=readLegacy();let old;
    try{old=raw&&JSON.parse(raw);}catch{}
    // A second tab may publish a new dated recording after the first migration.
    // Cache only bounded identity metadata, not another copy of private commands.
    const identity=old?.schema===1&&typeof old.id==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(old.id)&&
      Number.isSafeInteger(old.createdAt)?JSON.stringify([old.id,old.createdAt]):null;
    if(migrated&&(!identity||identity===migratedIdentity))return migrated;
    migratedIdentity=identity;migrationPending=true;
    migrated=(async()=>{
      if(!old)return;
      try{
        const tape=migrateLegacyReplay(old,retentionTime());validateReplayTape(tape,maxRules);
        migratedIdentity=JSON.stringify([tape.id,tape.createdAt]);
        const at=retentionTime();
        if(!replayAvailable(tape,at)){
          // A clock rollback can hide a valid dated fallback without expiring it.
          // Defer migration until its original creation time, without restamping.
          if(at<tape.createdAt)return false;
          discardLegacy(raw);return;
        }
        // Stamp undated legacy data once, even if IndexedDB is unavailable.
        let stored=raw,stamped=old.schema===1;
        if(!stamped){
          const dated=JSON.stringify(tape);
          try{if(readLegacy()===raw){legacyStorage.setItem(LEGACY_KEY,dated);if(readLegacy()===dated){stored=dated;stamped=true;}}}catch{}
        }
        // If the deadline cannot be persisted in either store, leave the
        // undated legacy bytes untouched and unavailable, not freshly retained.
        if(!stamped){
          try{
            const accepted=await store.put(tape);
            if(accepted===true)discardLegacy(raw);
            // The unstamped path bypasses save(); apply its bounded sweep
            // after any completed put, even if the following read fails.
            await pruneDurableRows();
            if(accepted===true){
              const at=retentionTime();
              if(at>=tape.expiresAt)await pruneDurable(tape.id,at);
            }
          }catch{}
          return;
        }
        const result=await save(tape);if(result.durable)discardLegacy(stored);
      }catch{/* Keep unsupported or damaged pre-upgrade data untouched. */}
    })();
    const attempt=migrated;
    try{if(await attempt===false&&migrated===attempt)migrated=null;}finally{migrationPending=false;}
  }
  async function list(){
    retentionTime();await migrate();pruneLegacy();let rows=[];
    let sweptAt=retentionTime(),deadlines=[];
    const snapshot=typeof store.listSnapshot==='function'&&typeof store.prune==='function';
    try{
      if(snapshot){({rows,deadlines}=await store.listSnapshot(sweptAt));}
      else{rows=await store.list(sweptAt);deadlines=rows.map(x=>x.expiresAt);}
    }catch{}
    const m=memory();
    if(m&&rows.some(x=>x.id===m.id))volatile=null;
    let cutoff,sweepFailed=false;
    // Observe the final listing cutoff before deciding whether another sweep
    // is needed. Every successful follow-up covers an original deadline.
    // After a failed sweep, hide expired rows without retrying the adapter.
    for(;;){
      pruneLegacy(retentionTime());cutoff=retentionTime();
      if(sweepFailed||!deadlines.some(at=>at>sweptAt&&at<=cutoff))break;
      sweptAt=cutoff;
      try{if(snapshot)await store.prune(sweptAt);else await store.list(sweptAt);}catch{sweepFailed=true;}
    }
    pruneLegacy(cutoff);rows=rows.filter(x=>replayAvailable({schema:1,...x},cutoff));
    // Use the same retention boundary for durable and volatile descriptors.
    const fallback=memory(cutoff);if(fallback){if(rows.some(x=>x.id===fallback.id))volatile=null;else rows.push(replayDescriptor(fallback));}
    return rows.sort(newest);
  }
  async function get(id){
    retentionTime();await migrate();pruneLegacy();
    let tape;try{tape=await store.get(id,retentionTime());await pruneDurableRows();}catch{}
    const at=retentionTime();pruneLegacy(at);
    if(tape){
      if(volatile?.id===id)volatile=null;
      if(!replayAvailable(tape,at)){
        if(tape.expiresAt<=at){await pruneDurable(id,at);pruneLegacy(retentionTime());}
        return null;
      }
      try{return structuredClone(validateReplayTape(tape,maxRules));}catch{return null;}
    }
    const m=memory();return m?.id===id?structuredClone(m):null;
  }
  async function latest(){
    // A listed row can expire, disappear or fail validation before playback.
    // Try the remaining snapshot once; never restart listing on a stale row.
    for(const row of await list()){
      const tape=await get(row.id);if(tape)return tape;
    }
    return null;
  }
  return {save,list,get,latest};
}
