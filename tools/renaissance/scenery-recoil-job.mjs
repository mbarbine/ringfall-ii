// Opt-in offline comparison. Never consumes a runtime recording, writes
// into another job or treats a near pose as a qualification receipt.
import {execFileSync} from 'node:child_process';
import {realpath} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {isDeepStrictEqual,parseArgs} from 'node:util';
import {fresh,privateJob,limited,hash,json} from '../dockyard/workspace.mjs';
import {assertCandidate} from '../qualification-plan.mjs';
import {checkpoint,persist,recover} from './routes.mjs';
import {sceneryCard} from './scenery-approach.mjs';
import {sceneryLines} from './scenery-lines.mjs';
import {measureScenery,verifyScenery} from './scenery-drive.mjs';
import {sceneryRow,witnessed} from './scenery.mjs';
import {recoilIds,recoilGoal,measureRecoil} from './scenery-recoil.mjs';
import {bounds,windowFor,recoilOffset} from './scenery-recoil-solve.mjs';

const digest=value=>hash(json(value));
export const recoilSchedule=recoilIds.flatMap(id=>[0,1].map(seat=>({id,seat})));
export const angleSchedule=recoilIds.flatMap(id=>sceneryLines(sceneryCard(id,0)).flatMap(
  preset=>[0,1].map(seat=>({id,seat,preset}))));

const within=(n,limit)=>Number.isFinite(n)&&n>=0&&n<=limit;
function measured(p){
  if(!p||!within(p.gapM,100)||p.worldM?.length!==2||
     !p.worldM.every(v=>v.length===3&&v.every(Number.isFinite)))return false;
  const [a,b]=p.worldM;
  return Math.abs(p.gapM-Math.hypot(...a.map((v,i)=>v-b[i])))<1e-9;
}

function contactValid(fit,serial,tick,move,outcome){
  const c=fit.contact;
  return c.serial===serial&&c.tick===tick&&c.move===move&&c.outcome===outcome&&
    c.boots.length===(move==='split_boot_kick'?2:1)&&c.boots.every(b=>measured(b.skin)&&
      within(b.skin.gapM,.1)&&within(b.jointGapM,.45)&&b.skin.from===b.from&&b.skin.to===b.to&&
      (outcome==='hit'?b.to==='chest':/Hand$/.test(b.to)));
}
function validPose(pose){
  return /^[a-f0-9]{64}$/.test(pose?.digest)&&pose.pivotM.length===3&&pose.pivotM.every(Number.isFinite)&&
    pose.legs.length===2&&pose.legs.every((leg,i)=>leg.side===(i?1:-1)&&leg.rotations.length===3&&
      leg.rotations.every(q=>q.length===4&&q.every(Number.isFinite)&&Math.abs(Math.hypot(...q)-1)<=1e-6));
}

