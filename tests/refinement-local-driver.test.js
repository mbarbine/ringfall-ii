// tests/refinement-local-driver.test.js — Real private SQLite, signatures and exporter subprocess; controlled match authority.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ProxyDispatch } from '../tools/refinement-proxy-dispatch.mjs';
import { createProviderBudget } from '../tools/refinement-provider-budget.mjs';
import { createSyntheticExecutionLedger } from '../tools/refinement-provider-execution.mjs';
import { createScheduledProviderDispatch } from '../tools/refinement-provider-scheduler.mjs';
import { createProxyPlan } from '../tools/refinement-proxy-export.mjs';

const provider='local-provider', coordinator=generateKeyPairSync('ed25519'), receipt=generateKeyPairSync('ed25519');
const keys={provider,commandPrivateKey:coordinator.privateKey,receiptPublicKey:receipt.publicKey};
const config={rules:39,tableVersion:'cpu-diff-v1',slot:0,rosterIds:Array.from({length:23},(_,i)=>'fighter_'+i),venueIds:['dome','gym','yard','hall','beach']};
const budgetFor=ledger=>createProviderBudget(ledger.db,{ceilingMicros:0,maxInFlight:1,providers:[provider]});
async function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'frwf-local-driver-')),root=join(dir,'checkout'),stateDir=join(dir,'private');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));mkdirSync(join(root,'tools'),{recursive:true});mkdirSync(join(root,'src'));mkdirSync(stateDir,{mode:0o700});
  for(const f of ['refinement-local-driver.mjs','refinement-provider-runner.mjs','refinement-provider-dispatch.mjs','refinement-provider-budget.mjs','refinement-provider-execution.mjs','refinement-provider-scheduler.mjs','refinement-proxy-export.mjs','refinement-proxy-dispatch.mjs','refinement-runner.mjs','refinement-ledger.mjs','refinement-schedule.mjs'])copyFileSync(new URL('../tools/'+f,import.meta.url),join(root,'tools',f));
  copyFileSync(new URL('../src/cpu-difficulty-table.js',import.meta.url),join(root,'src/cpu-difficulty-table.js'));
  writeFileSync(join(root,'package.json'),'{"type":"module"}');writeFileSync(join(root,'.gitignore'),'.frwf-checkout.lock/\n');
  writeFileSync(join(root,'src/league.js'),'export const currentRules=39,fighters='+JSON.stringify(Object.fromEntries(config.rosterIds.map(id=>[id,{}])))+',venues='+JSON.stringify(Object.fromEntries(config.venueIds.map(id=>[id,{}])))+';');
  writeFileSync(join(root,'src/simulation.js'),`export function createMatch(options){return {version:options.rules,options,tick:0,limit:2,result:null,events:[],players:options.ids.map((id,slot)=>({id,slot,x:slot,z:0,hp:100,stamina:50,mode:'ready'}))};}export function bot(){return {act:'kick'};}export function step(m){m.tick++;if(m.tick===2)m.result={winner:0,tick:2,method:'fixture'};}`);
  writeFileSync(join(root,'src/match-telemetry.js'),`export function createMatchTelemetry(){return {};}export function observeMatch(){}export function finishMatchRecord(o,m,controls){const p=m.options;return {schema:'frwf2.match-telemetry',v:1,rules:m.version,seed:p.seed,venue:p.venue,difficulty:p.difficulty,mode:p.mode,format:p.format,cpuPolicy:p.cpuPolicy,difficultyTable:p.difficultyTable,lengthTicks:m.tick,result:{winner:0},fighters:m.players.map(f=>({slot:f.slot,id:f.id,control:controls[f.slot],stats:{attempts:{jab:1}}}))};}`);
  const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();git('init','-q');git('add','.');git('-c','user.name=FRWF Fixture','-c','user.email=fixture@example.invalid','commit','-qm','Controlled authority checkout');
  const plan=createProxyPlan({...config,revision:git('rev-parse','HEAD')}),id=plan.planSha256;
  const {openLocalSyntheticDriver}=await import(pathToFileURL(join(root,'tools/refinement-local-driver.mjs')).href);
  const {runSyntheticProviderShard}=await import(pathToFileURL(join(root,'tools/refinement-provider-runner.mjs')).href);
  let at=1000,driver;
  const opts={stateDir,commandPrivateKey:coordinator.privateKey,receiptPrivateKey:receipt.privateKey,now:()=>at,timeoutMs:10000};
  const open=()=>{driver=openLocalSyntheticDriver(opts);return driver;};
  const close=()=>{driver?.close();driver=undefined;};t.after(close);
  open().register(plan);
  function lowLevel(fn){const l=new ProxyDispatch(join(stateDir,'local.sqlite'),1,{mode:'provider'});try{const budget=budgetFor(l),scheduler=createScheduledProviderDispatch({ledger:l,budget,...keys,now:()=>at}),execution=createSyntheticExecutionLedger(l.db,{provider,commandPublicKey:coordinator.publicKey,receiptPrivateKey:receipt.privateKey,now:()=>at});return fn({l,budget,scheduler,execution});}finally{l.close();}}
  function prepare(){return lowLevel(({scheduler})=>{const next=scheduler.claimAndPrepare(id);assert(next.dispatch);return next.command;});}
  function execute(command,transform=x=>x){return lowLevel(({execution})=>runSyntheticProviderShard({ledger:transform(execution),command,commandPublicKey:coordinator.publicKey,provider,plan,outputDir:join(stateDir,'runs'),now:()=>at,timeoutMs:10000}));}
  return {dir,root,stateDir,opts,plan,id,git,openLocalSyntheticDriver,get driver(){return driver;},reopen(){close();open();},time:v=>{at=v;},prepare,execute,lowLevel};
}
test('new command runs actual exporter subprocess and settles both ledgers without leaving a held claim',async t=>{
  const f=await fixture(t);assert.deepEqual(f.driver.step(f.id),{status:'passed',schedulerRecorded:true,billingRecorded:true,promotionAuthorized:false});
  const s=f.driver.status(f.id);assert.equal(s.counts.passed,1);assert.equal(s.plannedBouts,2760);assert.deepEqual(s.held,[]);assert.equal(s.execution.inFlight,0);assert.equal(s.budget.spentMicros,0);
  const [key]=readdirSync(join(f.stateDir,'runs')),shard=JSON.parse(readFileSync(join(f.stateDir,'runs',key,'shard.json')));assert.equal(shard.rows.length,16);assert(shard.rows.every(r=>r.record.lengthTicks===2));assert.equal(f.git('status','--porcelain=v1'),'');
  f.reopen();assert.equal(f.driver.step(f.id).status,'passed');assert.equal(f.driver.status(f.id).counts.passed,2);assert.throws(()=>f.driver.assemble(f.id),/Incomplete/);
});
test('undelivered committed outbox survives restart and never automatically launches',async t=>{
  const f=await fixture(t),c=f.prepare(),j=c.payload.job;f.reopen();
  assert.equal(f.driver.step(f.id).status,'held');assert.equal(f.driver.recover(f.id,j.token).status,'undelivered');assert.deepEqual(readdirSync(join(f.stateDir,'runs')),[]);
  assert.equal(f.driver.resume(f.id,j.token).status,'passed');assert.equal(f.driver.status(f.id).counts.passed,1);assert.throws(()=>f.driver.resume(f.id,j.token),/held command/);
});
test('expired undelivered command requires explicit exclusion and cannot resume',async t=>{
  const f=await fixture(t),c=f.prepare(),j=c.payload.job;assert.throws(()=>f.driver.excludeExpired(f.id,j.token),/has not expired/);f.time(j.leaseUntil);
  assert.throws(()=>f.driver.resume(f.id,j.token),/not authorized/);assert.equal(f.driver.step(f.id).status,'held');assert.equal(f.driver.excludeExpired(f.id,j.token).status,'not-submitted');assert.deepEqual(f.driver.status(f.id).held,[]);assert.equal(f.driver.status(f.id).execution.inFlight,0);assert.deepEqual(readdirSync(join(f.stateDir,'runs')),[]);
});
test('completed subprocess with interrupted terminal settlement is recovered after expiry without relaunch',async t=>{
  const f=await fixture(t),c=f.prepare(),j=c.payload.job;
  assert.throws(()=>f.execute(c,ledger=>({...ledger,finish(){throw Error('fixture crash before terminal settlement');}})),/fixture crash/);
  const run=join(f.stateDir,'runs',c.payload.key);assert(existsSync(join(run,'result.json')));const bytes=readFileSync(join(run,'shard.json'));
  f.reopen();f.time(j.leaseUntil+1);assert.equal(f.driver.step(f.id).status,'held');assert.throws(()=>f.driver.resume(f.id,j.token),/recovered/);assert.equal(f.driver.recover(f.id,j.token).status,'passed');assert(readFileSync(join(run,'shard.json')).equals(bytes));assert.equal(f.driver.status(f.id).counts.passed,1);assert.equal(f.driver.status(f.id).execution.inFlight,0);
});
test('already terminal execution recovers missing scheduler settlement using exact journal and artifact',async t=>{
  const f=await fixture(t),c=f.prepare(),j=c.payload.job;assert.equal(f.execute(c).status,'passed');f.reopen();f.time(j.leaseUntil+1);
  const artifact=join(f.stateDir,'runs',c.payload.key,'shard.json'),bytes=readFileSync(artifact);writeFileSync(artifact,'{}');assert.throws(()=>f.driver.recover(f.id,j.token),/artifact|Shard/);assert.equal(f.driver.status(f.id).counts.running,1);writeFileSync(artifact,bytes);
  assert.equal(f.driver.recover(f.id,j.token).status,'passed');assert.equal(f.driver.status(f.id).counts.passed,1);
});
test('admitted but incomplete execution is neither retried nor falsely excluded',async t=>{
  const f=await fixture(t),c=f.prepare(),j=c.payload.job;assert(f.lowLevel(({execution})=>execution.admit(c)).execute);f.reopen();f.time(j.leaseUntil+1);
  assert.equal(f.driver.step(f.id).status,'held');assert.throws(()=>f.driver.recover(f.id,j.token),/journal directory/);assert.throws(()=>f.driver.excludeExpired(f.id,j.token),/cannot be excluded/);assert.throws(()=>f.driver.resume(f.id,j.token),/recovered/);assert.equal(f.driver.status(f.id).execution.inFlight,1);assert.deepEqual(readdirSync(join(f.stateDir,'runs')),[]);
});
test('checkout mismatch and private path failures cannot claim a new attempt',async t=>{
  const f=await fixture(t);writeFileSync(join(f.root,'dirty.txt'),'dirty');assert.throws(()=>f.driver.step(f.id),/Exact clean/);assert.equal(f.driver.status(f.id).counts.pending,173);rmSync(join(f.root,'dirty.txt'));
  const exposed=join(f.dir,'exposed');mkdirSync(exposed,{mode:0o755});assert.throws(()=>f.openLocalSyntheticDriver({...f.opts,stateDir:exposed}),/Private nonsymlink/);
  const redirect=join(f.dir,'redirect');symlinkSync(f.stateDir,redirect);assert.throws(()=>f.openLocalSyntheticDriver({...f.opts,stateDir:redirect}),/Private nonsymlink/);
  chmodSync(join(f.stateDir,'local.sqlite'),0o644);assert.throws(()=>f.openLocalSyntheticDriver(f.opts),/Private regular/);chmodSync(join(f.stateDir,'local.sqlite'),0o600);
  assert.throws(()=>f.openLocalSyntheticDriver({...f.opts,receiptPrivateKey:generateKeyPairSync('ed25519').privateKey}),/policy differs|authority differs/);
});
test('refuses to adopt another scheduler with outstanding external authority',async t=>{
  const f=await fixture(t),other=join(f.dir,'other');mkdirSync(other,{mode:0o700});const l=new ProxyDispatch(join(other,'local.sqlite'),1,{mode:'provider'});try{const scheduler=createScheduledProviderDispatch({ledger:l,budget:budgetFor(l),...keys,now:()=>1000});l.register(f.plan);assert(scheduler.claimAndPrepare(f.id).dispatch);}finally{l.close();}
  assert.throws(()=>f.openLocalSyntheticDriver({...f.opts,stateDir:other}),/Cannot adopt existing external execution history/);
});
test('CLI exposes bounded status and rejects nonprivate inputs and checkout output',async t=>{
  const f=await fixture(t),ck=join(f.stateDir,'command.pem'),rk=join(f.stateDir,'receipt.pem');writeFileSync(ck,coordinator.privateKey.export({type:'pkcs8',format:'pem'}),{mode:0o600});writeFileSync(rk,receipt.privateKey.export({type:'pkcs8',format:'pem'}),{mode:0o600});
  const run=(...args)=>spawnSync(process.execPath,[join(f.root,'tools/refinement-local-driver.mjs'),'--state',f.stateDir,'--command-key',ck,'--receipt-key',rk,...args],{encoding:'utf8',timeout:10000});
  const s=run('--action','status','--id',f.id);assert.equal(s.status,0,s.stderr);const parsed=JSON.parse(s.stdout);assert.equal(parsed.counts.pending,173);assert(!s.stdout.includes('PRIVATE KEY'));
  const denied=run('--action','assemble','--id',f.id,'--output',join(f.root,'output.json'));assert.notEqual(denied.status,0);assert(!existsSync(join(f.root,'output.json')));
  chmodSync(ck,0o644);const exposed=run('--action','status','--id',f.id);assert.notEqual(exposed.status,0);assert.match(exposed.stderr,/private input/);
});
test('persisted scheduler clock prevents rollback when explicitly resuming a held command',async t=>{
  const f=await fixture(t),c=f.prepare(),j=c.payload.job;f.time(1500);
  assert(f.lowLevel(({l})=>l.isCurrentProviderClaim(j,f.plan.revision,1500)));f.time(1000);
  assert.throws(()=>f.driver.resume(f.id,j.token),/clock.*regressed/);assert.deepEqual(readdirSync(join(f.stateDir,'runs')),[]);
  f.time(1500);assert.equal(f.driver.resume(f.id,j.token).status,'passed');
});
test('recovery rejects a FIFO journal promptly rather than blocking on a read',async t=>{
  const f=await fixture(t),c=f.prepare(),j=c.payload.job;assert.equal(f.execute(c).status,'passed');
  const journal=join(f.stateDir,'runs',c.payload.key,'stdout.log');rmSync(journal);execFileSync('mkfifo',['-m','600',journal]);
  const ck=join(f.stateDir,'command.pem'),rk=join(f.stateDir,'receipt.pem');writeFileSync(ck,coordinator.privateKey.export({type:'pkcs8',format:'pem'}),{mode:0o600});writeFileSync(rk,receipt.privateKey.export({type:'pkcs8',format:'pem'}),{mode:0o600});
  const result=spawnSync(process.execPath,[join(f.root,'tools/refinement-local-driver.mjs'),'--state',f.stateDir,'--command-key',ck,'--receipt-key',rk,'--action','recover','--id',f.id,'--token',j.token],{encoding:'utf8',timeout:5000,killSignal:'SIGKILL'});
  assert.equal(result.error,undefined,'recovery must not block');assert.notEqual(result.status,0);assert.match(result.stderr,/Invalid private recovery journal/);assert.equal(f.driver.status(f.id).counts.running,1);
});

