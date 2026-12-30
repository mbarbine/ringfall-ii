// Portable, bounded input to the Dockyard fitter. The only imported values
// that can move a bone are calibrated direction hints. No user-supplied
// transform, skin, command, URL or model becomes part of the game.
import {Vector3} from 'three';
import {names,validateView} from './reconstruct.js';
import {simulate} from './episode.js';

const codec='FRW1',rowBytes=20+30*12,headerLimit=8192;
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
const hex=a=>Array.from(a,v=>v.toString(16).padStart(2,'0')).join('');
const digest=async a=>new Uint8Array(await crypto.subtle.digest('SHA-256',a));
const validHash=h=>typeof h==='string'&&/^[0-9a-f]{64}$/.test(h);
const integer=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const fail=reason=>{throw Error('Motion take · '+reason);};
const exact=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&
  Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));

export const maximumTakeBytes=8+headerLimit+421*rowBytes+32;

function checkHeader(h,now){
  if(!exact(h,['schema','compiler','revision','action','rules','hz','seat','approach','ids','count','source',
    'rightsRef','expiresAt','scope','views','calibration','corrections','review'])||
    h.schema!==1||h.compiler!=='dockyard-1.0.0'||typeof h.revision!=='string'||!/^[a-f0-9]{40}$/.test(h.revision)||
    h.action!=='dockyard_powerslam'||h.rules!==39||h.hz!==60||!integer(h.seat,0,1)||
    typeof h.approach!=='boolean'||!integer(h.count,2,421)||!Array.isArray(h.ids)||h.ids.length!==2||
    h.ids[0]!=='chad'||h.ids[1]!=='dale'||!['engine-simulation','authorized-video'].includes(h.source)||
    typeof h.rightsRef!=='string'||!/^[A-Za-z0-9_-]{1,64}$/.test(h.rightsRef)||
    !['review','review-practice','review-practice-learning'].includes(h.scope)||h.review!=='pending'||
    !Array.isArray(h.views)||![1,2].includes(h.views.length)||!validHash(h.calibration)||
    !(h.corrections===null||validHash(h.corrections)))fail('unsupported header');
  const end=Date.parse(h.expiresAt);
  if(typeof h.expiresAt!=='string'||!Number.isFinite(end)||new Date(end).toISOString()!==h.expiresAt||
     !(end>now)||end-now>43200000)fail('expired or outside the 12-hour window');
  const ep=simulate({seat:h.seat,approach:h.approach});
  if(ep.frames.length!==h.count)fail('replay length changed');
  for(const v of h.views){
    if(!exact(v,['sha256','size','origin','pixelsPerMetre','yawRadians','leftSlot','anchors','firstPts','frames'])||
       !validHash(v.sha256)||!Number.isFinite(v.firstPts)||Math.abs(v.firstPts)>1e7||!integer(v.frames,2,900)||
       !exact(v.anchors,ep.marks.map(m=>m.label)))fail('invalid camera manifest');
    validateView(v);
    let previous=-1;
    for(const {label} of ep.marks){
      const n=v.anchors[label];
      if(!integer(n,previous+1,v.frames-1))fail('invalid binding');
      previous=n;
    }
  }
  if(h.views[1]&&(h.views[0].sha256===h.views[1].sha256||
     Math.abs(Math.sin(h.views[0].yawRadians-h.views[1].yawRadians))<.5))fail('ambiguous cameras');
  return ep;
}

export async function encodeTake(header,frames){
  checkHeader(header,Date.now());
  const json=encoder.encode(JSON.stringify(header));
  if(json.length>headerLimit||frames.length!==header.count)fail('invalid size');
  const out=new Uint8Array(8+json.length+rowBytes*frames.length+32);
  const data=new DataView(out.buffer);
  out.set(encoder.encode(codec));data.setUint32(4,json.length,true);out.set(json,8);
  for(const [tick,f] of frames.entries()){
    const offset=8+json.length+rowBytes*tick;
    if(!f)continue;
    for(const [i,clock] of [f,f.second].entries()){
      if(!clock)continue;
      if(!integer(clock.source,0,899)||!Number.isFinite(clock.pts))fail('invalid source timestamp');
      data.setUint16(offset+10*i,clock.source+1,true);
      data.setFloat64(offset+10*i+2,clock.pts,true);
    }
    for(const [i,body] of f.points.entries())for(const [j,name] of names.entries()){
      const p=body[name];
      if(!p)continue;
      const at=offset+20+(i*15+j)*12;
      if(!p.xyz.every(v=>Number.isFinite(v)&&Math.abs(v)<=12)||
         !p.pixel.every((v,k)=>Number.isFinite(v)&&v>=0&&v<=header.views[0].size[k])||
         !Number.isFinite(p.confidence)||p.confidence<.35||p.confidence>1)fail('invalid sample');
      p.xyz.forEach((x,k)=>data.setInt16(at+2*k,Math.round(x*2000),true));
      p.pixel.forEach((x,k)=>data.setUint16(at+6+2*k,Math.round(x*8),true));
      out[at+10]=Math.round(p.confidence*255);
      out[at+11]=(p.stereo?1:0)|(p.corrected?2:0);
    }
  }
  out.set(await digest(out.subarray(0,-32)),out.length-32);
  return out;
}

