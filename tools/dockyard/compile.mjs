// Offline command-line front end to Motion Lab. No service credentials,
// source upload, untrusted executable paths or publication steps.
import {parseArgs} from 'node:util';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {decodeShot} from './ingest.mjs';
import {fresh,hash,json,limited,save,privateJob,checkpointKey,restoreCamera,saveCamera} from './workspace.mjs';
import {calibration} from './calibration.mjs';
import {bakeBase,finish} from './native.js';
import {fittedActor} from '../grip-continuity.mjs';
import {simulate} from './episode.js';
import {encodeTake,decodeTake,maximumTakeBytes} from './take.js';
import {evaluateTake} from './learning.mjs';
import {sealJob} from './retention.mjs';
import {validateView,reconstruct} from './reconstruct.js';

const revision=()=>execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
export function validateBinding(b,now=Date.now()){
  const end=Date.parse(b?.expiresAt);
  if(b?.schema!==1||![0,1].includes(b.seat)||typeof b.approach!=='boolean'||typeof b.rightsRef!=='string'||
     !/^[\w-]{1,64}$/.test(b.rightsRef)||!['review','review-practice','review-practice-learning'].includes(b.scope)||
     !Array.isArray(b.views)||![1,2].includes(b.views.length)||!Number.isFinite(end)||end<=now||end>now+43200000||
     new Date(end).toISOString()!==b.expiresAt)throw Error('Check rights, scope, deadline and camera count.');
  for(const view of b.views){
    validateView(view);
    if(!view.anchors||typeof view.anchors!=='object'||Array.isArray(view.anchors)||
      Object.keys(view.anchors).length>5||Object.values(view.anchors).some(n=>!Number.isSafeInteger(n)||n<0||n>=900)||
      view.crop!==undefined&&(!Array.isArray(view.crop)||view.crop.length!==4||!view.crop.every(Number.isSafeInteger)))
      throw Error('Check phase anchors and crop.');
  }
  if(b.views.length===2&&(b.views[0].sha256===b.views[1].sha256||
    Math.abs(Math.sin(b.views[0].yawRadians-b.views[1].yawRadians))<.5))
    throw Error('Use two different shots with at least 30° of parallax.');
}

const order=['pelvis','chest','head','near_shoulder','near_elbow','near_wrist','far_shoulder','far_elbow',
  'far_wrist','near_hip','near_knee','near_ankle','far_hip','far_knee','far_ankle'];
export function repair(shot,notes,parent){
  if(notes?.schema!=='frwf2.dockyard.annotations.v1'||notes.training_eligible!==false||
     notes.clip_id!=='FRW1'||notes.source_sha256!==shot.hash||notes.candidate_sha256!==parent.sha256||
     notes.job_fingerprint!==parent.header.calibration||notes.expires_at!==parent.header.expiresAt||
     notes.rights_ref!==parent.header.rightsRef||!Array.isArray(notes.points)||!notes.points.length||
     notes.points.length>1000)throw Error('Mismatched correction receipt.');
  const seen=new Set();
  for(const p of notes.points){
    const frame=shot.frames[p.source_frame],id=parent.header.ids.indexOf(p.actor),j=order.indexOf(p.joint);
    const key=[p.source_frame,id,j].join('.');
    if(seen.has(key)||!Number.isInteger(p.source_frame)||!frame||frame.reason||frame.pts!==p.pts||
       !parent.guide.frames.some(f=>f?.source===p.source_frame)||j<0||id<0||
       (p.kind==='withhold'?p.xy!==null:p.kind!=='manual_visible'||!Array.isArray(p.xy)||p.xy.length!==2||
         p.xy.some((v,k)=>!Number.isFinite(v)||v<0||v>shot.size[k])))throw Error('Unlinked or duplicate edit.');
    seen.add(key);
    frame.points[id][j]=p.xy?[...p.xy,.85,true]:null;
  }
}
export async function compile({binding,shots,source,revision:rev,notes=null,parent=null}){
  validateBinding(binding);
  const ep=simulate({seat:binding.seat,approach:binding.approach});
  const views=binding.views.map(({sha256,size,origin,pixelsPerMetre,yawRadians,leftSlot,anchors},i)=>
    ({sha256,size,origin,pixelsPerMetre,yawRadians,leftSlot,anchors,firstPts:shots[i].frames[0].pts,frames:shots[i].frames.length}));
  const calibration=hash(json(binding));
  if(notes){
    if(!parent||parent.header.calibration!==calibration||parent.header.source!==source||
       parent.header.corrections!==null||parent.header.revision!==rev)
      throw Error('Apply all notes to the matching original take.');
    repair(shots[0],notes,parent);
  }
  const actors=ep.options.ids.map(fittedActor);
  try{
    finish(bakeBase(ep,actors));
    const {frames}=reconstruct(ep,shots,views);
    return encodeTake({schema:1,compiler:'dockyard-1.0.0',revision:rev,action:'dockyard_powerslam',
      rules:39,hz:60,seat:ep.seat,approach:ep.approach,ids:ep.options.ids,count:frames.length,source,
      rightsRef:binding.rightsRef,expiresAt:binding.expiresAt,scope:binding.scope,views,calibration,
      corrections:notes?hash(json(notes)):null,review:'pending'},frames);
  }finally{for(const a of actors)a.release();}
}

