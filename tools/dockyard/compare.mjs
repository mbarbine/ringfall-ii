// Retarget one synthetic shot across different original fitted bodies.
// This is a detached audit. It does not widen a practice or training grant.
import {parseArgs} from 'node:util';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {fittedActor,preload} from '../grip-continuity.mjs';
import {simulate} from './episode.js';
import {defenseSweep} from './decision.js';
import {bakeBase,fitTrack,finish} from './native.js';
import {decodeTake,maximumTakeBytes} from './take.js';
import {verifyPlayback} from './review.mjs';
import {landingStudy} from './landing-study.js';
import {hash,json,fresh,limited,save} from './workspace.mjs';
import {analysis,maxAnalysisBytes,readAnalysis} from './kinematics.mjs';
import {sealJob} from './retention.mjs';
import {studySupport} from './support.mjs';
import {studyTie} from './tie-study.mjs';

const pairs=[['chad','dale'],['chelsea','wrecking_ball'],['wrecking_ball','chad'],['dale','chelsea']];
const identity=ep=>hash(JSON.stringify(ep.frames.map(f=>[f.commands,f.events,f.match])));
const revision=()=>execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();

// Change only the source lookup. Preserve missing observations, sample
// runs and shared left/right anchors even for a different duration.
export function bindTake(take,ep){
  const marks=ep.marks,src=take.ep.marks;
  if(ep.seat!==take.header.seat||ep.approach!==take.header.approach||ep.reversal||
     marks.length!==src.length||marks.some((m,i)=>m.label!==src[i].label))
    throw Error('Different action, opening, role or outcome.');
  const frames=ep.frames.map((row,t)=>{
    if(t<marks[0].tick||t>ep.both)return null;
    const j=Math.max(1,marks.findIndex(m=>m.tick>=t));
    const progress=(t-marks[j-1].tick)/(marks[j].tick-marks[j-1].tick);
    const index=Math.round(src[j-1].tick+progress*(src[j].tick-src[j-1].tick));
    const f=take.guide.frames[index];
    return f?{...f,phase:row.phase,index}:null;
  });
  return {...take.guide,frames};
}