test('complete local assembly authenticates every signed settlement and terminal journal',async t=>{
  const f=await fixture(t);
  // This runs the real exporter child 173 times, with fixture authority and telemetry.
  for(let n=0;n<173;n++)assert.equal(f.driver.step(f.id).status,'passed');
  assert.equal(f.driver.status(f.id).counts.passed,173);
  const dataset=f.driver.assemble(f.id),proof=dataset.provenance.localExecution;
  assert.equal(dataset.rows.length,2760);assert.equal(new Set(dataset.rows.map(r=>r.sampleId)).size,2760);
  assert.equal(dataset.rows.filter(r=>r.split==='development').length,1380);assert.equal(dataset.rows.filter(r=>r.split==='holdout').length,1380);
  assert.equal(proof.signedShards,173);assert.match(proof.manifestSha256,/^[a-f0-9]{64}$/);assert.equal(dataset.provenance.promotionAuthorized,false);
  f.reopen();assert.deepEqual(f.driver.assemble(f.id).provenance.localExecution,proof);
  const first=f.lowLevel(({l})=>l.db.prepare('SELECT * FROM jobs WHERE plan=? AND start=0').get(f.id));
  const attempt=f.lowLevel(({l})=>l.db.prepare('SELECT * FROM attempts WHERE plan=? AND start=0 AND attempt=?').get(f.id,first.attempt));
  const reservation=f.lowLevel(({l})=>l.db.prepare('SELECT * FROM provider_budget_job WHERE token=?').get(attempt.token));
  const mutate=(sql,...args)=>f.lowLevel(({l})=>l.db.prepare(sql).run(...args));
  mutate('UPDATE provider_budget_job SET receipt=? WHERE key=?','f'.repeat(64),reservation.key);
  assert.throws(()=>f.driver.assemble(f.id),/Assembly evidence chain mismatch/);
  mutate('UPDATE provider_budget_job SET receipt=? WHERE key=?',reservation.receipt,reservation.key);
  mutate('UPDATE attempts SET receipt=? WHERE token=?','f'.repeat(64),attempt.token);
  assert.throws(()=>f.driver.assemble(f.id),/Assembly evidence chain mismatch/);
  mutate('UPDATE attempts SET receipt=? WHERE token=?',attempt.receipt,attempt.token);
  const dir=join(f.stateDir,'runs',reservation.key),log=join(dir,'stdout.log'),bytes=readFileSync(log);
  writeFileSync(log,'corrupted');assert.throws(()=>f.driver.assemble(f.id),/Recovery log digest mismatch/);writeFileSync(log,bytes);
  const admissionPath=join(dir,'admission.json'),admissionBytes=readFileSync(admissionPath),admission=JSON.parse(admissionBytes);
  admission.permit='wrong-permit';writeFileSync(admissionPath,JSON.stringify(admission));assert.throws(()=>f.driver.assemble(f.id),/Completed private execution journal required/);writeFileSync(admissionPath,admissionBytes);
  const receiptPath=join(dir,'receipt.json'),receiptBytes=readFileSync(receiptPath);rmSync(receiptPath);
  assert.throws(()=>f.driver.assemble(f.id),/Completed private execution journal required/);assert(!existsSync(receiptPath));writeFileSync(receiptPath,receiptBytes,{mode:0o600});
  assert.deepEqual(f.driver.assemble(f.id).provenance.localExecution,proof);
  assert.equal(f.driver.status(f.id).budget.spentMicros,0);
});