async function main(){
  const opts={};
  for(const key of ['out','source','second','binding','parent','notes','verify','seat','resume'])opts[key]={type:'string'};
  for(const key of ['demo','stereo','authorized','checkpoint'])opts[key]={type:'boolean'};
  const {values:v}=parseArgs({options:opts});
  if(v.verify){
    if(Object.keys(v).length!==1)throw Error('Use --verify by itself.');
    const take=await decodeTake(await limited(v.verify,maximumTakeBytes));
    if(take.header.revision!==revision())throw Error('Verify at the matching source revision.');
    const report=evaluateTake(take);
    validateBinding(take.header);
    console.log(json(report));return;
  }
  if(!!v.notes!==!!v.parent||(v.demo?(v.source||v.second||v.binding||v.authorized||
    !['0','1'].includes(v.seat??'0')||v.notes&&!v.resume||v.resume&&(v.seat||v.stereo)):
    (!v.authorized||!v.source||!v.binding||v.stereo||v.seat)))
    throw Error('Use --demo [--stereo] [--seat 0|1] or --authorized --binding FILE --source VIDEO [--second VIDEO]. Optional --checkpoint, --resume JOB, --parent TAKE --notes JSON.');
  const rev=revision(),dir=await fresh(v.out);
  const resume=v.resume?await privateJob(v.resume):null;
  const binding=v.demo&&!resume?await calibration(dir,Number(v.seat??0),v.stereo):
    JSON.parse(await limited(v.demo?join(resume,'binding.json'):v.binding,8192,!!v.demo));
  validateBinding(binding);
  if(v.demo&&(binding.rightsRef!=='fresh-engine-calibration'||binding.scope!=='review-practice-learning'))
    throw Error('Only resume a synthetic calibration job.');
  if(v.demo&&!resume)await save(join(dir,'binding.json'),json(binding));
  const files=v.demo?binding.views.map((_,i)=>join(resume??dir,'calibration-'+i+'.mp4')):[v.source,v.second].filter(Boolean);
  if(files.length!==binding.views.length)throw Error('Supply every camera in calibration order.');
  const source=v.demo?'engine-simulation':'authorized-video';
  const parent=v.parent?await decodeTake(await limited(v.parent,maximumTakeBytes),{source:binding.views[0].sha256}):null;
  const notes=v.notes?JSON.parse(await limited(v.notes,256*1024)):null;
  const shots=[],reused=[],method=v.demo?'calibration':'vision';
  for(const [i,file] of files.entries()){
    validateBinding(binding);
    const view=binding.views[i],key=checkpointKey(view,binding,method,rev);
    const prior=resume?await restoreCamera(resume,key,file,view,method):null;
    if(prior)reused.push(i);
    const shot=prior??await decodeShot(file,view,{method,
      active:()=>Date.now()<Date.parse(binding.expiresAt),
      progress:(n,total)=>{if(n%60===0||n===total)console.error('Camera',i+1,n+'/'+total);}});
    if(v.checkpoint)await saveCamera(dir,key,shot);
    shots.push(shot);
  }
  const artifact=await compile({binding,shots,source,revision:rev,notes,parent});
  const take=await decodeTake(artifact);
  const result=evaluateTake(take);
  validateBinding(binding);
  if(revision()!==rev)throw Error('Revision changed during compilation.');
  const evidence={schema:1,compiler:take.header.compiler,revision:rev,source,
    private:true,bytes:artifact.length,detector:v.demo?'rgb markers':'Vision 2D revision 1',reused,
    cameras:shots.map(s=>({sha256:s.hash,codec:s.codec,frames:s.frames.length,pts:s.pts,
      held:s.frames.flatMap((f,i)=>f.reason?[{index:i,reason:f.reason}]:[])})),...result};
  await save(join(dir,'take.frwm'),artifact);
  await save(join(dir,'review.json'),json(evidence));
  const seal=await sealJob(dir,'camera',binding.expiresAt);
  console.log(json({revision:rev,source,bytes:artifact.length,reused,seal,...result}));
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  process.umask(0o077);
  main().catch(e=>{console.error(e.message);process.exitCode=1;});
}
