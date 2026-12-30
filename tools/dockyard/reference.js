// Video stays in memory in this tab. The imported packet has no authority.
const finite=Number.isFinite;
export const edges=[[0,1],[1,2],[1,3],[3,4],[4,5],[1,6],[6,7],[7,8],[0,9],[9,10],[10,11],[0,12],[12,13],[13,14]];
export function validatePacket(p,hash,now=Date.now()){
  const end=Date.parse(p.expires_at);
  if(p.schema!=='frwf2.dockyard.reference.v1'||p.training_eligible!==false||
    !/^[0-9a-f]{64}$/.test(hash)||p.source_sha256!==hash||!finite(end)||end<=now||
    typeof p.rights_ref!=='string'||!p.rights_ref.trim()||!/^[a-f0-9]{64}$/.test(p.candidate_sha256)||
    !/(Z|[+-]\d\d:\d\d)$/.test(p.expires_at)||!['slam','reversal'].includes(p.event)||
    !Number.isSafeInteger(p.anchor)||p.anchor<0||!Array.isArray(p.frames)||p.frames.length>20000||
    !finite(p.frames[p.anchor]?.time)||!Number.isSafeInteger(p.seat)||![0,1].includes(p.seat)||
    !Array.isArray(p.size)||p.size.length!==2||!p.size.every(n=>Number.isSafeInteger(n)&&n>0)||
    !Array.isArray(p.near)||p.near.length!==2||p.near.some(n=>!['left','right','unknown'].includes(n)))
    throw Error('Packet is expired, incompatible or belongs to another video.');
  const native=p.nativeSource;
  if(native!==undefined&&(!p.native||native?.schema!=='frwf2.native-motion.job.v1'||
     ![native.job,native.job_sha256,native.motion_sha256,native.audit_sha256].every(sha)||
     !/^[a-f0-9]{40}$/.test(native.revision)||typeof native.authored_floor_support!=='boolean'||
     native.measured3d!==false||native.native_contact_validated!==false||native.training_eligible!==false))
    throw Error('Invalid fitted guide identity.');
  const names=p.frames[0].actors.map(a=>a.id);
  if(names.length!==2||names.some(n=>typeof n!=='string'||!n.trim())||new Set(names).size!==2)throw Error('Expected two distinct actors.');
  for(const [i,f] of p.frames.entries()){
    const linked=f.pts!==null;
    if(f.index!==i||typeof f.synthetic!=='boolean'||f.actors.length!==2||
       (linked && (!finite(f.pts)||!finite(f.time)||f.time<0||!finite(f.source)||f.source<0||f.synthetic))||
       (!linked && (f.time!==null||f.source!==null)))throw Error('Invalid clock or origin.');
    for(const [k,a] of f.actors.entries()){
      if((native===undefined)!==(a.fittedXYZ===undefined)||native&&(!sha(native.rig_receipts?.[a.profile])||
         !Array.isArray(a.fittedXYZ)||a.fittedXYZ.length!==15||
         a.fittedXYZ.some(v=>!Array.isArray(v)||v.length!==3||v.some(x=>!finite(x)||Math.abs(x)>100))))
        throw Error('Wrong fitted guide joint inventory.');
      if(a.id!==names[k]||!Array.isArray(a.xyz)||a.xyz.length!==15||
         a.xyz.some(v=>!Array.isArray(v)||v.length!==3||v.some(x=>!finite(x)||Math.abs(x)>100))||
         !Array.isArray(a.points)||a.points.length!==15||a.fill.length!==15||
         !a.points.every(pt=>pt===null||linked&&['manual','inferred'].includes(pt.kind)&&
           finite(pt.x)&&finite(pt.y)&&pt.x>=0&&pt.y>=0&&pt.x<=p.size[0]&&pt.y<=p.size[1]))
        throw Error('Invalid evidence or joint order.');
    }
  }
  if(p.native!==undefined)validateBinding(p);
  return p;
}

