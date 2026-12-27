// tests/refinement-proxy-export.test.js — Verify coverage and evidence boundaries, not gameplay.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, rmSync, copyFileSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { createProxyPlan, runProxyShard, assembleProxyDataset, nativeExecutor, maxShardPairs } from '../tools/refinement-proxy-export.mjs';
import { analyzeRefinement } from '../tools/refinement-cohorts.mjs';
import * as telemetry from '../src/match-telemetry.js';
const rosterIds=['chad','holly_claw','chad_young','dale','dale_young','thomas','atlas','sonny','sonny_young','wrecking_ball','steve','vex','john','justin','mondo','nova','gil','josh','chelsea','brick','britt','beer_bandit_bill','beer_bandit_ted'];
const venueIds=['dome','turkey_dome','yard','backstage','underground'];
const config={revision:'a'.repeat(40),rules:39,tableVersion:'cpu-diff-v1',slot:0,rosterIds,venueIds};
const small=()=>createProxyPlan({...config,rosterIds:['chad','dale'],venueIds:['dome']});
const record=(p,f,seat)=>({schema:'frwf2.match-telemetry',v:1,rules:p.rules,seed:f.seed,venue:f.venue,difficulty:f.tier,mode:'singles',format:'standard',cpuPolicy:'brain-v1',difficultyTable:p.tableVersion,lengthTicks:120,result:{winner:1-seat},fighters:[0,1].map(slot=>({slot,id:slot===seat?f.proxy:f.cpu,control:slot===seat?'proxy':'cpu',stats:{attempts:{jab:3}}})),privateText:'do-not-copy'});
function all(plan){const shards=[];for(let start=0;start<plan.pairs.length;start+=maxShardPairs)shards.push(runProxyShard(plan,{start,count:Math.min(maxShardPairs,plan.pairs.length-start),execute:record}));return shards;}
test('full current roster, venues, tiers, proxy styles and disjoint seed partitions are covered',()=>{
  const p=createProxyPlan(config);assert.equal(p.pairs.length,1380);assert.equal(new Set(p.pairs.map(x=>x.seed)).size,p.pairs.length);
  const full=assembleProxyDataset(p,all(p));assert.equal(full.rows.length,2760);assert.equal(full.provenance.shards.length,173);assert(Buffer.byteLength(JSON.stringify(full,null,2))<16*1024*1024);
  assert.deepEqual(p,createProxyPlan({...config,rosterIds:[...rosterIds].reverse(),venueIds:[...venueIds].reverse()}));
  for(const split of ['development','holdout'])for(const tier of ['rookie','normal','hard'])for(const venue of venueIds)for(const proxy of rosterIds)for(const style of ['veteran','repeater'])assert.equal(p.pairs.filter(f=>f.split===split&&f.tier===tier&&f.venue===venue&&f.proxy===proxy&&f.style===style).length,1);
  assert(p.pairs.every(f=>f.proxy!==f.cpu));assert.deepEqual(p.pairs,createProxyPlan({...config,revision:'b'.repeat(40)}).pairs);
  const next=createProxyPlan({...config,slot:21600000});assert(!next.pairs.some(f=>p.pairs.some(x=>x.seed===f.seed)));assert.throws(()=>createProxyPlan({...config,rosterIds:['chad','chad']}));
});
test('assembler accepts complete out-of-order shards, strips unrelated fields and feeds the existing analyzer',()=>{
  const p=small(),dataset=assembleProxyDataset(p,all(p).reverse());assert.equal(dataset.rows.length,p.pairs.length*2);
  assert(!JSON.stringify(dataset).includes('do-not-copy'));assert.equal(new Set(dataset.rows.map(r=>r.sampleId)).size,dataset.rows.length);
  const report=analyzeRefinement(dataset);assert.equal(report.uniqueRecords,dataset.rows.length);assert.equal(report.mirrored.development.normal.pairs,4);assert.equal(report.mirrored.holdout.normal.pairs,4);assert.equal(report.promotionAuthorized,false);assert.equal(dataset.provenance.planSha256,p.planSha256);assert.equal(dataset.provenance.shards.length,all(p).length);
});
test('missing, overlapping, tampered, failed and cross-plan shards cannot become a dataset',()=>{
  const p=small(),shards=all(p);assert.throws(()=>assembleProxyDataset(p,shards.slice(1)),/Incomplete/);assert.throws(()=>assembleProxyDataset(p,[...shards,shards[0]]),/Overlapping/);
  const damaged=structuredClone(shards);damaged[0].rows[0].record.venue='yard';assert.throws(()=>assembleProxyDataset(p,damaged),/failed shard/);
  const resealed=damaged[0],{shardSha256,...body}=resealed;resealed.shardSha256=createHash('sha256').update(JSON.stringify(body)).digest('hex');assert.throws(()=>assembleProxyDataset(p,damaged),/identity/);
  const altered=structuredClone(p);altered.pairs[0].seed++;assert.throws(()=>runProxyShard(altered,{start:0,count:1,execute:record}),/Plan identity/);
  const fail=runProxyShard(p,{start:0,count:1,execute:(...args)=>{if(args[2]===1)throw Error('fixture failure');return record(...args);}});
  assert.equal(fail.status,'failed');assert.equal(fail.rows.length,1);assert.equal(fail.failure.seat,1);assert.throws(()=>assembleProxyDataset(p,[fail]),/failed shard/);
  assert.throws(()=>assembleProxyDataset(p,all(createProxyPlan({...config,revision:'b'.repeat(40),rosterIds:['chad','dale'],venueIds:['dome']}))),/failed shard/);
});
test('native adapter drives both seats through the supplied authority and real telemetry collector',()=>{
  const p=small(),commands=[];
  const authority={createMatch(options){return {version:options.rules,options,tick:0,limit:2,result:null,events:[],players:options.ids.map((id,slot)=>({id,slot,x:slot,z:0,hp:100,stamina:50,mode:'ready'}))};},bot(){return {act:'kick'};},step(m,cmd){commands.push(cmd);m.tick++;m.events.push({n:m.tick,t:m.tick,attacker:Number(Object.keys(cmd)[0]),move:'jab',outcome:'hit'});if(m.tick===2)m.result={winner:0,tick:2,method:'fixture'};}};
  const shard=runProxyShard(p,{start:0,count:1,execute:nativeExecutor(authority,telemetry)});
  assert.equal(shard.status,'passed');assert.deepEqual(commands.map(Object.keys),[['0'],['0'],['1'],['1']]);assert.deepEqual(shard.rows.map(r=>r.record.fighters.find(f=>f.control==='proxy').stats.attempts),[{jab:2},{jab:2}]);
  const stalled={...authority,step(){}};const failed=runProxyShard(p,{start:0,count:1,execute:nativeExecutor(stalled,telemetry)});assert.equal(failed.status,'failed');assert.match(failed.failure.message,/did not advance/);
  const fallback={...authority,createMatch(options){return authority.createMatch({...options,venue:'other'});}};assert.match(runProxyShard(p,{start:0,count:1,execute:nativeExecutor(fallback,telemetry)}).failure.message,/silently changed/);
});

