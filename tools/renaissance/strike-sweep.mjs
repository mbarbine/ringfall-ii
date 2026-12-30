// Actual unmodified control queue and ordinary fresh matches, then a second
// identical replay without posing actors. This measures fitted rig motion,
// never browser timing, touch hardware or human visibility.
import {parseArgs} from 'node:util';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {assertCandidate} from '../qualification-plan.mjs';
import {roster,venues,currentRules} from '../../src/league.js';
import {createMatch} from '../../src/simulation.js';
import {kineticPolicy} from '../../src/kinetic-recovery.js';
import {floorStrikePolicy} from '../../src/strike-context.js';
import {poseCard} from '../../src/ensemble.js';
import {preload,fittedActor} from '../grip-continuity.mjs';
import {tracedPlayer} from '../../tests/helpers/combat-trace-fixture.js';
import {fresh,save,json} from '../dockyard/workspace.mjs';

const original=roster.map(r=>r.id);
const scenarios=['hit','block','short'];
export function* bookings(profile='roster'){
  if(!['roster','focus'].includes(profile)||currentRules!==39||original.length!==23)
    throw Error('Requalify the roster or profile.');
  let seed=47000;
  for(const [i,id] of original.entries()){
    if(profile==='focus'&&id!=='holly_claw')continue;
    for(const [v,venue] of Object.keys(venues).entries()){
      if(profile==='focus'&&venue!=='dome')continue;
      const pair=[id,profile==='focus'?'dale':original[(i+1+v*4)%original.length]];
      for(const seat of [0,1])for(const act of ['punch','kick'])for(const defense of scenarios){
        yield {seed:seed++,ids:seat?[...pair].reverse():pair,seat,venue,act,defense};
      }
    }
  }
}
function capture(card,actors){
  const {seat,act,defense,ids,venue,seed}=card;
  const m=createMatch({mode:'singles',rules:currentRules,ids,venue,seed,spacing:'footwork-v3',
    directRoutes:'ring-v2',kineticPolicy,strikeFalls:true,strikeContact:floorStrikePolicy,
    closeStart:defense!=='short'});
  const journey=tracedPlayer(m,seat),hash=createHash('sha256');
  const ready=[null,null];
  if(actors)poseCard(actors,m);
  const startHP=m.players[1-seat].hp;
  let damagedAt=null,acceptedAt=null;
  for(let i=0;i<210&&!m.result;i++){
    const press=i===2;
    journey.advance(press?{act}:{},defense==='block'?{guard:true}:{});
    if(m.tick!==i+1)throw Error('Clock discontinuity.');
    if(m.players[1-seat].hp!==startHP)damagedAt??=m.tick;
    const f=m.players[seat];
    if(f.mode==='attack'&&f.actionPressId!=null)acceptedAt??=m.tick;
    if(actors){
      poseCard(actors,m);
      for(const a of actors)a.root.updateMatrixWorld(true);
      journey.submit(actors);
    }
    hash.update(json(m));
    if(acceptedAt&&m.tick>acceptedAt)for(const p of m.players){
      if(p.mode!=='ready')ready[p.slot]=null;
      else ready[p.slot]??=m.tick;
    }
    if(acceptedAt&&f.mode==='ready'&&ready.every(t=>t!==null)&&m.tick>Math.max(...ready)+2)break;
  }
  const report=journey.trace.report(),row=report.rows[0],result=row?.results[0];
  return {authority:hash.digest('hex'),ticks:m.tick,ready,invalid:report.invalid+journey.audit.report().invalid,
    damage:startHP-m.players[1-seat].hp,damagedAt,acceptedAt,
    rows:report.rows.length,decision:row?.decision?.status,move:row?.start?.move,instance:row?.start?.instance,
    start:row?.start?.tick,active:row?.window?.tick,contact:result?.tick,
    reaction:result?.reaction,outcome:result?.outcome,target:result?.defender,
    recovery:row?.recovery?.tick,end:row?.end?.tick,
    motionM:row?.presentation?.motionM,peakM:row?.presentation?.peakM,frames:row?.presentation?.frames,
    gapM:result?.pose?.geometry?.jointGapM,from:result?.pose?.geometry?.from,to:result?.pose?.geometry?.to};
}
export function issues(r){
  const problems=[];
  if(!r.replay)problems.push('authority-drift');
  if(r.invalid||r.rows!==1||r.decision!=='started'||r.start!==r.acceptedAt)problems.push('receipt');
  if(!(r.start>=3&&r.start<=9&&r.active>=r.start&&r.recovery>r.active&&r.end>=r.recovery&&
    r.ready.every(t=>Number.isInteger(t)&&t<210)))problems.push('timeline');
  if(!(r.motionM>.02&&r.frames>1&&r.peakM>.001))problems.push('articulation');
  if(r.defense==='short'){
    if(!['miss','short','evade'].includes(r.outcome)||r.damage!==0||r.damagedAt!=null)
      problems.push('miss');
  }else{
    if(r.outcome!==r.defense||r.target!==1-r.seat||!(r.contact>=r.start&&r.contact<=r.recovery))
      problems.push('target-or-result');
    if(!Number.isFinite(r.gapM)||r.gapM>.45)problems.push('joint-witness');
    if(r.defense==='hit'&&(!(r.damage>0)||r.damagedAt!==r.contact||
        !r.reaction?.reacted&&r.reaction?.mode==='ready'))problems.push('reaction');
    if(r.defense==='block'&&!r.reaction?.guard&&!r.reaction?.braced)problems.push('guard');
  }
  return problems;
}
export async function measure(card){
  await preload(card.ids);
  const actors=card.ids.map(fittedActor);
  try{
    const first=capture(card,actors),second=capture(card,null);
    const row={...card,...first,replay:first.authority===second.authority};
    return {...row,issues:issues(row)};
  }finally{actors.forEach(a=>a.release());}
}

async function main(){
  const {values:v}=parseArgs({options:{profile:{type:'string',default:'roster'},out:{type:'string'}}});
  const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
  const revision=git('rev-parse','HEAD');
  const clean=()=>assertCandidate(revision,git('rev-parse','HEAD'),git('status','--porcelain'));
  clean();
  const dir=await fresh(v.out);
  const report={kind:'renaissance-strikes',schema:1,revision,profile:v.profile,rules:39,authorityHz:60,
    source:'original fitted CPU rigs',input:'scripted Input sampler',rows:[],holds:0,elapsedMs:0};
  const start=performance.now();
  for(const card of bookings(v.profile)){
    let row;
    try{row=await measure(card);}
    catch(e){row={...card,issues:['exception'],message:e.message.slice(0,160)};}
    if(row.issues.length)report.holds++;
    report.rows.push(row);
    if(report.rows.length%60===0)console.log(report.rows.length,'routes,',report.holds,'holds');
  }
  clean();
  report.elapsedMs=performance.now()-start;
  await save(join(dir,'strikes.json'),json(report));
  const {rows,...summary}=report;
  console.log(json({...summary,count:rows.length,examples:rows.filter(r=>r.issues.length).slice(0,3)}));
  if(report.holds)process.exitCode=1;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  process.umask(0o077);
  main().catch(e=>{console.error(e.message);process.exitCode=2;});
}