const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
function validateBinding(p){
  const b=p.native,quality=p.quality;
  if(b.schema!=='frwf2.dockyard.binding.v1'||!sha(b.binding_sha256)||!sha(p.job_fingerprint)||
     b.targets?.length!==2||b.targets[0]!=='chad'||b.targets[1]!=='dale'||
     typeof b.approach!=='boolean'||!finite(b.yawRadians)||Math.abs(b.yawRadians)>Math.PI||
     !['synthetic','authorized-video'].includes(b.sourceKind)||p.near.includes('unknown')||
     quality?.status!=='structural review only'||quality.clip!==p.clip_id||p.clip_id==='G02'||
     quality.frames!==p.frames.length||![quality.rms_jerk_after,quality.rms_jerk_before].every(v=>finite(v)&&v>=0)||
     quality.rms_jerk_after>quality.rms_jerk_before||
     !quality.source_window_metrics||!Number.isSafeInteger(p.decoded_frames)||p.decoded_frames<1||
     !finite(p.max_interpolation_s)||p.max_interpolation_s<=0||p.max_interpolation_s>.1)
    throw Error('Invalid or held native binding.');
  const {selected_supported:s,unsmoothed_fixed_supported:u}=quality.source_window_metrics;
  if(![s?.joint_jerk_rms_m_s3,u?.joint_jerk_rms_m_s3].every(v=>finite(v)&&v>=0)||
     s.joint_jerk_rms_m_s3>u.joint_jerk_rms_m_s3+1e-6)throw Error('Missing or regressed supported motion.');
  const labels=['Tie-up',...(p.event==='slam'?['Lift','Impact']:['Reversal'])];
  if(b.anchors[labels.at(-1)]!==p.anchor||labels.some(k=>!Object.hasOwn(b.anchors,k))||
    Object.keys(b.anchors).some(k=>![...labels,'Both ready',...(b.approach?['Approach']:[])].includes(k)))
    throw Error('Incomplete phase binding.');
  let previous=-1,lastTime=-1;
  for(const name of ['Approach',...labels,'Both ready']){
    const index=b.anchors[name];
    if(index===undefined)continue;
    const f=p.frames[index];
    if(!Number.isSafeInteger(index)||index<=previous||f?.synthetic||f?.hold||!finite(f?.time)||
        f.time<=lastTime||f.actors.some(a=>!a.points.some(Boolean)))throw Error('Invalid anchor support.');
    previous=index;lastTime=f.time;
  }
  const profiles=p.frames[0].actors.map(a=>a.profile);
  if(profiles.some(v=>typeof v!=='string'||!v))throw Error('Missing actor sizing.');
  const held=new Set(p.held_frames);
  if(held.size!==p.held_frames.length||p.held_frames.some(t=>!Number.isSafeInteger(t)||t<0||t>=p.decoded_frames))
    throw Error('Bad source exclusion.');
  let last=null,segment=0;
  for(const f of p.frames){
    if(f.actors.some((a,i)=>a.profile!==profiles[i]))throw Error('Inconsistent actor sizing.');
    if(f.time===null){segment++;continue;}
    if(f.hold||held.has(Math.floor(f.source))||held.has(Math.ceil(f.source))||f.segment!==segment||f.source>p.decoded_frames-1||
      last&&(f.source<last.source||f.pts<last.pts||Math.abs((f.time-last.time)-(f.pts-last.pts))>1e-6))
      throw Error('Inconsistent candidate clock.');
    last=f;
    for(const a of f.actors){
      if(!Array.isArray(a.status)||a.status.length!==15||!Array.isArray(a.fill))
        throw Error('Missing joint provenance.');
      for(const [j,point] of a.points.entries()){
        if(!point)continue;
        if(point.clip!==p.clip_id||!['manual_visible','interpolated_visible'].includes(a.status[j])||
          a.fill[j]!=='observed_2d_with_authored_depth_and_rig_fit'||
          !finite(point.duration_s)||point.duration_s<0||point.duration_s>p.max_interpolation_s||
          point.span?.length!==2||point.span[0]!==Math.floor(f.source)||point.span?.[1]!==Math.ceil(f.source)||
          point.kind==='manual'&&(a.status[j]!=='manual_visible'||!Number.isInteger(f.source)))
          throw Error('Unsupported joint evidence.');
      }
    }
  }
}

// The same exact integer lookup drives the video element, diagnostics and
// retarget solver. No extrapolation, repeat-to-fill or gameplay time warp.
export function referenceIndex(p,ep,tick){
  if(!p.native)return tick-ep.beat+p.anchor;
  const b=p.native;
  if(b.approach!==ep.approach||b.targets.some((id,i)=>id!==ep.options.ids[i]))return null;
  let last=null,answer=null;
  for(const {label,tick:t} of ep.marks){
    const n=b.anchors[label];
    if(n===undefined)continue;
    if(last){
      const rate=(n-last.n)/(t-last.t);
      if(rate<.5||rate>2)throw Error('Review phase map exceeds 0.5–2×.');
      if(tick>=last.t && tick<=t)answer=Math.round(last.n+(tick-last.t)*rate);
    }
    last={n,t};
  }
  return answer;
}