export function recoilRow(card,sample,fit,preset){
  verifyScenery(card,sample,false,preset);
  const witness=sceneryRow(sample);
  if(!witnessed(witness)){
    if(fit!==null)throw Error('Unexpected fit on unproved scenery.');
    return {id:card.id,seat:card.seat,preset,status:'held',digest:witness.digest,
      issues:['missing-authority',...witness.issues]};
  }
  const {source,event,row,axis}=recoilGoal(sample),timing=windowFor(source,event);
  const {at,start,end,hit,lag}=timing;
  if(!fit||fit.id!==card.id||fit.seat!==card.seat||fit.sample!==row.digest||
     !isDeepStrictEqual(timing,fit.timing)||digest(fit.axis)!==digest(axis.toArray())||
     fit.base?.authority!==sample.clean.authority||fit.guard?.authority!==sample.reply.authority||
     fit.base?.transition?.tick!==at||fit.base?.transition?.serial!==event.n||
     fit.base?.contact?.tick!==hit||fit.base?.contact?.serial!==source.n||
     fit.guard?.contact?.outcome!=='block'||fit.guard?.transition||
     fit.guard?.contact?.serial!==sample.analysis.defense.contact?.n||
     fit.ready?.tick!==row.clean.ready||fit.next?.tick!==row.clean.next||
     fit.frames?.length!==lag+3||fit.frames.some((f,i)=>f.tick!==hit-1+i||!measured(f.boot)||
       f.back&&!measured(f.back)||f.tick===at&&!measured(f.closest))||
     !['candidate','existing','held'].includes(fit.status)||
     (fit.status==='held')!==(fit.issues.length>0))
    throw Error('Changed scenery recoil evidence.');
  const before=fit.frames.find(f=>f.tick===at);
  const candidate=fit.status==='candidate';
  let after;
  if(candidate){
    const {deltaM,...window}=fit.plan;
    if(!isDeepStrictEqual(window,timing)||!deltaM.every(Number.isFinite)||deltaM.length!==3||
      !within(Math.hypot(...deltaM),timing.limit+1e-10)||!within(-deltaM[1],bounds.descentM)||
      Math.abs(axis.x*deltaM[2]-axis.z*deltaM[0])>1e-10||axis.x*deltaM[0]+axis.z*deltaM[2]<=0||
      !within(fit.peakM,bounds.stepM+1e-10)||!within(fit.peakKneeM,bounds.kneeStepM)||
      fit.changes.length!==end-start-1||
      fit.changes.some((f,i)=>f.tick!==start+1+i||
        digest(f.offsetM)!==digest(recoilOffset(fit.plan,f.tick).toArray())||
        !validPose(f.pose)||!measured(f.back)||!measured(f.boot)||f.boot.gapM<=bounds.patchM||
        (f.tick===at)!==(f.back.gapM<=bounds.patchM)||
        f.issues.length||f.pair.added!==0||f.fixture.added!==0||f.fixture.after!==0||f.self.added!==0||
        f.otherFixture?.gapM<=0||
        f.soles.length!==2||f.soles.some(s=>!within(s.movedM,bounds.soleM))||
        f.legs.length!==2||f.legs.some(s=>!within(s.ankleM,bounds.ankleM)||!within(s.twistRad,bounds.twistRad)||
          !within(s.segmentM,bounds.segmentM)||!within(s.kneeShiftM,bounds.kneeM))))
      throw Error('Changed recoil motion.');
    after=fit.changes.find(f=>f.tick===at);
  }else if(fit.changes||fit.plan)throw Error('Unexpected recoil override.');
  const checked=candidate?after:before;
  if(fit.status!=='held'&&(!contactValid(fit.base,source.n,hit,source.move,'hit')||
     !contactValid(fit.guard,sample.analysis.defense.contact.n,row.defense.contact,source.move,'block')||
     fit.frames.some(f=>f.bootCrossings||f.boot.gapM<=bounds.patchM)||
     !measured(checked?.back)||!measured(checked?.closest)||!(checked.back.gapM<=bounds.patchM)||
     !(checked.back.coreWeight>.5)||
     !(checked?.closest?.gapM<=bounds.patchM)||
     !(checked?.boot?.gapM>bounds.patchM)||checked?.crossings||
     !['pelvis','abdomen','chest'].includes(checked.back.joint)))
    throw Error('Missing posterior fixture witness.');
  return {id:card.id,seat:card.seat,preset,status:fit.status,digest:digest(fit),hit,at,lag,
    source:source.move,zone:event.zone,beforeM:before.back?.gapM??null,bootM:before.boot.gapM,
    bootCatches:fit.frames.filter(f=>f.bootCrossings||f.boot.gapM<=bounds.patchM).map(f=>f.tick),
    nearestM:before.closest.gapM,nearestJoint:before.closest.dominantJoint,
    afterM:after?.back?.gapM??null,joint:checked.back?.joint??null,
    gapRateMps:fit.gapRateMps,peakAdditionalMps:candidate?fit.peakM*60:null,
    issues:fit.issues};
}

