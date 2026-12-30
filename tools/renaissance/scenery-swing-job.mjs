// Independent component checks. Retain every inherited body-contact hold.
import {execFileSync} from 'node:child_process';
import {realpath} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {isDeepStrictEqual,parseArgs} from 'node:util';
import {fresh,privateJob,hash,json,limited} from '../dockyard/workspace.mjs';
import {assertCandidate} from '../qualification-plan.mjs';
import {checkpoint,persist,recover} from './routes.mjs';
import {sceneryCard} from './scenery-approach.mjs';
import {measureScenery,verifyScenery} from './scenery-drive.mjs';
import {recoilGoal} from './scenery-recoil.mjs';
import {bounds} from './scenery-recoil-solve.mjs';
import {limits} from './scenery-swing-rig.mjs';
import {completeRig} from './scenery-swing-mesh.mjs';
import {measureSwing,swingSchedule} from './scenery-swing.mjs';

const digest=value=>hash(json(value));
const valid=(x,max)=>Number.isFinite(x)&&x>=0&&x<=max+1e-9;
const distance=(a,b)=>Math.hypot(...a.map((n,i)=>n-b[i]));
const matches=(a,b)=>isDeepStrictEqual(a,b);
const fingerprint=x=>/^[a-f0-9]{64}$/.test(x);
const point=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
function measured(p){
  return valid(p?.gapM,100)&&p.worldM?.length===2&&p.worldM.every(point)&&
    Math.abs(distance(...p.worldM)-p.gapM)<1e-9;
}

function completeFrame(f,meshes){
  const visible=meshes[f.visible];
  return !!visible&&digest(visible)===f.visible&&visible.article?.length>0&&
    completeRig(visible.owner)&&completeRig(visible.receiver)&&
    [f.pose,f.reference,f.protected,f.owner,f.article].every(fingerprint)&&
    point(f.phase.ankleM)&&point(f.legs.ankleM)&&point(f.legs.goalM)&&point(f.legs.kneeDeltaM)&&
    measured(f.body.boot)&&/Foot$|Toe/.test(f.body.boot.joint)&&
    (f.body.back===null||measured(f.body.back)&&f.body.back.coreWeight>.5&&
      ['pelvis','abdomen','chest'].includes(f.body.back.joint))&&
    Number.isFinite(f.after.planeM)&&Number.isFinite(f.before.planeM)&&
    Number.isFinite(f.after.floorM)&&Number.isFinite(f.before.floorM)&&
    f.after.bootVertices===f.before.bootVertices&&f.after.supportVertices===f.before.supportVertices&&
    f.after.bootVertices>0&&f.after.supportVertices>0;
}

function baselineMatches(fit,frames){
  const {baseline,inherited:r}=fit;
  if(baseline.length!==frames.length-1||baseline.some((f,i)=>
    f.tick!==frames[i].tick||!measured(f.boot)||f.back!==null&&!measured(f.back)||
    !Number.isSafeInteger(f.bootCrossings)||f.bootCrossings<0||
    f.bootCrossings>frames[i].check.fixture.before||
    frames[i].deltaM===0&&(!matches(f.boot,frames[i].body.boot)||!matches(f.back,frames[i].body.back))))
    return false;
  const catches=baseline.filter(f=>f.bootCrossings||f.boot.gapM<=bounds.patchM).map(f=>f.tick);
  const impact=baseline.find(f=>f.tick===r.at);
  return matches(catches,r.bootCatches)&&impact?.boot.gapM===r.bootM&&
    (impact.back?.gapM??null)===r.beforeM&&(impact.back?.joint??null)===r.joint;
}