for(const flag of ['assume-unchanged','skip-worktree']){
  test(`driver rejects ${flag} hiding a modified authority before claiming`,async t=>{
    const f=await fixture(t),path='src/simulation.js';
    f.git('update-index','--'+flag,path);writeFileSync(join(f.root,path),'// hidden edit\n',{flag:'a'});
    assert.equal(f.git('status','--porcelain=v1'),'','fixture must conceal the edit');
    assert.throws(()=>f.driver.step(f.id),/Exact clean checkout/);
    assert.equal(f.driver.status(f.id).counts.pending,173);assert.deepEqual(readdirSync(join(f.stateDir,'runs')),[]);
    f.git('update-index','--no-'+flag,path);f.git('restore',path);
    assert.equal(f.driver.step(f.id).status,'passed');
  });
  test(`direct runner rejects ${flag} hiding a modified authority before admission`,async t=>{
    const f=await fixture(t),c=f.prepare(),path='src/simulation.js';
    f.git('update-index','--'+flag,path);writeFileSync(join(f.root,path),'// hidden edit\n',{flag:'a'});
    assert.equal(f.git('status','--porcelain=v1'),'','fixture must conceal the edit');
    assert.throws(()=>f.execute(c),/Exact clean checkout/);
    assert.equal(f.lowLevel(({execution})=>execution.lookup(c)),null);assert.deepEqual(readdirSync(join(f.stateDir,'runs')),[]);
    f.git('update-index','--no-'+flag,path);f.git('restore',path);
    assert.equal(f.execute(c).status,'passed');
  });
}

