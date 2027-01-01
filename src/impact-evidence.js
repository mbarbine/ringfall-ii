// src/impact-evidence.js
// Audit the authoritative rolling event page; repeated observations are not new contacts.
const misses=new Set(['miss','short','evade','evaded','dodge','whiff']);
// Authority retains 24 events. Keep additional overlap without unbounded match history.
const retained=64;
const fields=['t','type','outcome','loss','attacker','defender','slot','target','move','moveId','prop'];
// The canonical stamp in contact-record.js is scalar, bounded and shared by presentation/replay.
const contactFields=['t','slot','target','kind','surface','x','z','outcome'];
const stampValues=contact=>contact==null?null:contactFields.map(key=>contact[key]);
const stampChanged=(contact,previous)=>contact==null?previous!==null:
 previous===null||contactFields.some((key,i)=>!Object.is(contact[key],previous[i]));
const blank=()=>({observed:0,missing:0,duplicates:0,mutations:0,invalidLoss:0,lossOnMiss:0,unquantified:0,hitLoss:0,blockLoss:0,otherLoss:0});
export function createImpactEvidence(){
 let last,totals,priorDuplicates,originals;
 function reset(){last=0;totals=blank();priorDuplicates=new Set();originals=new Map();}
 reset();
 function observe(events=[],admit){
  const seen=new Set(),duplicates=new Set();
  for(const e of events){
   if(!Number.isSafeInteger(e?.n)||e.n<1)continue;
   const prior=originals.get(e.n);
   if(prior && !prior.changed && (fields.some((key,i)=>!Object.is(e[key],prior.values[i]))||stampChanged(e.contact,prior.stamp))){
    prior.changed=true;totals.mutations++;
   }
   // Preserve mutation diagnostics for known serials, but admit only events
   // eligible for this observation's authority clock into the ledger.
   if(admit&&!admit(e))continue;
   if(seen.has(e.n)){
    if(!duplicates.has(e.n)&&!priorDuplicates.has(e.n))totals.duplicates++;
    duplicates.add(e.n);continue;
   }
   seen.add(e.n);
   if(e.n<=last)continue;
   originals.set(e.n,{values:fields.map(key=>e[key]),stamp:stampValues(e.contact),changed:false});
   if(originals.size>retained)originals.delete(originals.keys().next().value);
   totals.missing+=e.n-last-1;last=e.n;totals.observed++;
   if(e.loss==null){
    if(e.outcome==='hit'||e.outcome==='block')totals.unquantified++;
    continue;
   }
   if(!Number.isFinite(e.loss)||e.loss<0){totals.invalidLoss++;continue;}
   if(misses.has(e.outcome)&&e.loss>0)totals.lossOnMiss++;
   const key=e.outcome==='hit'?'hitLoss':e.outcome==='block'?'blockLoss':'otherLoss';
   totals[key]+=Math.round(e.loss*100);
  }
  priorDuplicates=duplicates;
 }
 function report(){return {...totals,hitLoss:totals.hitLoss/100,blockLoss:totals.blockLoss/100,otherLoss:totals.otherLoss/100};}
 return {observe,report,reset};
}