function validateMotion(fit,frames,hit,at){
  const peak=key=>Math.max(...frames.slice(1).map(f=>f.sweep[key]));
  if(!frames.some(f=>f.deltaM>0)||!frames.some(f=>f.check.fixture.before>0)||
    peak('peakVertexMps')>peak('referenceVertexMps')+1e-8||peak('ankleMps')>peak('referenceAnkleMps')+1e-8)
    throw Error('Unproved swing or faster boot.');
  for(const [i,f] of frames.entries()){
    const {phase,legs,after,before,check,deltaM:d}=f,prior=frames[i-1];
    const withdrawal=fit.inherited.source==='split_boot_kick'?1:0;
    const movable=f.tick>hit+withdrawal&&f.tick<at&&phase.liftM>=limits.liftM;
    if(phase.tick!==f.tick||phase.movable!==movable||!valid(d,limits.displacementM)||
       (!d&&f.pose!==f.reference)||(d&&(!movable||f.pose===f.reference||!(check.affectedTriangles>0)))||
       !(after.planeM>=limits.clearanceM)||!(f.body.boot.gapM>=limits.clearanceM)||
       d&&(!Number.isSafeInteger(check.nearby?.count)||check.nearby.count<0||
         (check.nearby.count?!(check.nearby.nearest?.gapM>0):check.nearby.nearest!==null))||
       !valid(check.floorLossM,bounds.soleM)||
       !valid(Math.abs(after.floorM-before.floorM),limits.floorDriftM)||
       !valid(check.supportM,bounds.soleM)||!valid(legs.errorM,limits.ankleErrorM)||
       !valid(legs.turnRad,limits.turnErrorRad)||!valid(legs.segmentM,limits.segmentErrorM)||
       !valid(Math.hypot(...legs.kneeDeltaM),limits.kneeM)||
       !valid(distance(legs.ankleM,legs.goalM),limits.ankleErrorM)||
       !valid(distance(legs.goalM,phase.ankleM.map((n,k)=>n-(k===0?d:0))),1e-8)||
       check.fixture.after!==0||check.fixture.added!==0||check.pair.added!==0||check.limb.added!==0)
      throw Error('Unverified swing contact or support.');
    if(!prior)continue;
    const {sweep}=f;
    if(![sweep.referenceVertexMps,sweep.referenceAnkleMps,sweep.peakVertexMps,sweep.ankleMps]
         .every(n=>Number.isFinite(n)&&n>=0)||
       Math.abs(sweep.ankleMps-60*distance(legs.ankleM,prior.legs.ankleM))>1e-8||
       Math.abs(sweep.referenceAnkleMps-60*distance(phase.ankleM,prior.phase.ankleM))>1e-8||
       sweep.stepM!==Math.abs(d-prior.deltaM)||
       sweep.clearanceM!==Math.min(after.planeM,prior.after.planeM)||
       !(sweep.clearanceM>=limits.clearanceM)||!valid(sweep.stepM,limits.stepM)||
       !valid(Math.abs(d-prior.deltaM),limits.stepM)||
       !valid(Math.abs(d-2*prior.deltaM+(frames[i-2]?.deltaM??0)),limits.accelerationM)||
       !valid(sweep.kneeStepM,limits.kneeStepM)||
       !valid(distance(prior.legs.kneeDeltaM,legs.kneeDeltaM),limits.kneeStepM)||
       (d||prior.deltaM)&&(!valid(sweep.ankleMps,limits.ankleSpeedMps)||
       !valid(60*distance(legs.ankleM,prior.legs.ankleM),limits.ankleSpeedMps)||
       !valid(sweep.peakVertexMps,limits.vertexSpeedMps)))
      throw Error('Unverified swing interval.');
  }
  const impact=frames.find(f=>f.tick===at);
  if(impact.body.back?.gapM!==fit.inherited.beforeM||impact.body.back?.joint!==fit.inherited.joint||
     impact.body.boot?.gapM!==fit.inherited.bootM)throw Error('Contact pose changed.');
}

export function swingRow(item,sample,fit){
  const {id,seat,preset}=item,card=sceneryCard(id,seat);
  verifyScenery(card,sample,false,preset);
  const {source,event}=recoilGoal(sample),hit=source.t,at=event.t;
  const {inherited:r,swing}=fit,cleared=swing==='cleared';
  const frames=cleared?fit.frames:fit.reference;
  const remaining=new Set(r.issues);
  if(!valid(r.beforeM,bounds.patchM))remaining.add('posterior-gap');
  if(cleared)remaining.delete('boot-catch');
  if(!swingSchedule.some(row=>matches(row,item))||fit.origin!==digest(sample)||
     [r,fit].some(row=>row.id!==id||row.seat!==seat||row.preset!==preset||row.status!=='held')||
     !matches([...remaining],fit.remaining)||fit.remaining.length===0||
     !['cleared','held','control'].includes(swing)||cleared&&fit.issues.length||
     !cleared&&fit.frames||swing==='held'&&!fit.issues.length||
     (swing==='control')!==(r.bootCatches.length===0)||
     (r.bootCatches.length>0)!==r.issues.includes('boot-catch')||
     !fingerprint(r.digest)||r.source!==source.move||r.zone!=='body'||
     fit.source.authority!==sample.clean.authority||fit.guard.authority!==sample.reply.authority||
     fit.source.last!==sample.clean.next.tick||fit.guard.last!==sample.reply.next.tick||
     fit.guard.contact.serial!==sample.analysis.defense.contact.n||fit.guard.transition||
     fit.guard.contact.tick!==sample.analysis.defense.contact.tick||
     fit.source.contact.outcome!=='hit'||fit.source.contact.tick!==hit||
     fit.source.transition.tick!==at||fit.source.transition.moveId!==id||
     fit.source.transition.piece!==card.piece||
     fit.guard.contact.outcome!=='block'||fit.source.contact.serial!==source.n||
     fit.source.transition.serial!==event.n||r.hit!==hit||r.at!==at||
     frames?.length!==at-hit+4||frames.some((f,i)=>f.tick!==hit-1+i||
       !cleared&&(f.deltaM!==0||f.pose!==f.reference)||!completeFrame(f,fit.meshes))||
     !baselineMatches(fit,frames))
    throw Error('Stale swing evidence or lost hold.');
  if(cleared)validateMotion(fit,frames,hit,at);
  return {id,seat,preset,swing,status:fit.status,digest:digest(fit),origin:fit.origin,
    inherited:r.digest,hit,at,beforeM:r.beforeM,bootCatches:r.bootCatches,remaining:fit.remaining,issues:fit.issues,
    beforeCuts:frames.reduce((count,f)=>count+f.check.fixture.before,0),
    afterCuts:cleared?frames.reduce((count,f)=>count+f.check.fixture.after,0):null,
    marginM:cleared?Math.min(...frames.slice(1).map(f=>f.sweep.clearanceM)):null,
    offsetM:cleared?Math.max(...frames.map(f=>f.deltaM)):null,
    peakMps:cleared?Math.max(...frames.slice(1).map(f=>f.sweep.peakVertexMps)):null};
}

