// Numerical companion to FRW1. For local inspection and evaluation ONLY.
// Recompute and compare to a fresh fit before returning any decoded samples.
// No user-provided transforms or model parameters reach poseCard.
import {Quaternion,Vector3} from 'three';
import {joints,links} from './fit.js';
import {features} from './dataset.mjs';
import {hash,json} from './workspace.mjs';

const channels=['world-x','world-y','world-z','qx','qy','qz','qw',
  'vx','vy','vz','wx','wy','wz','local-x','local-y','local-z'];
const stride=3+4+3+2+joints.length*channels.length;
const rowBytes=stride*4*2;
const manifestLimit=32768;
export const maxAnalysisBytes=8+manifestLimit+421*rowBytes+32;

export function contactWindows(track,guide){
  const windows=[],last=new Map();
  for(const [t,hands] of track.surfaces.frames.entries())for(const {slot,name,side,hit} of hands){
    const id=[slot,name,side].join('.'),prev=last.get(id);
    const support=guide.frames[t]?.points[slot][side===-1?'leftHand':'rightHand']?.confidence;
    const window=prev&&prev.end===t-1?prev:{slot,name,side,start:t,end:t,peakGapM:0,
      crossings:0,observedWristTicks:0,minWristConfidence:null};
    if(window!==prev){last.set(id,window);windows.push(window);}
    window.end=t;
    if(!Number.isFinite(hit.gap)||hit.gap<0)throw Error('Invalid surface observation.');
    window.peakGapM=Math.max(window.peakGapM,hit.gap);
    if(hit.intersection)window.crossings++;
    if(support!==undefined){
      window.observedWristTicks++;
      window.minWristConfidence=Math.min(window.minWristConfidence??1,support);
    }
  }
  return windows;
}
export function kinematicRows(frames){
  const values=new Float32Array(frames.length*stride*2);
  let cursor=0;
  const previous=[null,null];
  for(const [tick,frame] of frames.entries())for(const [slot,p] of frame.players.entries()){
    const k=features(p,previous[slot]);
    const root=frame.local[slot].root,origin=new Vector3(...root.p),q=new Quaternion(...root.q).invert();
    const relative=x=>new Vector3(...x).sub(origin).applyQuaternion(q).toArray();
    const data=[...root.p,...root.q,...relative(frame.players[1-slot].bones.pelvis),
      k.support===0?1:0,k.support===1?1:0];
    for(const name of joints){
      data.push(...k.bones[name],...k.orientations[name],...k.velocities[name]??[0,0,0],
        ...k.angular[name]??[0,0,0],...relative(k.bones[name]));
    }
    if(tick!==frame.tick||slot>1||data.length!==stride||data.some(n=>!Number.isFinite(n)||Math.abs(n)>10000))
      throw Error('Invalid kinematic sample.');
    values.set(data,cursor);cursor+=stride;
    previous[slot]=k;
  }
  if(cursor!==values.length)throw Error('Incomplete pair.');
  return values;
}
export function analysis(take,ep,track,guide,authoritySha256){
  if(!(Date.now()<Date.parse(take.header.expiresAt))||track.frames.length!==ep.frames.length||
    ep.frames.length>421||ep.reversal||track.variant!=='transfer')throw Error('Not a live paired study.');
  const manifest={schema:'frwf2.fitted-analysis.v1',source:take.sha256,revision:take.header.revision,
    compiler:take.header.compiler,action:take.header.action,rules:39,rightsRef:take.header.rightsRef,
    expiresAt:take.header.expiresAt,authoritySha256,ids:ep.options.ids,seat:ep.seat,
    review:'pending',trainingEligible:false,canPublish:false,realWorldMeasurement:false,
    units:'right-handed metres, +Y up, +Z forward, xyzw, m/s, rad/s. Differences at tick 0 are unknown and encoded as zero.',
    hz:60,ticks:track.frames.length,phases:ep.marks,sourceTick:guide.frames.map(f=>f?.index??null),
    layout:'LE float32, tick then slot. Root world xyz xyzw, opponent pelvis in root space, assumed left/right support, then joints.',
    stride,joints,links,channels,rigs:track.rigs.map(r=>({id:r.id,sha256:hash(json(r)),lengths:r.lengths})),
    contactBasis:'Dominant skin triangle separation. Wrist confidence refers to detection, never force or proof of contact.',
    contacts:contactWindows(track,guide),holds:track.comparison.holds,
    support:{penetrationM:track.metrics.support.penetrationM,marginM:track.metrics.transfer.marginM?.min??null}};
  const meta=Buffer.from(json(manifest));
  if(meta.length>manifestLimit)throw Error('Analysis header exceeds quota.');
  const buf=Buffer.alloc(8+meta.length+track.frames.length*rowBytes+32);
  buf.write('FRK1');buf.writeUInt32LE(meta.length,4);meta.copy(buf,8);
  const values=kinematicRows(track.frames);
  for(let i=0;i<values.length;i++)buf.writeFloatLE(values[i],8+meta.length+i*4);
  Buffer.from(hash(buf.subarray(0,-32)),'hex').copy(buf,buf.length-32);
  return {manifest,buf};
}
export function readAnalysis(bytes,expected){
  if(!Buffer.isBuffer(bytes)||bytes.length>maxAnalysisBytes||bytes.length<40||
    bytes.toString('ascii',0,4)!=='FRK1'||bytes.readUInt32LE(4)>manifestLimit||
    hash(bytes.subarray(0,-32))!==bytes.subarray(-32).toString('hex')||!bytes.equals(expected.buf))
    throw Error('Analysis failed integrity or reference fit check.');
  const offset=8+bytes.readUInt32LE(4);
  const manifest=JSON.parse(bytes.toString('utf8',8,offset));
  if(manifest.schema!=='frwf2.fitted-analysis.v1'||manifest.trainingEligible!==false||
     manifest.canPublish!==false||!(Date.now()<Date.parse(manifest.expiresAt))||
     bytes.length!==offset+manifest.ticks*rowBytes+32)throw Error('Expired or incomplete analysis.');
  return {manifest,actor(tick,slot){
    if(!Number.isSafeInteger(tick)||tick<0||tick>=manifest.ticks||![0,1].includes(slot))
      throw Error('Invalid tick or seat.');
    const start=offset+(tick*2+slot)*stride*4;
    return Float32Array.from({length:stride},(_,i)=>bytes.readFloatLE(start+4*i));
  }};
}
