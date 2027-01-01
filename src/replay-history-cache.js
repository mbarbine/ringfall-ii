// src/replay-history-cache.js
// Authority replaces these two bounded ledger arrays on every write.
// Reuse their detached snapshots until the next publication. Mutable pose
// context is still cloned per tick by the recorder.
// Published ledger snapshots are shared by multiple replay frames. Seal the
// detached record graph once so a viewer cannot amend earlier frames.
function sealLedger(value){
 const seen=new WeakSet(),pending=[value];
 let shareable=true;
 while(pending.length){
   const entry=pending.pop();
   if(!entry||typeof entry!=="object"||seen.has(entry))continue;
   const proto=Object.getPrototypeOf(entry);
   if(!Array.isArray(entry)&&proto!==Object.prototype&&proto!==null){shareable=false;continue;}
   seen.add(entry);
   for(const child of Object.values(entry))if(child&&typeof child==="object")pending.push(child);
   Object.freeze(entry);
 }
 return shareable;
}
export function createHistoryCache(clone=structuredClone){
 const published=new WeakMap();
 return value=>{
   if(!Array.isArray(value))return clone(value);
   let copy=published.get(value);
   // Built-in mutable objects cannot be made immutable by Object.freeze.
   // Keep those snapshots detached per frame rather than publishing them.
   if(!copy){copy=clone(value);if(sealLedger(copy))published.set(value,copy);}
   return copy;
 };
}
