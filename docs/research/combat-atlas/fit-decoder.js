// The two historical scripts stay intact. Apply only the frozen, indexed
// coordinates in fitted-comparison.js to a fresh byte array for this view.
'use strict';
function comparisonFit(row,change){
  if(!change)return row;
  const read=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const bytes=read(row.data),patch=read(change.patch);
  if(row.key!==change.oldKey||bytes.length!==row.size*180||patch.length!==4*change.changes||
     !change.changes||!/^[0-9a-f]{64}$/.test(change.key))throw Error('Wrong fit comparison for '+row.id);
  const out=new DataView(bytes.buffer),delta=new DataView(patch.buffer);
  let previous=-1,peak=0,at=-1;
  for(let i=0;i<patch.length;i+=4){
    const index=delta.getUint16(i,true),mm=delta.getInt16(i+2,true);
    if(index<=previous||2*index>=bytes.length)throw Error('Unordered fit coordinate');
    const distance=Math.abs(out.getInt16(2*index,true)-mm);
    if(!distance)throw Error('Empty fit change');
    if(distance>peak){peak=distance;at=index;}
    out.setInt16(2*index,mm,true);
    previous=index;
  }
  if(peak!==change.peak||at!==change.at)throw Error('Inconsistent fit difference');
  let raw='';
  for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return {...row,key:change.key,data:btoa(raw)};
}
