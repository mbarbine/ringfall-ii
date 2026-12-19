// src/visual-action-audit.js
// Read-only, bounded qualification of presented rig motion by action instance.
const terminal=new Set(['started','rejected','canceled','expired']);
const names=['leftHand','rightHand','leftFoot','rightFoot','head','chest'];
export function createVisualActionAudit(limit=512){
  const rows=new Map(),instances=new Map();
  let seq=0,frames=0,invalid=0,maxGapMs=0,lastAt=null;
  function reset(){rows.clear();instances.clear();seq=frames=invalid=maxGapMs=0;lastAt=null;}
  function receipts(f){
    for(const r of f?.inputReceipts??[]){
      if(r.seq<=seq)continue;
      seq=r.seq;
      if(r.pressId==null||!terminal.has(r.status))continue;
      const row={...r,frames:0,motion:0,peak:0};
      rows.set(r.pressId,row);
      if(r.status==='started'&&r.actionInstance!=null)instances.set(r.actionInstance,row);
      while(rows.size>limit){const key=rows.keys().next().value,old=rows.get(key);rows.delete(key);
        if(instances.get(old.actionInstance)===old)instances.delete(old.actionInstance);}
    }
  }
  function frame(f,actor,at){
    frames++;
    if(lastAt!=null)maxGapMs=Math.max(maxGapMs,at-lastAt);
    lastAt=at;
    const pelvis=actor?.bones?.pelvis?.matrixWorld?.elements;
    if(!pelvis){invalid++;return;}
    const points=names.map(name=>{const a=actor.bones[name]?.matrixWorld?.elements;
      return a?[a[12]-pelvis[12],a[13]-pelvis[13],a[14]-pelvis[14]]:null;});
    if(points.some(p=>!p||!p.every(Number.isFinite))){invalid++;return;}
    const row=instances.get(f?.actionInstance);
    if(!row||f.action!==row.move)return;
    row.frames++;
    row.kind=f.strikeKey??null;
    const indices=row.kind==='P'?[0,1]:row.kind==='K'?[2,3]:[0,1,2,3,4,5];
    if(row.last){const d=Math.max(...indices.map(i=>Math.hypot(...points[i].map((x,j)=>x-row.last[i][j]))));
      row.motion+=d;row.peak=Math.max(row.peak,d);}
    row.last=points;
  }
  function report(){return {frames,invalid,maxGapMs,rows:[...rows.values()].map(({last,...r})=>({...r}))};}
  return {reset,receipts,frame,report};
}
