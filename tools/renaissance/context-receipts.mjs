// Rebuild every plan and validate every private checkpoint in order.
// Neither an aggregate count nor an alternate calculation can earn credit.
import {realpath} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual as same} from 'node:util';
import {json,limited,privateJob} from '../dockyard/workspace.mjs';
import {readStabilizationContract} from '../check-stabilization-batches.mjs';
import {candidateSource} from './stabilization-stages.mjs';
import {checkObservation,resultFolder,write} from './move-evidence.mjs';
import {contextIds,contextCard} from './routes-context-cards.mjs';
import {contextStudy,planContextPair,refusalFor,examineContextPair,contextPlaySummary} from './context-play-job.mjs';
import {summarizePressure} from './context-pressure.mjs';

const ensure=(ok,label)=>{if(!ok)throw Error('Paired evidence: '+label);};
const base=fileURLToPath(new URL('../../',import.meta.url));
const contract=readStabilizationContract();
const valid=d=>typeof d==='string'&&/^[a-f0-9]{64}$/.test(d);
const eligible=(r,id,seat,start)=>r?.id===id&&r.seat===seat&&r.start===start&&r.status==='observed'&&
  r.refused&&r.same&&r.settled&&r.originalInstance&&valid(r.control)&&r.control===r.observed&&
  valid(r.trialSha256)&&!r.difference&&!r.lastDifference&&!r.history?.length&&r.end?.same&&
  valid(r.end.control)&&r.end.control===r.end.observed;

export function nativeContext(job,source){
  const extended=job?.kind==='context-controls';
  ensure(same(job,contextStudy(source.revision,extended)),'ordinary job from this revision and Node required');
  return extended;
}

// Restrict the first receipt path to named native actions. Events, missed
// grabs, aliases and arranged props have different proof requirements.
export function contextIssues(id,cases){
  ensure(contextIds.includes(id)&&cases.every(({card,row})=>row.id===id&&row.seat===card.seat&&
    same(card,contextCard(id,card.seat))),'mixed move');
  const holds=new Set();
  for(const seat of [0,1]){
    const picked=cases.filter(c=>c.card.seat===seat);
    if(picked.length!==1){holds.add('missing-seat');continue;}
    const {card,row,refusal,analysis}=picked[0];
    if(card.origin!=='native'||card.role!=='action'||card.source!==id){
      holds.add('separate-route');continue;
    }
    if(!row.rows.length){holds.add('unplanned');continue;}
    if(row.role!==card.role||row.kind!==card.kind||!row.prefix||row.status!=='observed'||row.rows.length!==2)
      holds.add('browser-pair');
    const [hit,defense]=row.rows;
    if(!eligible(refusal,id,seat,hit.start))holds.add('refusal');
    if(!analysis||analysis.issues.length||!analysis.main||!analysis.defense)holds.add('authority');
    if(hit.early||hit.reply||hit.outcome!=='hit'||!(hit.loss>0)||!Number.isFinite(hit.loss)||
      !defense?.reply||!Number.isFinite(defense.loss)||defense.loss<0||defense.loss>=hit.loss)holds.add('result');
    for(const [i,b] of row.rows.entries()){
      const audit=i?analysis?.defense:analysis?.main;
      if(!b.crossEngine?.identical||b.crossEngine.firstDifference!==null||!valid(b.crossEngine.node)||
        b.crossEngine.node!==b.crossEngine.browser||b.comparison)holds.add('cross-engine');
      if(b.status!=='observed'||b.issues.length||!valid(b.sha256)||
        !(b.attackM>.001&&b.responseM>.001)||b.outside!==0)holds.add('presentation');
      if(audit?.issues?.length||!audit?.contact||audit.contact.n!==b.event||audit.contact.tick!==b.contact||
        audit.contact.outcome!==b.outcome||audit.loss!==b.loss||b.ready<=b.contact||b.next!==b.ready+2)
        holds.add('result');
      if(b.early){
        if(i!==1||!['grip-counter','carry-escape'].includes(b.reply)||b.surface?.status!=='denied'||
          b.outcome!=='reversal'||b.start!==b.contact||b.loss!==0||audit?.start)holds.add('denial');
        continue;
      }
      if(audit?.contact?.move!==id||!audit?.start?.authorized||!audit.start.selected||
        audit.start.tick!==b.start||audit.start.decision?.move!==id||
        (i&&(b.reply!=='guard'||b.outcome!=='block')))holds.add('identity');
      if(b.surface?.status!=='observed'||!['strike','lift'].includes(b.surface.kind)||
         !Number.isFinite(b.surface.peakMm)||b.surface.peakMm>100||
         b.surface.kind==='lift'&&(!(b.supportSamples>=2)||!Number.isFinite(b.peakSupportMm)||b.peakSupportMm>100))
        holds.add('surface');
    }
  }
  return [...holds];
}

const sources={
  authority:['src/simulation.js','src/command-queue.js','tools/renaissance/routes-context-drive.mjs',
    'tools/renaissance/routes-context-audit.mjs','tools/renaissance/context-pressure.mjs'],
  browser:['src/input.js','src/local-combat-context.js','tools/renaissance/context-play-plan.mjs',
    'tools/renaissance/context-play-frame.mjs','tools/renaissance/standing-play-run.mjs'],
  rendered:['tools/renaissance/standing-play-page.mjs','tools/renaissance/context-play-evidence.mjs',
    'tools/renaissance/context-surfaces.mjs','tools/renaissance/context-surface-audit.mjs','tools/renaissance/skin-patches.mjs']
};