export function sampleReference(p,ep,tick){
  if(!p||ep.seat!==p.seat||(ep.reversal?'reversal':'slam')!==p.event)return null;
  const n=referenceIndex(p,ep,tick);
  const f=n===null?null:p.frames[n];
  if(!f)return null;
  const guide=f.actors.map((a,i)=>{
    const near=p.near[i];
    if(f.synthetic||near==='unknown'||f.time===null)return null;
    return {verifiedSides:true,pelvis:a.points[0],head:a.points[2],
      leftHand:a.points[near==='left'?5:8],rightHand:a.points[near==='left'?8:5]};
  });
  return {...f,guide,links:edges,yaw:p.native?.yawRadians??0};
}
export function mediaTime(tick,ep,offset,packet){
  return packet?sampleReference(packet,ep,tick)?.time??null:offset+(tick-ep.beat)/ep.hz;
}
// Match object-fit: contain, including a portrait or anamorphic source.
export function displayMatches(packet,w,h){
  const [width,height]=packet.size,raster=packet.raster;
  if(!raster)return w===width&&h===height;
  const [n,d]=String(raster.sample_aspect_ratio).split(':').map(Number);
  if(!Number.isFinite(n/d)||!(n/d>0)||!finite(raster.display_rotation_degrees))return false;
  const rotated=Math.round(raster.display_rotation_degrees)%180!==0;
  const ratio=rotated?d/n:n/d;
  return w>0&&h>0&&Math.abs(w-h*width/height*ratio)<=1.1&&
    (Math.abs(w-width)<=1||Math.abs(h-height)<=1);
}

export function rasterMapping(w,h,video,packet){
  const scale=Math.min(w/video.videoWidth,h/video.videoHeight);
  const dx=video.videoWidth*scale,dy=video.videoHeight*scale;
  const x=px=>(w-dx)/2+px*dx/packet.size[0],y=py=>(h-dy)/2+py*dy/packet.size[1];
  return {x,y,pixel(u,v){
    const a=(u-x(0))/dx,b=(v-y(0))/dy;
    if(![a,b].every(z=>finite(z)&&z>=0&&z<=1))return null;
    return [a*packet.size[0],b*packet.size[1]];
  }};
}

export function markers(canvas,video,packet,ref,projection,key,notes=[]){
  const w=canvas.width=canvas.clientWidth,h=canvas.height=canvas.clientHeight;
  if(!ref||ref.time===null)return;
  const ctx=canvas.getContext('2d'),{x,y}=rasterMapping(w,h,video,packet);
  for(const joint of projection?.joints??[]){
    const q=joint[key],p=joint.source;
    ctx.lineWidth=1.5;ctx.strokeStyle=joint.slot?'#ff9367':'#66d9ff';
    ctx.beginPath();ctx.moveTo(x(p[0]),y(p[1]));ctx.lineTo(x(q[0]),y(q[1]));ctx.stroke();
    ctx.strokeRect(x(q[0])-2,y(q[1])-2,4,4);
  }
  if(packet.clip_id==='FRW1'){
    for(const actor of ref.actors)for(const [from,to] of edges){
      const a=actor.points[from],b=actor.points[to];
      if(!a||!b)continue;
      ctx.lineWidth=1.5;ctx.strokeStyle=actor===ref.actors[0]?'#66d9ff':'#ff9367';
      ctx.globalAlpha=Math.min(a.confidence,b.confidence);
      ctx.beginPath();ctx.moveTo(x(a.x),y(a.y));ctx.lineTo(x(b.x),y(b.y));ctx.stroke();
    }
    ctx.globalAlpha=1;
  }
  for(const actor of ref.actors)for(const pt of actor.points){
    if(!pt)continue;
    if(Number.isFinite(pt.confidence))ctx.globalAlpha=.25+.75*pt.confidence;
    ctx.fillStyle=packet.native?.sourceKind==='synthetic'?'#e5aaff':pt.kind==='manual'?'#84f7ff':'#ffc664';ctx.strokeStyle='#151820';
    ctx.beginPath();ctx.arc(x(pt.x),y(pt.y),4,0,Math.PI*2);
    ctx.fill();ctx.stroke();
    ctx.globalAlpha=1;
  }
  for(const note of notes)if(note.source_frame===ref.source&&note.xy){
    ctx.strokeStyle='#ffffff';ctx.lineWidth=2;
    ctx.strokeRect(x(note.xy[0])-6,y(note.xy[1])-6,12,12);
  }
}