export function swingSummary(job,rows){
  if(rows.length!==swingSchedule.length||swingSchedule.some(({id,seat,preset},i)=>
    rows[i]?.id!==id||rows[i]?.seat!==seat||rows[i]?.preset!==preset||rows[i]?.status!=='held'))
    throw Error('Incomplete swing schedule.');
  const bothSeats=[];
  for(let i=0;i<rows.length;i+=2)
    if(rows[i].swing==='cleared'&&rows[i+1].swing==='cleared')bothSeats.push(rows[i].preset);
  return {...job,kind:'scenery-swing-summary',cleared:rows.filter(r=>r.swing==='cleared').length,
    controls:rows.filter(r=>r.swing==='control').length,bothSeats,bodyHolds:rows.length,rows,
    scope:'Independent boot-clearance study only. Every scenery outcome remains on hold.'};
}

async function immutable(file,value,required){
  try{
    if(!(await limited(file,1024*1024,true)).equals(Buffer.from(json(value))))throw Error('Changed swing job.');
  }catch(e){
    if(required||e.code!=='ENOENT')throw e;
    await persist(file,value);
  }
}

async function main(){
  const {values:v}=parseArgs({options:{out:{type:'string'},resume:{type:'string'},line:{type:'string'},
    verify:{type:'boolean'},summary:{type:'boolean'}}});
  if(!!v.out===!!v.resume||v.out&&(v.verify||v.summary)||v.summary&&(v.line||v.verify)||
     v.line!=null&&!swingSchedule.some(r=>r.preset===v.line))
    throw Error('Choose --out DIR or --resume DIR, optionally --line NAME.');
  if(await realpath('.')!==await realpath(fileURLToPath(new URL('../../',import.meta.url))))
    throw Error('Run in the clean candidate checkout.');
  const git=(...args)=>execFileSync('git',['--no-optional-locks',...args],{encoding:'utf8'}).trim();
  const revision=git('rev-parse','HEAD');
  const clean=()=>assertCandidate(revision,git('rev-parse','HEAD'),git('status','--porcelain'));
  clean();
  const job={kind:'scenery-swing',schema:1,revision,node:process.version,rules:39,hz:60,
    order:digest(swingSchedule),limits,bounds};
  const dir=v.resume?await privateJob(v.resume):await fresh(v.out);
  await immutable(join(dir,'job.json'),job,!!v.resume);
  const rows=[];
  for(const item of swingSchedule){
    const {id,seat,preset}=item;
    if(v.line&&preset!==v.line)continue;
    const key=digest([job,item]),file=join(dir,preset+'-'+seat+'.json');
    let data=await recover(file,key);
    if(!data||v.verify){
      if(!data&&(v.verify||v.summary))throw Error('Missing swing '+preset+' '+seat);
      const sample=measureScenery(sceneryCard(id,seat),preset);
      const result=JSON.parse(json({sample,fit:await measureSwing(sample)}));
      if(data&&!matches(data,result))throw Error('Different swing replay '+preset+' '+seat);
      if(!data){
        swingRow(item,sample,result.fit);
        clean();
        await checkpoint(file,key,result);
      }
      data=result;
    }
    const row=swingRow(item,data.sample,data.fit);
    rows.push(row);
    console.log(json(row).trim());
  }
  clean();
  if(v.line)return;
  const summary=swingSummary(job,rows);
  await immutable(join(dir,'summary.json'),summary,!!(v.verify||v.summary));
  const {rows:_,...stats}=summary;
  console.log(json(stats).trim());
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