export async function decodeTake(bytes,{source,now=Date.now()}={}){
  if(!(bytes instanceof Uint8Array)||bytes.length<40||bytes.length>maximumTakeBytes)fail('invalid binary size');
  // Pin one local copy before crossing any asynchronous integrity boundary.
  const data=Uint8Array.from(bytes),view=new DataView(data.buffer);
  const size=view.getUint32(4,true);
  if(decoder.decode(data.subarray(0,4))!==codec||size>headerLimit||
     hex(await digest(data.subarray(0,-32)))!==hex(data.subarray(-32)))fail('bad version or checksum');
  const h=JSON.parse(decoder.decode(data.subarray(8,8+size)));
  const ep=checkHeader(h,now);
  if(data.length!==8+size+rowBytes*h.count+32||source!==undefined&&source!==h.views[0].sha256)
    fail('wrong source or frame count');
  const previous=[null,null],run=[{},{}],frames=[];
  let observed=0,confidence=0,stereo=0,manual=0,paired=0;
  for(const [tick,row] of ep.frames.entries()){
    const at=8+size+tick*rowBytes;
    const clocks=[0,1].map(i=>{
      const n=view.getUint16(at+10*i,true)-1,pts=view.getFloat64(at+10*i+2,true);
      const v=h.views[i],prev=previous[i];
      if(n===-1){if(pts!==0)fail('invalid blank clock');return null;}
      if(!v||n>=v.frames||!Number.isFinite(pts)||pts<v.firstPts||pts-v.firstPts>15||
        prev&&(n<prev.source||(n===prev.source?pts!==prev.pts:pts<=prev.pts)))fail('inconsistent clock');
      return previous[i]={source:n,pts};
    });
    const mark=ep.marks.find(m=>m.tick===tick);
    if(mark&&h.views.some((v,i)=>v.anchors[mark.label]!==clocks[i]?.source))fail('missing phase');
    const points=[{},{}];
    for(let i=0;i<2;i++)for(const [j,name] of names.entries()){
      const n=at+20+(i*15+j)*12,c=data[n+10],flags=data[n+11];
      if(!c){
        if(data.subarray(n,n+12).some(Boolean))fail('hidden joint data');
        continue;
      }
      const xyz=[0,2,4].map(k=>view.getInt16(n+k,true)/2000);
      const pixel=[6,8].map(k=>view.getUint16(n+k,true)/8);
      if(!clocks[0]||flags>3||c<89||flags&1&&!clocks[1]||flags&2&&!h.corrections||
         pixel.some((x,k)=>x>h.views[0].size[k])||xyz.some(x=>Math.abs(x)>12))fail('invalid joint');
      if(!frames.at(-1)?.points[i][name])run[i][name]=tick;
      const basis=flags&2?'manual-correction':h.source==='engine-simulation'?'calibration-pixel':
        flags&1?'inferred-stereo':'inferred-game-depth';
      points[i][name]={xyz,pixel,basis,run:run[i][name],confidence:c/255,stereo:!!(flags&1)};
      observed++;confidence+=c/255;stereo+=flags&1;manual+=(flags>>1);
    }
    if(clocks[0]&&(tick<ep.marks[0].tick||tick>ep.both))fail('sample outside the reviewed window');
    if(!clocks[0]){
      if(clocks[1])fail('missing primary observation');
      frames.push(null);continue;
    }
    if(points.some(body=>Object.keys(body).length<4))fail('insufficient pair support');
    paired++;
    frames.push({index:tick,phase:row.phase,...clocks[0],second:clocks[1],
      time:clocks[0].pts-h.views[0].firstPts,points});
  }
  // Check the observed clock at every tick, not only the anchor indices.
  for(const [i,v] of h.views.entries()){
    const clock=t=>i?frames[t]?.second:frames[t];
    for(let j=1;j<ep.marks.length;j++){
      const a=ep.marks[j-1].tick,b=ep.marks[j].tick,span=clock(b).pts-clock(a).pts;
      if(span*60/(b-a)<.4999||span*60/(b-a)>2.0001)fail('phase timing out of range');
      for(let t=a;t<=b;t++)if(clock(t)&&Math.abs(clock(t).pts-clock(a).pts-span*(t-a)/(b-a))>.040001)
        fail('clock drift');
    }
  }
  const sha256=hex(await digest(data));
  const summary={observed,manual,stereo,paired,confidence:confidence/(30*(ep.both+1))};
  const guide={kind:'compiled-video',frames,yaw:h.views[0].yawRadians,expiry:h.expiresAt,source:h.views[0].sha256};
  return {header:h,ep,sha256,summary,guide};
}

// Render the packed observations through the existing source inspector.
// This in-memory view cannot be reimported as an upstream reference job.
export function inspectionPacket(take){
  const {ep,header:h,guide,sha256}=take,v=h.views[0];
  const native={sourceKind:h.source==='engine-simulation'?'synthetic':'authorized-video',
    targets:h.ids,approach:h.approach,yawRadians:v.yawRadians,
    anchors:Object.fromEntries(ep.marks.map(m=>[m.label,m.tick]))};
  const frames=guide.frames.map(f=>f&&({...f,actors:f.points.map((body,i)=>({
    id:h.ids[i],points:names.map(name=>{
      const p=body[name];
      return p?{x:p.pixel[0],y:p.pixel[1],kind:p.basis.startsWith('manual')?'manual':'inferred',
        confidence:p.confidence}:null;
    }),
    xyz:names.map(name=>body[name]?new Vector3(...body[name].xyz).applyAxisAngle(new Vector3(0,1,0),-v.yawRadians).toArray():[0,0,0]),
    fill:names.map(name=>body[name]?.basis??'absent'),
    depth:h.views.length===1?'game depth prior':'per-joint estimate'
  }))}));
  return {native,frames,event:'slam',seat:h.seat,size:v.size,near:['left','left'],anchor:ep.beat,
    source_sha256:v.sha256,candidate_sha256:sha256,job_fingerprint:h.calibration,clip_id:'FRW1',
    expires_at:h.expiresAt,rights_ref:h.rightsRef};
}
