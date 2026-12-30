// src/visual-action-audit.js
// Read-only, bounded qualification of presented rig motion by action instance.
import {inputEffect} from "./input-effect.js";
import {mountedFollowup,mountedFrame} from "./mounted-action.js";
import {beatOpen} from "./chain.js";
const terminal=new Set(['started','rejected','canceled','expired']);
const names=['leftHand','rightHand','leftFoot','rightFoot','head','chest'];
// Invert the affine pelvis basis so locomotion and whole-rig turning cannot
// masquerade as articulation. Reject degenerate or nonfinite samples.
function pelvisLocal(m){
  if(!m||m.length!==16||!Array.from(m).every(Number.isFinite)||m[3]!==0||m[7]!==0||m[11]!==0||m[15]!==1)return null;
  const [a,b,c,,d,e,f,,g,h,i]=m;
  const u=[e*i-f*h,f*g-d*i,d*h-e*g],v=[h*c-i*b,i*a-g*c,g*b-h*a],w=[b*f-c*e,c*d-a*f,a*e-b*d];
  const det=a*u[0]+b*u[1]+c*u[2],scale=Math.hypot(a,b,c)*Math.hypot(d,e,f)*Math.hypot(g,h,i);
  if(!Number.isFinite(det)||!Number.isFinite(scale)||scale===0||Math.abs(det)<=scale*1e-10)return null;
  return p=>{
    if(!p||p.length!==16)return null;
    const x=p[12]-m[12],y=p[13]-m[13],z=p[14]-m[14];
    return [u,v,w].map(r=>(r[0]*x+r[1]*y+r[2]*z)/det);
  };
}
export function createVisualActionAudit(limit=512){
  const rows=new Map(),instances=new Map();
  let seq=0,frames=0,invalid=0,maxGapMs=0,lastAt=null,lastRow=null;
  function reset(){rows.clear();instances.clear();seq=frames=invalid=maxGapMs=0;lastAt=lastRow=null;}
  function receipts(f){
    for(const r of f?.inputReceipts??[]){
      if(!Number.isSafeInteger(r.seq)||r.seq<=0){invalid++;continue;}
      if(r.seq<=seq)continue;
      seq=r.seq;
      if(r.pressId==null||!terminal.has(r.status))continue;
      const existing=rows.get(r.pressId);
      if(existing){
        if(existing.status!==r.status||existing.actionInstance!==r.actionInstance||existing.move!==r.move)invalid++;
        continue;
      }
      const row={...r,frames:0,motion:0,peak:0};
      rows.set(r.pressId,row);
      if(r.status==='started' && (r.reason==='hold-pressure'||r.reason==='hold-escape')){
        // Beat commands adjust an existing reciprocal hold. Validate the
        // scored side and window without claiming a new rig instance.
        row.kind='beat';
        if(!inputEffect(r)||r.act!==(r.reason==='hold-pressure'?'action':'grapple')||
           r.actionInstance!=null||!Number.isSafeInteger(r.age)||r.age<0||!beatOpen(r.age)||
           r.beat!==Math.floor(r.age/42))invalid++;
      }else if(r.status==='started' && r.move==='escape-effort'){
        // A tap advances the existing struggle meter. It owns no new
        // pose and cannot claim motion from the hold or the next strike.
        row.kind='effort';
        if(r.actionInstance!=null || !Number.isSafeInteger(r.points) || !Number.isSafeInteger(r.required) ||
           r.points<1 || r.points>r.required || r.reason!==(r.points===r.required?'escaped':'struggle'))invalid++;
      }else if(inputEffect(r)){
        row.kind='adjustment';
        const instantaneous=['release-canceled','chair-counter','surge-approach','escape'].includes(r.reason);
        if(!instantaneous&&(!Number.isSafeInteger(r.actionInstance)||r.actionInstance<0))invalid++;
      }else if(mountedFollowup(r)){
        row.kind='mounted';
        const parent=instances.get(r.actionInstance);
        if(parent&&(parent.move!=='mount'||parent.pressId===r.pressId))invalid++;
      }else if(r.status==='started'){
        // An ambiguous or missing instance must never borrow rendered motion.
        if(!Number.isSafeInteger(r.actionInstance)||r.actionInstance<0||instances.has(r.actionInstance))invalid++;
        else instances.set(r.actionInstance,row);
      }
      while(rows.size>limit){const key=rows.keys().next().value,old=rows.get(key);rows.delete(key);
        if(instances.get(old.actionInstance)===old)instances.delete(old.actionInstance);}
    }
  }
  function frame(f,actor,at){
    frames++;
    const mounted=mountedFrame(f);
    const row=mounted?rows.get(mounted.pressId):instances.get(f?.actionInstance);
    if(lastRow&&lastRow!==row)delete lastRow.last;
    lastRow=row??null;
    if(!Number.isFinite(at)||(lastAt!=null&&at<lastAt)){
      invalid++;if(row)delete row.last;return;
    }
    if(lastAt!=null)maxGapMs=Math.max(maxGapMs,at-lastAt);
    lastAt=at;
    const local=pelvisLocal(actor?.bones?.pelvis?.matrixWorld?.elements);
    const points=local?names.map(name=>local(actor.bones[name]?.matrixWorld?.elements)):null;
    if(!points||points.some(p=>!p||!p.every(Number.isFinite))){invalid++;if(row)delete row.last;return;}
    if(!row||((mounted?mounted.move:f.action)??null)!==(row.move??null)){if(row)delete row.last;return;}
    // The sampled pose must belong to the physical edge, not just the move and instance.
    if(mounted?row.kind!=='mounted'||mounted.tick!==row.tick||mounted.actionInstance!==row.actionInstance:
       f.actionPressId!==row.pressId){invalid++;delete row.last;return;}
    row.frames++;
    row.kind=mounted?'mounted':f.strikeKey??f.mode??null;
    const indices=/headbutt|head_bop/.test(row.move)?[4]:row.kind==='P'||mounted?[0,1]:row.kind==='K'?[2,3]:[0,1,2,3,4,5];
    if(row.last){const d=Math.max(...indices.map(i=>Math.hypot(...points[i].map((x,j)=>x-row.last[i][j]))));
      row.motion+=d;row.peak=Math.max(row.peak,d);}
    row.last=points;
    return {frames:row.frames,motion:row.motion,peak:row.peak};
  }
  function report(){return {frames,invalid,maxGapMs,rows:[...rows.values()].map(({last,...r})=>({...r}))};}
  return {reset,receipts,frame,report};
}
