// tools/aerial-matrix.mjs
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {moves} from '../src/league.js';
import {createImpactEvidence} from '../src/impact-evidence.js';
import {pairs} from './ground-matrix.mjs';
import {aerialSequence,calls,situations,aliases} from './aerial-sequence.js';

export function checkAerial(r){
 const {id,scenario,slot,events,move,hit,where,ready,recovered,damage,self,landing}=r;
 const label=JSON.stringify(r);
 assert.ok(r.perched&&ready&&recovered,label);
 if(scenario==='contest'||scenario==='descent'){
  assert.ok(!r.takeoff&&!move&&!hit&&!damage&&!self,label);
  if(scenario==='contest'){
   assert.ok(events.length===1&&events[0].type==='perch-takedown'&&events[0].slot===1-slot&&events[0].target===slot&&landing===32&&ready>landing,label);
  }else assert.ok(!events.length&&ready===32,label);
  return;
 }
 const expected=scenario==='twist'&&id==='aerial'?'frog_splash':id;
 assert.equal(move,expected,label);
 assert.equal(r.takeoff,32,label);
 assert.equal(hit,r.takeoff+Math.ceil(moves[move].anticipationDuration*60),label);
 assert.ok(ready>hit&&recovered>=hit,label);
 const strike=events[0];
 assert.ok(events.filter(e=>e.result).length===1&&strike.attacker===slot&&strike.defender===1-slot&&events.every(e=>e.id===expected&&e.t===hit),label);
 assert.equal(where,scenario==='guard'?'block':scenario==='evade'?'miss':'hit',label);
 assert.equal(strike.result,where,label);
 if(where==='hit'){
  const surface=events[1],floor=scenario==='floor';
  assert.ok(events.length===2&&surface.type==='dive-hit'&&surface.slot===slot&&surface.target===1-slot&&landing===hit,label);
  assert.ok(surface.deck===!floor&&surface.material===(floor?'concrete':'canvas'),label);
  assert.ok(damage>0&&strike.loss>0&&strike.mark&&recovered>hit&&r.rate<1&&!self,label);
 }else{
  assert.ok(events.length===1&&!strike.mark&&r.minRate===1,label);
  if(where==='block')assert.ok(!landing&&strike.zone==='guard'&&strike.loss>0&&Math.abs(strike.loss-damage)<.006&&!self,label);
  else assert.ok(!damage&&strike.loss===0&&r.safe&&self>0&&landing===hit,label);
 }
}

export function matrix(){
 const results={};
 function run(key,id,opts){
  const {scenario}=opts;
  const group=results[key]??={};
  const row=group[scenario]??={attempts:0,started:0,hits:0,blocks:0,misses:0,recovered:0,damageRange:[Infinity,0],failures:[]};
  const audit=createImpactEvidence();
  const r=aerialSequence(id,{...opts,observe:m=>audit.observe(m.events)});
  row.attempts++;
  if(r.takeoff||key==='shared'&&r.perched)row.started++;
  if(r.where)row[{hit:'hits',block:'blocks',miss:'misses'}[r.where]]++;
  if(r.ready&&r.recovered)row.recovered++;
  row.damageRange=[Math.min(row.damageRange[0],r.damage),Math.max(row.damageRange[1],r.damage)];
  try{
   checkAerial(r);
   const log=audit.report();
   for(const name of ['missing','duplicates','lossOnMiss','unquantified','invalidLoss'])assert.equal(log[name],0,name);
  }catch(error){
   row.failures.push({opts,reason:error.message});
   if(row.failures.length===1)console.error(key,scenario,error.message);
  }
 }
 for(const [n,ids] of pairs.entries())for(const slot of [0,1]){
  const opts={ids,slot,sx:n%2?1:-1,sz:slot?1:-1,venue:n%4<2?'dome':'turkey_dome'};
  for(const id of Object.keys(calls)){
   for(const scenario of [...situations,'twist'])run(id,id,{...opts,scenario});
   if(aliases[id])run(id,id,{...opts,scenario:'alias',act:aliases[id]});
  }
  for(const scenario of ['contest','descent'])run('shared','aerial',{...opts,scenario});
 }
 return results;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const results=matrix(),rows=Object.values(results).flatMap(Object.values);
 const failures=rows.flatMap(r=>r.failures).length;
 console.log(rows.reduce((n,r)=>n+r.attempts,0),'runs',failures,'failures');
 assert.equal(failures,0);
 const dir='docs/evidence/rendered/aerial';
 mkdirSync(dir,{recursive:true});
 writeFileSync(dir+'/matrix.json',JSON.stringify(results,null,1)+'\n');
}