export async function comparePair(take,ids,dir,{supportStudy=false,earlyEntry=false,tieStudy=false,tieEntry=false}={}){
  if(earlyEntry&&!supportStudy)throw Error('Early entry requires a support study.');
  if(tieEntry&&!tieStudy)throw Error('Tie entry requires a tie study.');
  if(take.header.source!=='engine-simulation'||take.header.revision!==revision()||
     !(Date.now()<Date.parse(take.header.expiresAt)))throw Error('Use current synthetic footage only.');
  const {seat,approach}=take.header;
  const ep=simulate({ids,seat,approach}),authority=identity(ep);
  const sweep=defenseSweep(ep),guide=bindTake(take,ep);
  await preload(ids);
  const actors=ids.map(fittedActor);
  try{
    const base=finish(bakeBase(ep,actors)),track=finish(fitTrack(ep,base,guide));
    const playback=verifyPlayback(ep,track);
    const physics=[false,true].map(adaptive=>finish(landingStudy(ep,base,track,{adaptive})).totals);
    // A different support target must never enter the transfer packet.
    // Retain only a detached record of the fit and a cold, reverse seek.
    let study,tie;
    if(supportStudy){
      const {report,candidate}=studySupport(ep,base,track,guide,{earlyEntry});
      study={...report,playback:candidate?verifyPlayback(ep,candidate):null};
    }
    if(tieStudy){
      const {report,candidate}=studyTie(ep,base,track,guide,{entry:tieEntry});
      tie={...report,playback:candidate?verifyPlayback(ep,candidate):null};
    }
    if(identity(ep)!==authority||identity(simulate({ids,seat,approach}))!==authority)
      throw Error('Replay or pose drift.');
    const a=analysis(take,ep,track,guide,authority);
    const path=join(dir,ids.join('-')+'.frwk');
    await save(path,a.buf);
    const copy=readAnalysis(await limited(path,maxAnalysisBytes,true),a);
    let error=0;
    for(const f of track.frames)for(const slot of [0,1]){
      const decoded=copy.actor(f.tick,slot);
      error=Math.max(error,...f.local[slot].root.p.map((v,i)=>Math.abs(v-decoded[i])));
    }
    if(error>1e-6)throw Error('Root translation round-trip failed.');
    const {support,transfer,derivatives,recovery,guideActorTicks}=track.metrics;
    return {ids,seat,authority,sha256:hash(a.buf),bytes:a.buf.length,rootErrorM:error,playback,physics,
      marks:ep.marks,ready:ep.ready,guideActorTicks,
      profiles:track.rigs.map(({id,massKg,bodyScale})=>({id,massKg,bodyScale})),
      windows:a.manifest.contacts,contacts:track.surfaces.summary,holds:track.comparison.holds,
      handoffs:track.comparison.unresolved.handoffs,counterAges:sweep.openings,
      perActorRecovery:recovery.map(r=>({ready:r.ready,unbracedTicks:r.unbracedRiseTicks})),
      floorM:support.penetrationM,loadMarginM:transfer.marginM?.min??null,
      peakSlideM:support.gait.peakSlide,peakSpeed:derivatives.body.peakMps,
      jerkChangePct:track.comparison.jerkChangePct,...(study?{supportStudy:study}:{}),...(tie?{tieStudy:tie}:{})};
  }finally{actors.forEach(a=>a.release());}
}
async function main(){
  const {values:v}=parseArgs({options:{take:{type:'string'},out:{type:'string'},gate:{type:'boolean'},tie:{type:'boolean'},'tie-entry':{type:'boolean'},support:{type:'boolean'},'early-entry':{type:'boolean'}}});
  if(v['tie-entry']&&!v.tie)throw Error('Use --tie-entry with --tie.');
  if(v['early-entry']&&!v.support)throw Error('Use --early-entry with --support.');
  if(!v.take||!v.out)throw Error('Use --take /path/take.frwm --out NEW_DIRECTORY [--tie [--tie-entry]] [--support [--early-entry]] [--gate].');
  const take=await decodeTake(await limited(v.take,maximumTakeBytes,true));
  const dir=await fresh(v.out);
  const report={schema:1,kind:'renaissance-pairs',revision:take.header.revision,source:take.sha256,
    action:take.header.action,expiresAt:take.header.expiresAt,seat:take.header.seat,scope:'synthetic study',
    canPublish:false,trainingEligible:false,rows:[]};
  for(const ids of pairs){
    let row;
    try{row=await comparePair(take,ids,dir,{supportStudy:v.support,earlyEntry:v['early-entry'],tieStudy:v.tie,tieEntry:v['tie-entry']});}
    catch(e){row={ids,seat:take.header.seat,failed:true,reason:e.message.slice(0,180)};}
    report.rows.push(row);
    console.log(json({ids,failure:row.reason,holds:row.holds,counters:row.counterAges,
      margin:row.loadMarginM,handoffs:row.handoffs?.length,contacts:row.contacts}));
  }
  if(revision()!==report.revision||!(Date.now()<Date.parse(report.expiresAt)))
    throw Error('Source revision or deadline changed during comparison.');
  report.reviewHolds=report.rows.filter(r=>r.failed||r.supportStudy?.holds.length||r.tieStudy?.holds.length||r.holds.length||!r.counterAges.length||
    r.handoffs.length||Object.values(r.contacts).some(h=>h.afterIntersections||
      h.volume.after.buried||h.volume.after.uncertain)).map(r=>r.ids);
  await save(join(dir,'pairs.json'),json(report));
  await sealJob(dir,'analysis',take.header.expiresAt);
  if(report.rows.some(r=>r.failed)||v.gate&&report.reviewHolds.length)process.exitCode=1;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  process.umask(0o077);
  main().catch(e=>{console.error(e.message);process.exitCode=1;});
}
