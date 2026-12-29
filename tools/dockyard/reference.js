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
  const names=p.frames[0].actors.map(a=>a.id);
  if(names.length!==2||new Set(names).size!==2)throw Error('Expected two distinct actors.');
  for(const [i,f] of p.frames.entries()){
    const linked=f.pts!==null;
    if(f.index!==i||typeof f.synthetic!=='boolean'||f.actors.length!==2||
       (linked && (!finite(f.pts)||!finite(f.time)||f.time<0||!finite(f.source)||f.source<0||f.synthetic))||
       (!linked && (f.time!==null||f.source!==null)))throw Error('Invalid clock or origin.');
    for(const [k,a] of f.actors.entries()){
      if(a.id!==names[k]||!Array.isArray(a.xyz)||a.xyz.length!==15||
         a.xyz.some(v=>!Array.isArray(v)||v.length!==3||v.some(x=>!finite(x)||Math.abs(x)>100))||
         !Array.isArray(a.points)||a.points.length!==15||a.fill.length!==15||
         !a.points.every(pt=>pt===null||linked&&['manual','inferred'].includes(pt.kind)&&
           finite(pt.x)&&finite(pt.y)&&pt.x>=0&&pt.y>=0&&pt.x<=p.size[0]&&pt.y<=p.size[1]))
        throw Error('Invalid evidence or joint order.');
    }
  }
  return p;
}
export function sampleReference(p,ep,tick){
  if(!p||ep.seat!==p.seat||(ep.reversal?'reversal':'slam')!==p.event)return null;
  const f=p.frames[tick-ep.beat+p.anchor];
  if(!f)return null;
  const guide=f.actors.map((a,i)=>{
    const near=p.near[i];
    if(f.synthetic||near==='unknown'||f.time===null)return null;
    return {verifiedSides:true,pelvis:a.points[0],head:a.points[2],
      leftHand:a.points[near==='left'?5:8],rightHand:a.points[near==='left'?8:5]};
  });
  return {...f,guide,links:edges};
}
export function mediaTime(tick,ep,offset,packet){
  return packet?sampleReference(packet,ep,tick)?.time??null:offset+(tick-ep.beat)/ep.hz;
}
export function markers(canvas,video,packet,ref){
  const w=canvas.width=canvas.clientWidth,h=canvas.height=canvas.clientHeight;
  if(!ref||ref.time===null)return;
  const ctx=canvas.getContext('2d'),scale=Math.min(w/video.videoWidth,h/video.videoHeight);
  const dx=video.videoWidth*scale,dy=video.videoHeight*scale;
  for(const actor of ref.actors)for(const pt of actor.points){
    if(!pt)continue;
    ctx.fillStyle=pt.kind==='manual'?'#84f7ff':'#ffc664';ctx.strokeStyle='#151820';
    ctx.beginPath();ctx.arc((w-dx)/2+pt.x*dx/packet.size[0],(h-dy)/2+pt.y*dy/packet.size[1],4,0,Math.PI*2);
    ctx.fill();ctx.stroke();
  }
}