for(const flag of ['assume-unchanged','skip-worktree']){
  test(`standalone exporter rejects ${flag} during plan and run`,async t=>{
    const f=await fixture(t),path='src/simulation.js',script=join(f.root,'tools/refinement-proxy-export.mjs');
    const planFile=join(f.stateDir,'standalone-plan.json');writeFileSync(planFile,JSON.stringify(f.plan),{mode:0o600});
    const run=(action,output)=>spawnSync(process.execPath,[script,'--action',action,'--output',output,...(action==='plan'?['--slot','1970-01-01T00:00:00Z']:['--plan',planFile,'--start','0','--count','1'])],{encoding:'utf8',timeout:10000});
    f.git('update-index','--'+flag,path);writeFileSync(join(f.root,path),'// hidden exporter edit\n',{flag:'a'});
    assert.equal(f.git('status','--porcelain=v1'),'','fixture must conceal the edit');
    const blocked=['plan','run'].map(action=>{const output=join(f.stateDir,'blocked-'+action+'.json');return {action,output,result:run(action,output)};});
    f.git('update-index','--no-'+flag,path);f.git('restore',path);
    for(const action of ['plan','run']){const output=join(f.stateDir,'valid-'+action+'.json'),result=run(action,output);assert.equal(result.status,0,result.stderr);const data=JSON.parse(readFileSync(output));if(action==='plan')assert.deepEqual(data,f.plan);else assert.equal(data.rows.length,2);}
    for(const {action,output,result} of blocked){assert.notEqual(result.status,0,action+' must reject hidden source');assert.match(result.stderr,/Dirty checkout/);assert.equal(readFileSync(output).length,0);}
  });
}


