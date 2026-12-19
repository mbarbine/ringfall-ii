// src/replay-history-cache.js
// Authority replaces these two bounded ledger arrays on every write.
// Reuse their detached snapshots until the next publication. Mutable pose
// context is still cloned per tick by the recorder.
export function createHistoryCache(clone=structuredClone){
 const published=new WeakMap();
 return value=>{
   if(!Array.isArray(value))return clone(value);
   let copy=published.get(value);
   if(!copy){copy=clone(value);published.set(value,copy);}
   return copy;
 };
}
