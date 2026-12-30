// Native navigation evidence for the conditional rows in routes-context.
// Keep this job detached from the arranged reference and from F receipts.
import {parseArgs,isDeepStrictEqual} from 'node:util';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {realpath} from 'node:fs/promises';
import {createMatch} from '../../src/simulation.js';
import {equipment} from '../../src/environment.js';
import {tableGap} from '../../src/table.js';
import {fresh,privateJob,limited,hash,json} from '../dockyard/workspace.mjs';
import {assertCandidate} from '../qualification-plan.mjs';
import {checkpoint,persist,recover} from './routes.mjs';
import {tickLimit} from './routes-context-drive.mjs';
import {sceneryCard,sceneryIds,fixture} from './scenery-approach.mjs';
import {measureScenery,verifyScenery} from './scenery-drive.mjs';

const digest=value=>hash(json(value));
export const schedule=sceneryIds.flatMap(id=>[0,1].map(seat=>({id,seat})));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const spot=p=>[p.x,p.z];

function navigation(card,run){
  const m=createMatch(card.opts),o=fixture(m,card.piece),{initial,path,setupEvents}=run;
  const end=path.at(-1),issues=[];
  if(!isDeepStrictEqual(m.options,run.opening)||initial.tick!==0||run.origin!==hash(JSON.stringify(m))||
    !isDeepStrictEqual(o,initial.fixture)||[initial.a,initial.b].some((f,i)=>{
      const start=m.players[i?1-card.seat:card.seat];
      return f.slot!==start.slot||distance(f,start)!==0||f.outside||f.distance!==0;
    }))issues.push('bell');
  if(end?.phase!=='settled'||!(end.tick>0&&end.tick<=run.before?.tick)||
     path.some((row,i)=>row.tick<=(i?path[i-1].tick:0)||row.fixture.broken!=null||
       row.fixture.struck!=null||row.fixture.owner!=null)||
     [end?.a,end?.b].some(p=>!p||p.mode!=='ready'||!(p.distance>0)||p.outside!==o.outside))
    issues.push('approach');
  const journey=setupEvents.filter(e=>e.t<=end?.tick);
  if(journey.some(e=>!['crossing','exit'].includes(e.type))||
     run.edges.some(e=>e.tick<=end?.tick&&e.raw.act!=='action'))issues.push('unexpected-setup');
  if(o.outside){
    for(const slot of [0,1]){
      const rows=journey.filter(e=>e.slot===slot);
      const intent=run.edges.filter(e=>e.slot===slot&&e.tick<=end?.tick);
      if(rows.length!==2||rows[0].type!=='crossing'||rows[1].type!=='exit'||rows[1].t<=rows[0].t||
         intent.length!==1||intent[0].tick!==rows[0].t||intent[0].raw.act!=='action')
        issues.push('exit-'+slot);
    }
  }else if(journey.length)issues.push('unexpected-exit');
  return issues;
}

// Read the actual solid face at the booked event. A throw's heel may be
// clear of the fixture even when the falling torso caused a valid break.
function impact(card,r){
  const events=r.events.filter(e=>e.moveId===card.id);
  if(events.length!==1)return null;
  const event=events[0],o=event.fixture,spec=equipment[card.piece];
  const gap=p=>card.piece==='table'?tableGap(o,p):
    Math.hypot(Math.max(0,Math.abs(o.x-p.x)-spec.rx),Math.max(0,Math.abs(o.z-p.z)-spec.rz));
  const receiver=event.actors[1],dx=Math.sin(receiver.angle),dz=Math.cos(receiver.angle);
  const t=Math.min(1.68,Math.max(.22,(receiver.x-o.x)*dx+(receiver.z-o.z)*dz));
  const back=event.type==='break'?{x:receiver.x-dx*t,z:receiver.z-dz*t}:null;
  return {type:event.type,serial:event.n,tick:event.t,piece:event.prop,slot:event.slot,target:event.target,
    point:spot(event),fixture:spot(o),pointGapMm:Math.round(gap(event)*1000),
    backProjection:back&&spot(back),backGapMm:back&&Math.round(gap(back)*1000),
    recordedAt:event.type==='break'?o.broken:o.struck};
}