function addMove(fragment,id,cases,artifact,now){
  const names={},criteria={};
  const last=cases.flatMap(c=>c.receipts.map(r=>r.observedAt)).sort().at(-1);
  const caseIds=cases.flatMap(({card,row})=>[id+'-'+card.seat+'-hit',id+'-'+card.seat+'-'+row.rows[1].reply]);
  const outcomes=cases.map(c=>c.row.rows[1].outcome).join(' and ');
  const summaries={
    authority:'Verified named starts in both seats, independent denial or defense, loss, recovery and queue refusal.',
    browser:'Trusted inputs shared a prefix through the defensive choice. Both engines agreed on every state and the following action.',
    rendered:'Submitted frames showed fitted contact, the receiver response, '+outcomes+' on defense and continuous recovery.'
  };
  for(const [layer,refs] of Object.entries(sources)){
    const key='context-'+id+'-'+layer;
    names[layer]=key;
    const checks=contract.moveCriteria.filter(c=>c.layers.includes(layer)).map(c=>'move.'+c.id);
    fragment.evidence.push({id:key,revision:fragment.revision,outcome:'pass',layer,...artifact,
      observedAt:layer==='authority'?now:last,summary:summaries[layer],
      sourceReferences:[...refs,'tools/renaissance/context-receipts.mjs'],
      caseIds:layer==='authority'?[...caseIds,...cases.map(c=>id+'-'+c.card.seat+'-refusal')]:caseIds,
      scope:{stages:[],batches:[],moves:[id],checks}});
  }
  for(const c of contract.moveCriteria){
    criteria[c.id]=c.layers.map(layer=>names[layer]);
    ensure(criteria[c.id].every(Boolean),'unsupported criterion');
  }
  const route=cases.map(({card,refusal,row,analysis})=>{
    const {ids,seed,venue}=card.opts;
    const cmd=analysis.main.start.raw;
    return 'Seat '+(card.seat+1)+' '+ids.join('/')+' seed '+seed+' '+venue+' '+card.kind+' '+
      JSON.stringify(cmd)+' start '+refusal.start+' against '+row.rows[1].reply+' refusal '+refusal.reason;
  }).join('. ');
  fragment.moves.push({id,kind:'action',route,criteria});
}

export async function contextReceipts(path,source){
  const cwd=await realpath(base),dir=await privateJob(path);
  const verify=()=>ensure(same(candidateSource(cwd,source.revision),source),'source changed');
  verify();
  const {revision}=source;
  const read=file=>limited(join(dir,file+'.json'),1024*1024,true);
  const match=async(file,value)=>ensure((await read(file)).equals(Buffer.from(json(value))),file+' changed');
  const extended=nativeContext(JSON.parse(await read('job')),source);
  const job=contextStudy(revision,extended);
  await match('job',job);
  // Fail immediately on a partial or mislabeled job. Recompute every
  // aggregate after reading all 572 seats, even those without a start.
  const manifest=JSON.parse(await read('summary')),pressure=JSON.parse(await read('refusals'));
  ensure(manifest.kind==='context-play-summary'&&manifest.revision===revision&&
    pressure.kind==='context-pressure'&&pressure.revision===revision&&
    [manifest,pressure].every(r=>r.rows.length===contextIds.length*2),'missing complete ordinary schedule');
  const folder=await resultFolder(cwd,'context');
  const rows=[],refusals=[],entries=[],fragment={revision,moves:[],blockers:[],evidence:[]};
  for(const id of contextIds){
    const cases=[];
    for(const seat of [0,1]){
      const card=contextCard(id,seat),planned=planContextPair(id,seat,extended);
      const {receipts,row}=await examineContextPair({dir,job,id,seat,planned});
      const refusal=refusalFor(id,seat,planned);
      const now=new Date().toISOString();
      for(const r of receipts)checkObservation(r,source,now);
      const index=rows.length;
      ensure(json(manifest.rows[index])===json(row)&&json(pressure.rows[index])===json(refusal),'changed seat '+id);
      rows.push(row);
      refusals.push(refusal);
      cases.push({card,analysis:planned.sample?.analysis,plans:planned.plans,receipts,row,refusal});
    }
    const issues=contextIssues(id,cases),observedAt=new Date().toISOString();
    const artifact=await write(cwd,join(folder,id+'.json'),{schema:1,kind:'context-branches',
      job,id,cases,issues,observedAt});
    entries.push({id,issues,...artifact});
    if(!issues.length)addMove(fragment,id,cases,artifact,observedAt);
  }
  const summary=contextPlaySummary(job,rows),refused=summarizePressure(job,refusals);
  await match('summary',summary);
  await match('refusals',refused);
  await match('job',job);
  verify();
  const {rows:_,observedBoth,...totals}=summary;
  const {rows:__,...trials}=refused;
  const index=await write(cwd,join(folder,'index.json'),{schema:1,kind:'context-checks',job,entries,totals,trials,
    complete:fragment.moves.map(m=>m.id),qualification:false,releaseAuthorized:false});
  const count=issue=>entries.filter(r=>r.issues.includes(issue)).length;
  const held=entries.length-fragment.moves.length;
  fragment.summary={...index,...totals,complete:fragment.moves.length,held,separate:count('separate-route'),
    refusalTrials:trials.attempted,refusalsHeld:trials.held,fullStateMoveHolds:count('cross-engine'),
    surfaceMoveHolds:count('surface'),presentationHolds:count('presentation')};
  const note=(id,batch,summary)=>fragment.blockers.push({id,batch,status:'open',summary});
  if(summary.fullStateHolds)note('context-engine','F04',summary.fullStateHolds+' paired branches differ across engines.');
  if(trials.held)note('context-refusal','F02',trials.held+' repeated action trials remain open.');
  if(held)note('context-inventory','F07',held+' non-standing IDs lack complete paired evidence. See '+index.reference);
  return fragment;
}
