// Weak perspective is an explicit inspection assumption. It cannot recover
// camera intrinsics, metric scale or depth. Use one locked fit for both
// sides of a comparison, never independently align the corrected output.
import {Vector3} from 'three';

const up=new Vector3(0,1,0);
const unit=v=>new Vector3(...v);
export function imageBearing(axis,a,b,yaw){
  if(!a.pixel||!b.pixel)return 0;
  const x=b.pixel[0]-a.pixel[0],y=a.pixel[1]-b.pixel[1];
  if(Math.hypot(x,y)<5)return 0;
  const d=axis.clone().applyAxisAngle(up,-yaw);
  if(Math.hypot(d.x,d.y)<.045)return 0;
  const error=Math.atan2(d.x*y-d.y*x,d.x*x+d.y*y);
  // A near-reversed projected limb is ambiguous. Keep the authored axis.
  if(Math.abs(error)>.9)return 0;
  const trust=a.basis.startsWith('manual-')&&b.basis.startsWith('manual-')?.55:.3;
  const delta=Math.max(-.23,Math.min(.23,error*trust));
  d.applyAxisAngle(new Vector3(0,0,1),delta);
  axis.copy(d.applyAxisAngle(up,yaw));
  return delta;
}

export function compareProjection(row,sample,players,yaw){
  if(!sample||yaw===undefined)return null;
  const xy=v=>{
    const p=unit(v).applyAxisAngle(up,-yaw);
    return [p.x,-p.y];
  };
  const pairs=sample.points.flatMap((track,i)=>Object.entries(track).flatMap(([name,p])=>p.pixel?
    [{slot:i,name,src:p.pixel,a:xy(row.players[i].bones[name]),b:xy(players[i].bones[name]),basis:p.basis}]:[]));
  if([0,1].some(i=>pairs.filter(p=>p.slot===i).length<3))return null;
  let weights=pairs.map(()=>1),scale,offset;
  for(let iteration=0;iteration<4;iteration++){
    const total=weights.reduce((a,b)=>a+b,0);
    const mean=key=>[0,1].map(j=>pairs.reduce((s,p,i)=>s+weights[i]*p[key][j],0)/total);
    const a=mean('a'),b=mean('src');
    let top=0,bottom=0;
    for(const [i,p] of pairs.entries())for(let j=0;j<2;j++){
      top+=weights[i]*(p.a[j]-a[j])*(p.src[j]-b[j]);
      bottom+=weights[i]*(p.a[j]-a[j])**2;
    }
    if(bottom<1e-6||top<=0)return null;
    scale=top/bottom;offset=b.map((x,j)=>x-scale*a[j]);
    weights=pairs.map(p=>Math.min(1,8/Math.max(.01,Math.hypot(...p.a.map((x,j)=>x*scale+offset[j]-p.src[j])))));
  }
  const project=v=>v.map((x,j)=>scale*x+offset[j]);
  const residual=(v,p)=>Math.hypot(...project(v).map((x,j)=>x-p.src[j]));
  const rms=key=>Math.sqrt(pairs.reduce((s,p)=>s+residual(p[key],p)**2,0)/pairs.length);
  return {basis:'uncalibrated paired weak perspective, robust scale + offset on engine pose',
    scalePxPerRigM:scale,offsetPx:offset,count:pairs.length,engineRmsPx:rms('a'),retargetRmsPx:rms('b'),
    joints:pairs.map(p=>({slot:p.slot,name:p.name,source:p.src,basis:p.basis,
      engine:project(p.a),retarget:project(p.b)}))};
}