export function recoilSummary(job,rows){
  const schedule=job.angles?angleSchedule:recoilSchedule;
  if(rows.length!==schedule.length||schedule.some(({id,seat,preset},i)=>
    rows[i]?.id!==id||rows[i]?.seat!==seat||rows[i]?.preset!==preset||
    !['candidate','existing','held'].includes(rows[i]?.status)))
    throw Error('Every driven strike and seat is required.');
  const count=status=>rows.filter(r=>r.status===status).length;
  const bothSeats=[],best=new Map();
  for(let i=0;i<rows.length;i+=2){
    const {id,preset}=rows[i],pair=rows.slice(i,i+2);
    if(pair.every(r=>r.status!=='held'))bothSeats.push(preset??id);
    if(pair.some(r=>!Number.isFinite(r.beforeM)))continue;
    const beforeM=pair.map(r=>r.beforeM),worstM=Math.max(...beforeM);
    if(!best.has(id)||worstM<best.get(id).worstM)best.set(id,{id,preset,beforeM,worstM});
  }
  return {...job,kind:'scenery-recoil-summary',rows,candidate:count('candidate'),
    existing:count('existing'),held:count('held'),bothSeats,bestObserved:[...best.values()],
    scope:'Offline posterior skin only. No runtime, F, owner or release credit.'};
}

async function immutable(file,value,required=false){
  try{
    if(!(await limited(file,1024*1024,true)).equals(Buffer.from(json(value))))throw Error('Recoil job mismatch.');
  }catch(e){
    if(e.code!=='ENOENT'||required)throw e;
    await persist(file,value);
  }
}

async function main(){
  const {values:v}=parseArgs({options:{out:{type:'string'},resume:{type:'string'},pick:{type:'string'},
    angles:{type:'boolean'},line:{type:'string'},shard:{type:'string'},
    verify:{type:'boolean'},summary:{type:'boolean'}}});
  const angles=!!v.angles,schedule=angles?angleSchedule:recoilSchedule;
  if(!!v.out===!!v.resume||v.out&&(v.summary||v.verify)||
     v.pick!=null&&!schedule.some(row=>row.id===v.pick)||
     v.line!=null&&(!angles||!schedule.some(row=>row.preset===v.line))||
     v.summary&&(v.pick||v.line||v.shard||v.verify)||
     [v.pick,v.line,v.shard].filter(value=>value!=null).length>1)
    throw Error('Choose --out DIR or --resume DIR. Select --pick ID, --angles --line NAME or --shard I/N.');
  const shard=v.shard??'1/1',[index,count]=shard.split('/').map(Number);
  if(!/^[1-9]\d?\/[1-9]\d?$/.test(shard)||index>count||count>schedule.length/2)
    throw Error('Invalid recoil shard.');
  if(await realpath('.')!==await realpath(fileURLToPath(new URL('../../',import.meta.url))))
    throw Error('Run from the clean candidate checkout root.');
  const git=(...args)=>execFileSync('git',['--no-optional-locks',...args],{encoding:'utf8'}).trim();
  const revision=git('rev-parse','HEAD');
  const clean=()=>assertCandidate(revision,git('rev-parse','HEAD'),git('status','--porcelain'));
  clean();
  const job={kind:'scenery-recoil',schema:1,revision,node:process.version,hz:60,rules:39,
    angles,order:digest(schedule),bounds};
  const dir=v.resume?await privateJob(v.resume):await fresh(v.out);
  await immutable(join(dir,'job.json'),job,!!v.resume);
  const rows=[];
  for(const [i,{id,seat,preset}] of schedule.entries()){
    if(v.pick&&id!==v.pick||v.line&&preset!==v.line||Math.floor(i/2)%count!==index-1)continue;
    const card=sceneryCard(id,seat),name=preset??id,file=join(dir,name+'-'+seat+'.json');
    const key=digest([job,card,name]);
    let data=await recover(file,key);
    if(!data||v.verify){
      if(!data&&(v.summary||v.verify))throw Error('Missing recoil row '+name+' '+seat);
      const sample=measureScenery(card,preset);
      const fit=witnessed(sceneryRow(sample))?await measureRecoil(sample):null;
      const result=JSON.parse(json({sample,fit}));
      if(data&&!isDeepStrictEqual(data,result))throw Error('Different recoil replay '+name+' '+seat);
      if(!data){
        recoilRow(card,result.sample,result.fit,preset);
        clean();
        await checkpoint(file,key,result);
      }
      data=result;
    }
    const row=recoilRow(card,data.sample,data.fit,preset);
    rows.push(row);
    console.log(json(row).trim());
  }
  clean();
  if(v.pick||v.shard||v.line)return;
  const report=recoilSummary(job,rows);
  await immutable(join(dir,'summary.json'),report,!!v.verify);
  const {rows:_,...stats}=report;
  console.log(json(stats).trim());
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