export function sceneryRow(sample){
  const {card,analysis,clean,reply}=sample,{id,seat,piece,source,verb}=card;
  if(!isDeepStrictEqual(card,sceneryCard(id,seat)))throw Error('Expected the native scenery card.');
  const end=clean.path.at(-1),collision=impact(card,clean),issues=[...analysis.issues,...navigation(card,clean)];
  if(!reply)issues.push('missing-reply');
  else{
    issues.push(...navigation(card,reply).map(i=>'defense-'+i));
    if(!isDeepStrictEqual(clean.path,reply.path))issues.push('different-approach');
    if(reply.events.some(e=>e.moveId===id||e.prop===piece&&['break','scenery-hit'].includes(e.type))||
       reply.recovered?.fixture.broken!=null||reply.recovered?.fixture.struck!=null)issues.push('defended-surface');
  }
  if(!collision||collision.tick!==analysis.main.conditionalTick||collision.piece!==piece||
     collision.slot!==seat||collision.target!==1-seat||collision.recordedAt!==collision.tick||
     !Number.isFinite(collision.pointGapMm))issues.push('piece-transition');
  if(verb==='crash'&&(!clean.receipts.some(r=>r.slot===seat&&r.pressId===clean.pressId&&
    r.status==='queued'&&r.tick<clean.start?.tick)||!reply?.receipts.some(r=>r.slot===seat&&
    r.pressId===reply.pressId&&r.status==='canceled')))issues.push('carry-disposition');
  const branch=(audit,r)=>({press:r.before?r.before.tick+1:null,start:audit.start?.tick,move:audit.start?.action,
    contact:audit.contact?.tick,outcome:audit.contact?.outcome,loss:audit.loss,
    ready:r.recovered?.tick,next:r.next?.tick,replay:r.replay===r.authority});
  return {id,seat,piece,verb,source,venue:card.opts.venue,digest:digest(sample),
    pathTicks:end?.tick,travel:end&&[end.a.distance,end.b.distance],fixtureTravel:end&&distance(clean.initial.fixture,end.fixture),
    clean:branch(analysis.main,clean),collision,response:reply?.reply,
    defense:reply&&branch(analysis.defense,reply),issues:[...new Set(issues)]};
}

export function witnessed(row){
  const {id,seat,clean,defense,collision}=row;
  const {piece,source,verb}=sceneryCard(id,seat);
  const strike=verb==='slam'||verb==='leap';
  return row.issues.length===0&&row.source===source&&row.verb===verb&&row.piece===piece&&
    row.pathTicks>0&&row.travel?.length===2&&row.travel.every(d=>d>0)&&
    clean.move===source&&clean.press>row.pathTicks&&clean.start>=clean.press&&
    clean.outcome==='hit'&&clean.loss>0&&clean.contact>clean.start&&
    collision?.piece===piece&&collision.slot===seat&&collision.target===1-seat&&
    collision.recordedAt===collision.tick&&collision.type===(strike?'scenery-hit':'break')&&
    collision.tick>=clean.start&&collision.tick<=clean.ready&&
    defense?.outcome===(strike?'block':verb==='drop'?'reversal':'escape')&&
    (verb==='crash'?defense.start==null:clean.start===defense.start&&defense.move===source)&&
    [clean,defense].every(r=>r.replay&&r.ready>=r.contact&&r.next===r.ready+2);
}

function fitSummary(fit){
  const digestValue=digest(fit);
  if(fit.skipped)return {skipped:fit.skipped,digest:digestValue};
  const gap=t=>fit.measurements.find(r=>r.tick===t)?.skin?.gapM??null;
  return {scope:fit.scope,frames:fit.frames.length,sourceTick:fit.contact.tick,
    fixtureTick:fit.transition?.tick??null,beforeGapM:gap(fit.at-1),eventGapM:gap(fit.at),afterGapM:gap(fit.at+1),
    bootGapsM:fit.contact.boots.map(b=>b.skin?.gapM??null),
    attackMm:fit.attackMm,responseMm:fit.responseMm,supportSamples:fit.supportSamples,maxSupportMm:fit.maxSupportMm,
    issues:fit.issues,digest:digestValue};
}

export function scenerySummary(job,rows,fitted=false){
  if(rows.length!==schedule.length||schedule.some(({id,seat},i)=>rows[i]?.id!==id||rows[i].seat!==seat))
    throw Error('Finish every ordered scenery seat before summarizing.');
  if(fitted&&rows.some(row=>!row.cleanFit||row.defense&&!row.replyFit))
    throw Error('Finish every scenery fit before summarizing.');
  const resolved=[],pending=[];
  for(const [i,id] of sceneryIds.entries()){
    const pair=rows.slice(2*i,2*i+2);
    const failed=pair.filter(r=>!witnessed(r));
    if(failed.length)pending.push({id,seats:failed.map(r=>({seat:r.seat,
      issues:r.issues.length?r.issues:['incomplete-surface-witness']}))});
    else resolved.push(id);
  }
  const fits=rows.flatMap(r=>[r.cleanFit,r.replyFit]).filter(Boolean);
  return {...job,kind:'native-scenery-summary',contexts:sceneryIds.length,seatRows:rows.length,fitted,
    bothSeats:resolved.length,interruptedCarries:rows.filter(r=>r.response==='carry-escape'&&!r.issues.length).length,
    sourceHits:rows.filter(r=>r.clean.outcome==='hit').length,
    fittedBranches:fits.filter(f=>f.frames>0).length,skippedFits:fits.filter(f=>f.skipped).length,
    fitFlags:fits.filter(f=>f.issues?.length).length,
    measuredTransitions:fits.filter(f=>f.scope==='conditional'&&f.eventGapM!=null).length,
    scope:'Conditional events from two local controllers. No direct action, device, F or owner credit.',
    review:'pending',resolved,pending,rows};
}