// A bookmark in unannotated footage selects only media time. Never pass this
// shape to a pose sampler, or treat neighboring decoded frames as landmarks.
export function validateIntake(p,hash,now=Date.now()){
  const pts=p?.pts_s,windows=p?.windows,flags=p?.flags;
  const bad=()=>{throw Error('Invalid or expired image-only review.');};
  if(p?.schema!=='frwf2.dockyard.intake.v1'||p.source_sha256!==hash||!/^[0-9a-f]{64}$/.test(hash)||
     p.mode!=='image-only'||p.training_eligible!==false||p.rights_verified!==false||
     p.pose_frames!==0||p.rig_binding!==null||p.native!==undefined||p.frames!==undefined||
     typeof p.expires_at!=='string'||!/(Z|[+-]\d\d:\d\d)$/.test(p.expires_at)||!(Date.parse(p.expires_at)>now)||
     !Array.isArray(p.size)||p.size.length!==2||p.size.some(n=>!Number.isInteger(n)||n<1||n>32768)||
     !Array.isArray(pts)||!pts.length||pts.some((t,i)=>!finite(t)||i>0&&t<=pts[i-1])||
     !Array.isArray(windows)||windows.length>128||!Array.isArray(flags)||flags.length>pts.length)bad();
  const ids=new Set();
  let prev=0;
  for(const w of windows){
    if(!w||typeof w.id!=='string'||!/^[A-Za-z0-9_-]{1,48}$/.test(w.id)||ids.has(w.id)||
        ![w.start,w.end,w.marker,w.uncertainty].every(Number.isInteger)||w.uncertainty<1||
        w.start<prev||w.marker-w.uncertainty<w.start||w.marker+w.uncertainty>=w.end||w.end>pts.length)bad();
    ids.add(w.id);
    prev=w.end;
  }
  prev=-1;
  for(const f of flags){
    if(!f||!Number.isInteger(f.frame)||f.frame<=prev||f.frame>=pts.length||
        !Array.isArray(f.reasons)||!f.reasons.length||f.reasons.length>8||
        f.reasons.some(r=>typeof r!=='string'||!/^[a-z0-9-]{1,32}$/.test(r)))bad();
    prev=f.frame;
  }
  if(p.cells!==undefined){
    const cuts=new Set(flags.map(f=>f.frame));
    if(!Array.isArray(p.cells)||p.cells.length!==pts.length)bad();
    p.cells.forEach((pair,i)=>{
      const reset=!i||cuts.has(i)||pts[i]-pts[i-1]>.085;
      if(reset?pair!==null:!Array.isArray(pair)||pair.length!==2||pair.some(x=>!finite(x)||x<0||x>255))bad();
    });
  }
  return p;
}

export function reviewTime(data,index,seconds,offset){
  const pts=data.pts_s,w=data.windows[index];
  const relative=(w?pts[w.marker]-pts[0]:offset)+seconds;
  const start=w?.start??0,end=w?.end??pts.length;
  if(!finite(relative)||relative<pts[start]-pts[0]||relative>(pts[end-1]-pts[0])+1e-8)return null;
  // Use decoded time even when nominal FPS is missing, the source clock
  // starts at a non-zero PTS, or the supplied frame spacing varies.
  let lo=start,hi=end;
  while(lo+1<hi){
    const mid=lo+Math.floor((hi-lo)/2);
    if(pts[mid]-pts[0]<=relative+1e-8)lo=mid;
    else hi=mid;
  }
  const flag=data.flags.find(f=>Math.abs(f.frame-lo)<=1);
  if(data.flags.some(f=>f.frame===lo+1&&f.reasons.includes('timestamp-gap'))&&relative>pts[lo]-pts[0]+1e-8)return null;
  return {time:pts[lo]-pts[0],frame:lo,pts:pts[lo],reasons:flag?.reasons??[],uncertainty:w?.uncertainty};
}
