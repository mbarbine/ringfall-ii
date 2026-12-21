// Read-only measurement; authority state alone must not satisfy a visual gate.
const parts=['head','chest','leftHand','rightHand','leftFoot','rightFoot'];
const vector=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const distance=(a,b)=>Math.hypot(...a.map((n,i)=>n-b[i]));
const relative=(p,b)=>b.map((n,i)=>n-p[i]);

export function observedMove(report,{slot,move,afterTick}) {
  const started=(report?.receipts??[]).find(r=>r.slot===slot&&r.status==='started'&&r.move===move&&
    r.tick>=afterTick&&Number.isSafeInteger(r.actionInstance));
  if(!started)return null;
  const poses=[];
  for(const frame of report.frames??[]) {
    const p=frame.players.find(f=>f.slot===slot);
    if(p?.instance!==started.actionInstance||p.move!==move||frame.poseTick<started.tick||
      !vector(p.bones?.pelvis)||!parts.every(k=>vector(p.bones?.[k])))continue;
    if(poses.length&&frame.poseTick<=poses.at(-1).tick)continue;
    poses.push({tick:frame.poseTick,pelvis:p.bones.pelvis,
      shape:parts.map(k=>relative(p.bones.pelvis,p.bones[k]))});
  }
  let travel=0, articulation=0;
  for(const a of poses)for(const b of poses){
    travel=Math.max(travel,distance(a.pelvis,b.pelvis));
    articulation=Math.max(articulation,...a.shape.map((n,i)=>distance(n,b.shape[i])));
  }
  return {started,frames:poses.length,firstPoseTick:poses[0]?.tick??null,lastPoseTick:poses.at(-1)?.tick??null,travel,articulation};
}