test('standalone exporter requires a private external output directory',async t=>{
  const f=await fixture(t),script=join(f.root,'tools/refinement-proxy-export.mjs');
  const publicDir=join(f.dir,'public');mkdirSync(publicDir,{mode:0o755});chmodSync(publicDir,0o755);
  const output=join(publicDir,'plan.json'),r=spawnSync(process.execPath,[script,'--action','plan','--slot','1970-01-01T00:00:00Z','--output',output],{encoding:'utf8',timeout:5000});
  assert.equal(r.error,undefined);assert.notEqual(r.status,0);assert.match(r.stderr,/Private external output directory/);assert(!existsSync(output));
});
test('standalone exporter rejects exposed and symlinked plan inputs',async t=>{
  const f=await fixture(t),script=join(f.root,'tools/refinement-proxy-export.mjs'),plan=join(f.stateDir,'plan.json');
  writeFileSync(plan,JSON.stringify(f.plan),{mode:0o600});const link=join(f.stateDir,'link.json');symlinkSync(plan,link);
  const run=(input,name)=>spawnSync(process.execPath,[script,'--action','run','--plan',input,'--start','0','--count','1','--output',join(f.stateDir,name)],{encoding:'utf8',timeout:5000});
  const ok=run(plan,'valid.json');assert.equal(ok.status,0,ok.stderr);assert.equal(JSON.parse(readFileSync(join(f.stateDir,'valid.json'))).rows.length,2);
  const redirected=run(link,'redirected.json');chmodSync(plan,0o644);const exposed=run(plan,'exposed.json');
  for(const r of [redirected,exposed]){assert.equal(r.error,undefined);assert.notEqual(r.status,0);assert.match(r.stderr,/Error: Private external regular input required/);}
  for(const name of ['redirected.json','exposed.json'])assert.equal(readFileSync(join(f.stateDir,name)).length,0);
});
test('standalone assembly rejects a plan inside the source checkout',async t=>{
  const f=await fixture(t),script=join(f.root,'tools/refinement-proxy-export.mjs'),plan=join(f.root,'plan.json'),shard=join(f.stateDir,'shard.json');
  writeFileSync(plan,JSON.stringify(f.plan),{mode:0o600});writeFileSync(shard,'{}',{mode:0o600});
  const r=spawnSync(process.execPath,[script,'--action','assemble','--plan',plan,'--shard',shard,'--output',join(f.stateDir,'data.json')],{encoding:'utf8',timeout:5000});
  assert.equal(r.error,undefined);assert.notEqual(r.status,0);assert.match(r.stderr,/Error: Private external regular input required/);
});
test('standalone assembly refuses redirected, exposed and nonregular shard files',async t=>{
  const f=await fixture(t),script=join(f.root,'tools/refinement-proxy-export.mjs'),plan=join(f.stateDir,'plan.json'),shard=join(f.stateDir,'shard.json');
  writeFileSync(plan,JSON.stringify(f.plan),{mode:0o600});writeFileSync(shard,'{}',{mode:0o600});
  const link=join(f.stateDir,'link.json'),fifo=join(f.stateDir,'fifo');symlinkSync(shard,link);execFileSync('mkfifo',['-m','600',fifo]);
  const run=(input,name)=>spawnSync(process.execPath,[script,'--action','assemble','--plan',plan,'--shard',input,'--output',join(f.stateDir,name)],{encoding:'utf8',timeout:5000});
  const redirected=run(link,'redirected.json'),nonregular=run(fifo,'fifo.json');chmodSync(shard,0o644);const exposed=run(shard,'exposed.json');
  for(const r of [redirected,nonregular,exposed]){assert.equal(r.error,undefined);assert.notEqual(r.status,0);assert.match(r.stderr,/Error: Private external regular input required/);}
});


