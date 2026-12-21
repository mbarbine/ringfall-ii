// src/impact-evidence.js
// Audit the authoritative rolling event page; repeated observations are not new contacts.
const misses=new Set(['miss','short','evade','evaded','dodge','whiff']);
const blank=()=>({observed:0,missing:0,duplicates:0,invalidLoss:0,lossOnMiss:0,unquantified:0,hitLoss:0,blockLoss:0,otherLoss:0});
export function createImpactEvidence(){
 let last,totals,priorDuplicates;
 function reset(){last=0;totals=blank();priorDuplicates=new Set();}
 reset();
 function observe(events=[]){
  const seen=new Set(),duplicates=new Set();
  for(const e of events){
   if(!Number.isSafeInteger(e?.n)||e.n<1)continue;
   if(seen.has(e.n)){
    if(!duplicates.has(e.n)&&!priorDuplicates.has(e.n))totals.duplicates++;
    duplicates.add(e.n);continue;
   }
   seen.add(e.n);
   if(e.n<=last)continue;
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
