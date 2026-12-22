// tools/ground-matrix.mjs
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {routes,groundSequence} from './ground-sequence.js';
import {createImpactEvidence} from '../src/impact-evidence.js';
import {fighters} from '../src/league.js';
import assert from 'node:assert/strict';

export const pairs=Array.from(new Map(Object.keys(fighters).map(id=>{
 const pair=[id,fighters[id].physics.standingHeightM<1.86?'wrecking_ball':'chelsea'].sort();
 return [pair.join('/'),pair];
})).values());

export function checkRun(r){
 const {id,scenario,started,ready,recovered,events,damage}=r;
 const label=JSON.stringify(r);
 assert.ok(started&&ready&&recovered,label);
 // Reject the wrong link even if it lands and the total hit count matches.
 const hand=r.side===1?'mat_left':'mat_right';
 const path={
  combo:['mount',hand,'mat_body_hook',hand],
  body:['mount','mat_body_hook',r.side===1?'mat_right':'mat_left','mat_body_hook'],
  bridge:['mount',hand,'bridge_escape'],
  freestyle:['mount',hand,'mat_body_hook','mat_smack','mat_elbow','mat_headbutt'],
  rise:['hair_drag','olympic_slam']
 }[scenario];
 if(path)assert.deepEqual(events.map(e=>e.id).filter(Boolean),path,label);
 if(scenario==='ringside'){
  assert.ok(r.outside&&events.every(e=>!e.deck),label);
  if(!['hair_drag','leg_drag'].includes(id))assert.equal(events.at(-1).surface,'concrete',label);
 }
 const hits=events.filter(e=>e.outcome==='hit');
 assert.ok(hits.every(e=>e.marked&&e.loss>0),label);
 assert.ok(Math.abs(damage-hits.reduce((n,e)=>n+e.loss+(e.canvas??0),0))<.04,label);
 if(scenario==='escape'||scenario==='guard'){
  const expected=scenario==='guard'?'block':['pull_out','hair_drag','leg_drag'].includes(id)?'escape':'evade';
  assert.ok(events.some(e=>e.id===id&&(e.outcome??e.type)===expected),label);
  assert.ok(!damage&&events.every(e=>!e.marked),label);
 }else if(['hair_drag','leg_drag'].includes(id)){
  assert.ok(events.some(e=>e.id===id&&e.type==='grip'),label);
  if(scenario==='rise')assert.ok(events.some(e=>e.type==='switch')&&hits.length===1,label);
  else assert.equal(damage,0,label);
 }else{
  assert.equal(hits[0]?.id,id,label);
  assert.equal(hits.length,({combo:4,body:4,freestyle:6})[scenario]??1,label);
  if(scenario==='bridge')assert.ok(events.some(e=>e.id==='bridge_escape')&&events.some(e=>e.outcome==='block'),label);
  if(['combo','body'].includes(scenario))assert.ok(hits.at(-1).finish,label);
  if(id==='pull_out')assert.ok(r.outside&&hits[0].surface==='concrete'&&!hits[0].deck,label);
 }
}

export function groundMatrix(){
 const matrix={};
 for(const id of Object.keys(routes)){
  const list=['clean','escape','worn'];
  if(id!=='pull_out')list.push('ringside');
  if(!['hair_drag','leg_drag'].includes(id))list.push('guard');
  if(id==='mount')list.push('combo','body','bridge','freestyle');
  if(id==='hair_drag')list.push('rise');
  matrix[id]={};
  for(const scenario of list){
   const summary={attempts:0,started:0,hits:0,damageRange:[Infinity,0],outcomes:{},recovered:0,failures:[],earliest:Infinity,latest:0};
   for(const [n,ids] of pairs.entries())for(const slot of [0,1]){
    const side=(slot+n)%2?1:-1;
    const evidence=createImpactEvidence();
    const run=groundSequence(id,{scenario,ids,slot,side,observe(m){evidence.observe(m.events)}});
    const audit=evidence.report();
    for(const key of ['missing','duplicates','invalidLoss','lossOnMiss','unquantified','blockLoss']){
     assert.equal(audit[key],0,id+' '+scenario+' '+key);
    }
    assert.ok(Math.abs(audit.hitLoss-run.events.filter(e=>e.outcome==='hit').reduce((sum,e)=>sum+e.loss,0))<.01);
    summary.attempts++;
    summary.damageRange[0]=Math.min(summary.damageRange[0],run.damage);
    summary.damageRange[1]=Math.max(summary.damageRange[1],run.damage);
    if(run.started)summary.started++;
    if(run.events.some(e=>e.outcome==='hit'))summary.hits++;
    for(const e of run.events){
     if(!e.id)continue;
     const key=e.id+'/'+(e.outcome??e.type);
     summary.outcomes[key]=(summary.outcomes[key]??0)+1;
    }
    if(run.ready&&run.recovered){
     summary.recovered++;
     const end=Math.max(run.ready,run.recovered);
     summary.earliest=Math.min(summary.earliest,end);
     summary.latest=Math.max(summary.latest,end);
    }
    try{checkRun(run)}catch(err){
     if(!(err instanceof assert.AssertionError))throw err;
     summary.failures.push(run);
    }
   }
   matrix[id][scenario]=summary;
   console.log(id,scenario,summary.hits,summary.recovered,summary.failures.length);
  }
 }
 return matrix;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const matrix=groundMatrix();
 writeFileSync('docs/evidence/rendered/ground/matrix.json',JSON.stringify(matrix,null,1)+'\n');
 if(Object.values(matrix).some(group=>Object.values(group).some(r=>r.failures.length)))process.exitCode=1;
}
