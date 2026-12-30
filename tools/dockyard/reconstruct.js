// Estimate a shared stage from one calibrated view (game depth prior) or
// two synchronized views (orthographic triangulation). This is a review
// scaffold, never a measurement of root motion, scale, impact or force.
import {Vector3} from 'three';
import {mapping} from './guide.js';
import {edges} from './reference.js';
import {alignPhases} from './tracking.js';

export const names=mapping('left');
const up=new Vector3(0,1,0);
const rotated=(point,yaw)=>new Vector3(...point).applyAxisAngle(up,yaw).toArray();
const bound=(x,max)=>Math.max(-max,Math.min(max,x));
const image=(v,p)=>[(p[0]-v.origin[0])/v.pixelsPerMetre,(v.origin[1]-p[1])/v.pixelsPerMetre];
const distance=(p,q)=>Math.hypot(...q.map((x,k)=>x-p[k]));
const direction=(a,b)=>new Vector3(...b).sub(new Vector3(...a));

export function validateView(v){
  const finite=Number.isFinite;
  if(!v||!Array.isArray(v.size)||v.size.length!==2||v.size.some(n=>!Number.isInteger(n)||n<32||n>4096)||
    v.size[0]*v.size[1]>8294400||!Array.isArray(v.origin)||v.origin.length!==2||
    v.origin.some((x,i)=>!finite(x)||x<0||x>v.size[i])||!finite(v.pixelsPerMetre)||
    v.pixelsPerMetre<16||v.pixelsPerMetre>Math.max(...v.size)*2||!finite(v.yawRadians)||
    Math.abs(v.yawRadians)>Math.PI||!Number.isInteger(v.leftSlot)||![0,1].includes(v.leftSlot)||
    typeof v.sha256!=='string'||!/^[a-f0-9]{64}$/.test(v.sha256))throw Error('Invalid camera calibration or digest.');
}

function position(views,p,q,prior){
  const [v,w]=views;
  const [x,y]=image(v,p);
  let z=rotated(prior,-v.yawRadians)[2],confidence=p[2],stereo=false;
  if(w&&q){
    const angle=v.yawRadians-w.yawRadians;
    const [u,b]=image(w,q);
    const estimate=(u-x*Math.cos(angle))/Math.sin(angle);
    if(Math.abs(y-b)<.13&&Math.abs(estimate-z)<1.2){
      z=estimate;
      confidence=Math.min(p[2],q[2]);stereo=true;
    }
  }
  const xyz=rotated([x,y,z],v.yawRadians);
  return {xyz,pixel:p.slice(0,2),confidence,stereo};
}

// A damped position tracker with two substeps and a length constraint
// sweep. Missing joints immediately drop history. No inferred point is
// promoted into an observed landmark. Keep a single world-space wrist
// separation for either view, with the native grip solver as final owner.
function refine(track,prior,history,phase){
  const state={};
  for(const [name,p] of Object.entries(track)){
    const old=history?.[name];
    const velocity=[0,0,0];
    if(old&&old.phase===phase){
      for(let i=0;i<3;i++){
        const goal=p.xyz[i];
        let x=old.xyz[i],v=old.velocity[i];
        const omega=70+34*p.confidence;
        for(let j=0;j<2;j++){
          // Implicit spring/damper avoids an unstable explicit high gain.
          const h=1/120,g=1+omega*h;
          v=bound((v+h*omega*omega*(goal-x))/(g*g),14);
          x+=h*v;
        }
        p.xyz[i]=goal+bound(x-goal,.055);
        velocity[i]=v;
      }
    }
    state[name]={xyz:p.xyz,velocity,phase};
  }
  for(let j=0;j<4;j++)for(const [from,to] of edges){
    const a=names[from],b=names[to],l=track[a],r=track[b];
    if(!l||!r)continue;
    const delta=direction(l.xyz,r.xyz),length=delta.length();
    if(length<1e-5)continue;
    const target=distance(prior[a],prior[b]);
    // Shoulders and hips are anatomical proxies, not fitted bone heads.
    const error=bound(length-target,.14)*.48;
    const share=from===0?0:r.confidence/(l.confidence+r.confidence);
    delta.setLength(error).toArray().forEach((v,i)=>{
      l.xyz[i]+=share*v;
      r.xyz[i]-=(1-share)*v;
    });
  }
  return state;
}

export function reconstruct(ep,shots,views){
  if(![1,2].includes(shots.length)||shots.length!==views.length)throw Error('Use one or two cameras.');
  views.forEach(validateView);
  if(views.length===2&&(views[0].sha256===views[1].sha256||
     Math.abs(Math.sin(views[0].yawRadians-views[1].yawRadians))<.5))
    throw Error('The second view needs a distinct source and at least 30° of parallax.');
  const mapped=shots.map((shot,i)=>{
    if(views[i].sha256!==shot.hash||!shot.size.every((x,k)=>x===views[i].size[k]))
      throw Error('Camera and source mismatch.');
    return alignPhases(ep,shot.frames,views[i].anchors);
  });
  const history=[null,null],runs=[{},{}];
  let total=0,stereo=0;
  const frames=ep.frames.map((row,t)=>{
    const a=mapped[0][t],b=mapped[1]?.[t];
    if(!a){history.fill(null);return null;}
    const points=a.points.map((body,i)=>{
      const track={},prior=row.players[i].bones;
      for(const [j,p] of body.entries()){
        const name=names[j];
        if(!p)continue;
        const q=b&&Math.abs(a.error-b.error)<.025?b.points[i][j]:null;
        const value=position(views,p,q,prior[name]);
        if(value.xyz.some(n=>!Number.isFinite(n)||Math.abs(n)>10))throw Error('Calibrate source scale and floor.');
        if(!history[i]?.[name])runs[i][name]=t;
        track[name]={...value,run:runs[i][name],corrected:!!p[3]||!!q?.[3]};
        total++;if(value.stereo)stereo++;
      }
      history[i]=refine(track,prior,history[i],row.phase);
      return track;
    });
    return {index:t,phase:row.phase,source:a.index,pts:a.pts,time:a.seconds,points,
      second:b?{source:b.index,pts:b.pts}:null};
  });
  return {frames,total,stereo};
}