test('standalone assembly preserves the exact complete private dataset',async t=>{
  const f=await fixture(t),script=join(f.root,'tools/refinement-proxy-export.mjs');
  const {runProxyShard,assembleProxyDataset,maxShardPairs}=await import(pathToFileURL(script).href);
  const p=createProxyPlan({...config,revision:f.plan.revision,rosterIds:['fighter_0','fighter_1'],venueIds:['dome']}),plan=join(f.stateDir,'small.json');
  writeFileSync(plan,JSON.stringify(p),{mode:0o600});const shards=[],args=[];
  for(let start=0;start<p.pairs.length;start+=maxShardPairs){
    const shard=runProxyShard(p,{start,count:Math.min(maxShardPairs,p.pairs.length-start),execute:(q,pair,seat)=>({schema:'frwf2.match-telemetry',v:1,rules:q.rules,seed:pair.seed,venue:pair.venue,difficulty:pair.tier,mode:'singles',format:'standard',cpuPolicy:'brain-v1',difficultyTable:q.tableVersion,lengthTicks:2,result:{winner:seat},fighters:[0,1].map(slot=>({slot,id:slot===seat?pair.proxy:pair.cpu,control:slot===seat?'proxy':'cpu',stats:{attempts:{jab:1}}}))})});
    const path=join(f.stateDir,'shard-'+start+'.json');writeFileSync(path,JSON.stringify(shard),{mode:0o600});shards.push(shard);args.push('--shard',path);
  }
  const output=join(f.stateDir,'assembled.json'),r=spawnSync(process.execPath,[script,'--action','assemble','--plan',plan,...args,'--output',output],{encoding:'utf8',timeout:5000});
  assert.equal(r.status,0,r.stderr);assert.deepEqual(JSON.parse(readFileSync(output)),assembleProxyDataset(p,shards));
});
test('standalone exporter rejects hardlinked and oversized input before parsing',async t=>{
  const f=await fixture(t),script=join(f.root,'tools/refinement-proxy-export.mjs'),plan=join(f.stateDir,'plan.json'),alias=join(f.stateDir,'alias.json');
  writeFileSync(plan,JSON.stringify(f.plan),{mode:0o600});execFileSync('ln',[plan,alias]);
  const run=(input,name)=>spawnSync(process.execPath,[script,'--action','run','--plan',input,'--start','0','--count','1','--output',join(f.stateDir,name)],{encoding:'utf8',timeout:5000});
  const linked=run(plan,'linked.json');rmSync(alias);execFileSync('truncate',['-s',String(16*1024*1024+1),plan]);const oversized=run(plan,'oversized.json');
  for(const r of [linked,oversized]){assert.equal(r.error,undefined);assert.notEqual(r.status,0);}
  assert.match(linked.stderr,/Error: Private external regular input required/);
  assert.match(oversized.stderr,/Error: Private bounded input required/);
});
