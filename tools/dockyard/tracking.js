// A single temporal assignment for both participants, in display pixels.
// The operator binds actor 0 to an opening side. A third person, a cut or
// a long loss holds the take until the operator splits or rebinds the shot.
function evidence(body){
  if(!Array.isArray(body)||body.length!==15)throw Error('Unexpected detector topology');
  return body.map(p=>{
    if(p===null)return null;
    if(!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite)||p[2]<0||p[2]>1)
      throw Error('Invalid landmark');
    return p[2]<.35?null:p;
  });
}
const empty=()=>[Array(15).fill(null),Array(15).fill(null)];
const centroid=a=>a.filter(Boolean).reduce((s,p)=>s+p[0],0)/a.filter(Boolean).length;
function cost(track,body,time){
  let total=0,n=0;
  for(const [i,p] of body.entries()){
    const old=track[i];
    if(!p||!old||time-old.time>.1)continue;
    const w=Math.min(old.p[2],p[2])*(i<3?3:1);
    const dt=time-old.time;
    const r=Math.hypot(...[0,1].map(k=>old.p[k]+old.v[k]*dt-p[k]));
    total+=w*r;n+=w;
  }
  return n>=2?total/n:Infinity;
}

export function trackPair(rows,view,method='vision'){
  if(![0,1].includes(view.leftSlot)||!(view.pixelsPerMetre>0))throw Error('Opening identity and metric calibration required.');
  const histories=[[],[]],output=[];
  let last=null,held=false;
  for(const [index,{detections,cut,pts}] of rows.entries()){
    if(!Number.isFinite(pts)||index&&pts<=rows[index-1].pts)throw Error('Invalid presentation clock.');
    if(cut)held=true;
    const bodies=detections.map(evidence);
    const ambiguous=reason=>output.push({pts,points:empty(),reason});
    if(held||last!==null&&pts-last>.1){
      held=true;ambiguous(cut?'cut':'identity-lost');continue;
    }
    if(bodies.length!==2||bodies.some(a=>a.filter(Boolean).length<4)){
      ambiguous('need-two-bodies');continue;
    }
    if(method!=='calibration'){
      const [a,b]=bodies;
      if(last===null){
        const dx=centroid(b)-centroid(a);
        if(Math.abs(dx)<view.pixelsPerMetre*.12){ambiguous('ambiguous-opening');continue;}
        if((dx>0?0:1)!==view.leftSlot)bodies.reverse();
      }else{
        const [x,y]=histories;
        const straight=cost(x,a,pts)+cost(y,b,pts);
        const cross=cost(x,b,pts)+cost(y,a,pts);
        if(Math.min(straight,cross)>view.pixelsPerMetre*.75||
           Math.abs(straight-cross)<view.pixelsPerMetre*.09){ambiguous('ambiguous-pair');continue;}
        if(cross<straight)bodies.reverse();
      }
    }
    for(const [i,body] of bodies.entries())for(const [j,p] of body.entries())if(p){
      const old=histories[i][j];
      const v=[0,1].map(k=>old&&pts-old.time<=.1?
        old.v[k]*.3+.7*(p[k]-old.p[k])/(pts-old.time):0);
      histories[i][j]={p,time:pts,v};
    }
    last=pts;output.push({pts,points:bodies,reason:null});
  }
  return output;
}

// Both clocks use the same reviewed phase boundaries. A near-enough
// decoded timestamp is preferable to inventing a pose during an occlusion.
export function alignPhases(ep,frames,anchors){
  const labels=ep.marks.map(m=>m.label);
  if(!anchors||Object.keys(anchors).length!==labels.length||
    Object.keys(anchors).some(k=>!labels.includes(k)))throw Error('Supply every recorded phase.');
  const sync=ep.marks.map(({tick,label})=>{
    const n=anchors[label],f=frames[n];
    if(!Number.isInteger(n)||!f||f.reason||f.points.some(a=>a.filter(Boolean).length<4))
      throw Error('No reliable pair at '+label+'. Review opening, camera cuts and occlusion.');
    return {tick,n,pts:f.pts};
  });
  for(let i=1;i<sync.length;i++){
    const a=sync[i-1],b=sync[i],scale=60*(b.pts-a.pts)/(b.tick-a.tick);
    if(!(scale>=.5-1e-4&&scale<=2+1e-4)||a.n>=b.n)throw Error('Phase order or duration outside 0.5–2×.');
  }
  let k=1;
  return ep.frames.map((row,t)=>{
    if(t<sync[0].tick||t>sync.at(-1).tick)return null;
    while(sync[k].tick<t)k++;
    const a=sync[k-1],b=sync[k];
    const time=a.pts+(b.pts-a.pts)*(t-a.tick)/(b.tick-a.tick);
    let lo=a.n,hi=b.n;
    while(lo+1<hi){
      const mid=(lo+hi)>>1;
      if(frames[mid].pts<time)lo=mid;else hi=mid;
    }
    const index=time-frames[lo].pts<=frames[hi].pts-time?lo:hi;
    const f=frames[index];
    if(Math.abs(f.pts-time)>.04||f.reason)return null;
    return {...f,index,seconds:f.pts-frames[0].pts,error:f.pts-time};
  });
}
