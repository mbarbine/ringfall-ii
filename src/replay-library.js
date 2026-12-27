// src/replay-library.js — Private browser replay storage, expiring after 12 hours.
import {validateReplayTape,replayAvailable,replayDescriptor,migrateLegacyReplay} from './replay-tape.js';
const LEGACY_KEY='ringfall2.replay';
const newest=(a,b)=>b.createdAt-a.createdAt||a.id.localeCompare(b.id);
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
    const database=await db();
    return new Promise((resolve,reject)=>{
      const tx=database.transaction('tapes','readwrite'),store=tx.objectStore('tapes');let value;
      tx.oncomplete=()=>resolve(value);tx.onerror=()=>reject(tx.error??Error('Replay storage failed'));tx.onabort=()=>reject(tx.error??Error('Replay storage aborted'));
      try{work(store,v=>{value=v;});}catch(error){try{tx.abort();}catch{}reject(error);}
    });
  }
  return {
    put(tape){return transaction((store,done)=>{const r=store.get(tape.id);r.onsuccess=()=>{
      if(r.result){done(JSON.stringify(r.result)===JSON.stringify(tape));return;}store.add(tape);done(true);
    };});},
    get(id,now){return transaction((store,done)=>{const r=store.get(id);r.onsuccess=()=>{
      if(r.result&&replayAvailable(r.result,now))done(r.result);else{if(r.result)store.delete(id);done(null);}
    };});},
    list(now){return transaction((store,done)=>{const rows=[],r=store.openCursor();r.onsuccess=()=>{
      const c=r.result;if(!c){done(rows.sort(newest));return;}
      try{if(replayAvailable(c.value,now))rows.push(replayDescriptor(c.value));else c.delete();}catch{c.delete();}
      c.continue();
    };});},
  };
}
export function createReplayLibrary({store,legacyStorage,now=Date.now,maxRules=Number.MAX_SAFE_INTEGER}){
  let volatile=null,migrated=null;
  const readLegacy=()=>{try{return legacyStorage?.getItem(LEGACY_KEY)??null;}catch{return null;}};
  function discardLegacy(raw){try{if(readLegacy()===raw)legacyStorage.removeItem(LEGACY_KEY);}catch{}}
  // Migration runs once, but an expired dated fallback must not survive a
  // later access simply because IndexedDB was unavailable during migration.
  function pruneLegacy(){
    const raw=readLegacy();if(!raw)return;
    try{
      const tape=JSON.parse(raw);
      if(tape?.schema===1 && tape.expiresAt<=now()){validateReplayTape(tape,maxRules);discardLegacy(raw);}
    }catch{/* Preserve undated, unsupported or damaged pre-upgrade data. */}
  }
  function memory(){if(volatile&&!replayAvailable(volatile,now()))volatile=null;return volatile;}
  async function save(tape){
    validateReplayTape(tape,maxRules);if(!replayAvailable(tape,now()))throw Error('Replay is expired');
    // Keep the most recent result usable even if private browsing/quota blocks storage.
    const current=memory();if(!current||newest(tape,current)<=0)volatile=tape;
    try{
      if(await store.put(tape)!==true)throw Error('Replay identity conflict');
      if(volatile===tape)volatile=null;return {durable:true};
    }catch{return {durable:false};}
  }
  async function migrate(){
    if(migrated)return migrated;
    migrated=(async()=>{
      const raw=readLegacy();if(!raw)return;
      try{
        const old=JSON.parse(raw),tape=migrateLegacyReplay(old,now());validateReplayTape(tape,maxRules);
        if(!replayAvailable(tape,now())){discardLegacy(raw);return;}
        // Stamp undated legacy data once, even if IndexedDB is unavailable.
        let stored=raw,stamped=old.schema===1;
        if(!stamped){
          const dated=JSON.stringify(tape);
          try{if(readLegacy()===raw){legacyStorage.setItem(LEGACY_KEY,dated);if(readLegacy()===dated){stored=dated;stamped=true;}}}catch{}
        }
        // If the deadline cannot be persisted in either store, leave the
        // undated legacy bytes untouched and unavailable, not freshly retained.
        if(!stamped){
          try{if(await store.put(tape)===true)discardLegacy(raw);}catch{}
          return;
        }
        const result=await save(tape);if(result.durable)discardLegacy(stored);
      }catch{/* Keep unsupported or damaged pre-upgrade data untouched. */}
    })();return migrated;
  }
  async function list(){
    await migrate();pruneLegacy();let rows=[];try{rows=await store.list(now());}catch{}
    const m=memory();if(m)rows=[replayDescriptor(m),...rows.filter(x=>x.id!==m.id)];
    return rows.filter(x=>replayAvailable({schema:1,...x},now())).sort(newest);
  }
  async function get(id){
    await migrate();pruneLegacy();const m=memory();if(m?.id===id)return m;
    try{const tape=await store.get(id,now());return tape&&replayAvailable(tape,now())?validateReplayTape(tape,maxRules):null;}catch{return null;}
  }
  return {save,list,get,async latest(){const [row]=await list();return row?get(row.id):null;}};
}