test('CLI verifies checkout and plan identity, retains failed output and refuses overwrites',t=>{
  const dir=mkdtempSync(join(tmpdir(),'frwf-proxy-cli-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const root=join(dir,'repo');
  mkdirSync(join(root,'tools'),{recursive:true});mkdirSync(join(root,'src'));
  for(const file of ['refinement-proxy-export.mjs','refinement-runner.mjs','refinement-ledger.mjs','refinement-schedule.mjs'])copyFileSync('tools/'+file,join(root,'tools',file));
  for(const file of ['cpu-difficulty-table.js','match-telemetry.js','cpu-personalities.js','proxy-evidence.js']){
    if(file!=='proxy-evidence.js'||existsSync('src/'+file))copyFileSync('src/'+file,join(root,'src',file));
  }
  writeFileSync(join(root,'package.json'),'{"type":"module"}');writeFileSync(join(root,'.gitignore'),'.frwf-checkout.lock/\n');
  writeFileSync(join(root,'src/league.js'),'export const currentRules=39,fighters={chad:{},dale:{}},venues={dome:{}};\n');
  writeFileSync(join(root,'src/simulation.js'),`export function createMatch(options){return {version:options.rules,options,tick:0,limit:2,result:null,events:[],players:options.ids.map((id,slot)=>({id,slot,x:slot,z:0,hp:100,stamina:50,mode:'ready'}))};}export function bot(){return {act:'kick'};}export function step(m,cmd){m.tick++;if(m.tick===2)m.result={winner:0,tick:2,method:'fixture'};}`);
  const git=(...a)=>execFileSync('git',['-C',root,...a],{encoding:'utf8'}).trim();git('init','-q');git('config','user.name','test');git('config','user.email','test@example.invalid');git('add','.');git('commit','-qm','fixture');
  const run=(...args)=>spawnSync(process.execPath,[join(root,'tools/refinement-proxy-export.mjs'),...args],{cwd:root,encoding:'utf8'}),plan=join(dir,'plan.json'),shard=join(dir,'shard.json');
  let r=run('--action','plan','--slot','2026-12-26T18:00:00Z','--output',plan);assert.equal(r.status,0,r.stderr);
  const p=JSON.parse(readFileSync(plan,'utf8'));assert.equal(p.revision,git('rev-parse','HEAD'));
  const args=['--action','run','--plan',plan,'--start','0','--count','1','--output',shard];r=run(...args);assert.equal(r.status,0,r.stderr);const bytes=readFileSync(shard,'utf8');assert.equal(JSON.parse(bytes).status,'passed');
  assert.notEqual(run(...args).status,0);assert.equal(readFileSync(shard,'utf8'),bytes);
  writeFileSync(join(root,'dirty.txt'),'dirty');r=run(...args.slice(0,-1),join(dir,'dirty.json'));assert.notEqual(r.status,0);assert.match(r.stderr,/Dirty checkout/);rmSync(join(root,'dirty.txt'));assert.equal(git('status','--porcelain=v1'),'');
  // A real CLI child failure must preserve a failed shard, not an eligible dataset.
  writeFileSync(join(root,'src/simulation.js'),`export function createMatch(options){return {version:options.rules,options,tick:0,limit:2,result:null,events:[],players:options.ids.map((id,slot)=>({id,slot,x:slot,z:0,hp:100,stamina:50,mode:'ready'}))};}export function bot(){return {act:'kick'};}export function step(){throw Error('fixture authority fault');}`);
  git('add','.');git('commit','-qm','failure fixture');const nextPlan=join(dir,'next-plan.json'),failed=join(dir,'failed.json');
  r=run('--action','plan','--slot','2026-12-26T18:00:00Z','--output',nextPlan);assert.equal(r.status,0,r.stderr);
  r=run('--action','run','--plan',nextPlan,'--start','0','--count','1','--output',failed);assert.equal(r.status,1,r.stderr);
  const failure=JSON.parse(readFileSync(failed,'utf8'));assert.equal(failure.status,'failed');assert.match(failure.failure.message,/fixture authority fault/);assert.equal(failure.promotionAuthorized,false);
  assert.throws(()=>assembleProxyDataset(JSON.parse(readFileSync(nextPlan,'utf8')),[failure]),/failed shard/);
  assert.equal(git('status','--porcelain=v1'),'');
});