async function main(){
  const {values:v}=parseArgs({options:{out:{type:'string'},resume:{type:'string'},pick:{type:'string'},
    summary:{type:'boolean'},verify:{type:'boolean'},shard:{type:'string'},fit:{type:'boolean'}}});
  if(!!v.out===!!v.resume||v.out&&(v.summary||v.verify)||v.pick!=null&&!sceneryIds.includes(v.pick)||
     v.summary&&(v.pick||v.shard)||v.pick&&v.shard!=null)
    throw Error('Choose --out DIR or --resume DIR and optionally --pick ID, --shard I/N or --summary. Add --fit for mesh evidence.');
  const shard=v.shard??'1/1',[index,count]=shard.split('/').map(Number);
  if(!/^[1-9]\d?\/[1-9]\d?$/.test(shard)||index>count||count>sceneryIds.length)throw Error('Invalid scenery shard.');
  if(await realpath('.')!==await realpath(fileURLToPath(new URL('../../',import.meta.url))))
    throw Error('Run from the clean candidate checkout root.');
  const git=(...args)=>execFileSync('git',['--no-optional-locks',...args],{encoding:'utf8'}).trim();
  const revision=git('rev-parse','HEAD');
  const clean=()=>assertCandidate(revision,git('rev-parse','HEAD'),git('status','--porcelain'));
  clean();
  const job={kind:'native-scenery',schema:1,revision,node:process.version,rules:39,hz:60,
    tickLimit,order:digest(schedule)};
  const dir=v.resume?await privateJob(v.resume):await fresh(v.out),header=join(dir,'job.json');
  if(v.resume){
    if(!(await limited(header,4096,true)).equals(Buffer.from(json(job))))throw Error('Changed scenery job.');
  }else await persist(header,job);
  const rows=[];
  for(const [i,{id,seat}] of schedule.entries()){
    if(v.pick&&id!==v.pick||Math.floor(i/2)%count!==index-1)continue;
    const card=sceneryCard(id,seat),key=digest([job,card]),file=join(dir,id+'-'+seat+'.json');
    let sample=await recover(file,key);
    if(!sample){
      if(v.verify||v.summary)throw Error('Missing scenery '+id+' seat '+seat);
      sample=measureScenery(card);
      verifyScenery(card,sample);
      clean();
      await checkpoint(file,key,sample);
    }else verifyScenery(card,sample,!!v.verify&&!v.fit);
    const row=sceneryRow(sample);
    if(v.fit)for(const name of ['clean','reply']){
      if(!sample[name])continue;
      const path=join(dir,id+'-'+seat+'-'+name+'-fit.json'),identity=digest([key,row.digest,name]);
      let fit=await recover(path,identity);
      if(!fit||v.verify){
        if(!fit&&(v.summary||v.verify))throw Error('Missing scenery fit '+id+' seat '+seat+' '+name);
        const {fitScenery}=await import('./scenery-fit.mjs');
        const audit=sample.analysis[name==='clean'?'main':'defense'];
        // Fitting already regenerates and replays the entire controller path.
        const measurement=JSON.parse(json(await fitScenery(card,sample[name],audit)));
        if(fit&&!isDeepStrictEqual(fit,measurement))throw Error('Different fitted scenery replay '+id+' '+name);
        if(!fit){clean();await checkpoint(path,identity,measurement);}
        fit=measurement;
      }
      if(fit.authority!==sample[name].authority)throw Error('Mismatched fitted authority.');
      row[name+'Fit']=fitSummary(fit);
    }
    rows.push(row);
    if(v.pick||row.issues.length||row.cleanFit?.issues?.length||row.replyFit?.issues?.length)
      console.log(json(row).trim());
  }
  clean();
  if(v.pick||v.shard){
    console.log(json({revision,completed:rows.length,verify:!!v.verify,fitted:!!v.fit,summary:'pending'}).trim());
    return;
  }
  const summary=scenerySummary(job,rows,!!v.fit),file=join(dir,v.fit?'summary-fit.json':'summary.json');
  try{
    if(!(await limited(file,1024*1024,true)).equals(Buffer.from(json(summary))))throw Error('Changed scenery report.');
  }catch(e){
    if(e.code!=='ENOENT'||v.verify)throw e;
    await persist(file,summary);
  }
  const {rows:_,resolved:__,...stats}=summary;
  console.log(json(stats).trim());
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
