// tests/refinement-proxy-dispatch.test.js — Exercise persistence, leases and receipt integrity.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, rmSync, existsSync, chmodSync, symlinkSync, linkSync, renameSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createProxyPlan, runProxyShard } from '../tools/refinement-proxy-export.mjs';
import { ProxyDispatch, dispatchNext, verifiedShard } from '../tools/refinement-proxy-dispatch.mjs';
import { providerCommandMessage, providerReceiptMessage } from '../tools/refinement-provider-dispatch.mjs';
const hash=v=>createHash('sha256').update(v).digest('hex');
const config={revision:'a'.repeat(40),rules:39,tableVersion:'cpu-diff-v1',slot:0,rosterIds:['chad','dale'],venueIds:['dome']};
const record=(p,f,seat)=>({schema:'frwf2.match-telemetry',v:1,rules:p.rules,seed:f.seed,venue:f.venue,difficulty:f.tier,mode:'singles',format:'standard',cpuPolicy:'brain-v1',difficultyTable:p.tableVersion,lengthTicks:120,result:{winner:1-seat},fighters:[0,1].map(slot=>({slot,id:slot===seat?f.proxy:f.cpu,control:slot===seat?'proxy':'cpu',stats:{attempts:{jab:3}}}))});
function fixture(t){const dir=mkdtempSync(join(tmpdir(),'frwf-dispatch-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));return dir;}
function artifact(dir,p,job){const file=join(dir,job.token+'.json');writeFileSync(file,JSON.stringify(runProxyShard(p,{start:job.start,count:job.count,execute:record})),{mode:0o600,flag:'wx'});return file;}
test('synthetic shard fixtures are private without depending on the ambient umask',t=>{
  const dir=fixture(t),l=new ProxyDispatch(join(dir,'ledger.sqlite'));t.after(()=>l.close());
  const p=createProxyPlan(config),id=l.register(p),job=l.claim(id,1),file=artifact(dir,p,job);
  assert.equal(statSync(file).mode&0o777,0o600);
  assert(l.settle(job,{now:2,artifact:file,receipt:hash('private fixture')}));
});
test('transactional claims enforce shared global capacity, exact plan identity and reopen persistence',t=>{
  const dir=fixture(t),db=join(dir,'ledger.sqlite'),a=new ProxyDispatch(db,2),b=new ProxyDispatch(db);t.after(()=>{a.close();b.close();});
  const p=createProxyPlan(config),q=createProxyPlan({...config,revision:'b'.repeat(40)}),id=a.register(p),other=a.register(q);
  assert.equal(b.register(p),id);assert.equal(a.status(id).counts.pending,3);assert.throws(()=>new ProxyDispatch(db,1),/capacity differs/);
  const first=a.claim(id,1),second=b.claim(other,1);assert.notEqual(first.token,second.token);assert.equal(a.claim(id,1),null);
  assert(a.settle(first,{now:2,artifact:artifact(dir,p,first),receipt:hash('first')}));assert.equal(b.status(id).counts.passed,1);
  const next=b.claim(id,3);assert.equal(next.start,8);assert.equal(a.settle(first,{now:4,artifact:null,receipt:hash('stale')}),false);
  assert.throws(()=>a.register({...p,slot:1}),/seed slot|identity/);
});
test('expired and failed attempts retain history, back off and dead-letter; stale tokens cannot settle',t=>{
  const dir=fixture(t),l=new ProxyDispatch(join(dir,'ledger.sqlite'));t.after(()=>l.close());const id=l.register(createProxyPlan(config));
  const a=l.claim(id,0),b=l.claim(id,a.leaseUntil);assert.equal(b.start,8);assert(!l.settle(a,{now:a.leaseUntil,receipt:hash('late')}));
  assert(l.settle(b,{now:a.leaseUntil+1,receipt:hash('fail')}));
  const c=l.claim(id,a.leaseUntil+100000);assert.equal(c.start,0);assert.equal(c.attempt,2);assert(!l.settle(a,{now:a.leaseUntil+100001,receipt:hash('stale')}));
  assert(l.settle(c,{now:a.leaseUntil+100001,receipt:hash('fail2')}));
  const d=l.claim(id,a.leaseUntil+300000);assert.equal(d.start,0);assert.equal(d.attempt,3);assert(l.settle(d,{now:a.leaseUntil+300001,receipt:hash('fail3')}));
  assert.equal(l.status(id).counts['dead-letter'],1);assert.throws(()=>l.assemble(id),/Incomplete/);
  assert.deepEqual(l.db.prepare('SELECT outcome FROM attempts WHERE plan=? AND start=0 ORDER BY attempt').all(id).map(x=>x.outcome),['expired','failed','failed']);
});
test('complete assembly requires every verified immutable shard, refuses mutation and unsealed outcomes',t=>{
  const dir=fixture(t),l=new ProxyDispatch(join(dir,'ledger.sqlite'));t.after(()=>l.close());const p=createProxyPlan(config),id=l.register(p);let first;
  for(let n=0;n<3;n++){const job=l.claim(id,n*2+1),file=artifact(dir,p,job);if(n===0){first=file;const altered=JSON.parse(readFileSync(file));altered.rows[0].record.seed++;assert.throws(()=>verifiedShard(p,job,Buffer.from(JSON.stringify(altered))),/identity|checksum/);}
    assert(l.settle(job,{now:n*2+2,artifact:file,receipt:hash('receipt'+n)}));}
  assert(l.status(id).complete);assert.equal(l.assemble(id).rows.length,48);writeFileSync(first,'{}');assert.throws(()=>l.assemble(id),/Stored artifact changed/);
});
test('dispatcher executes allowlisted exporter on exact clean checkout and retains success and failure',t=>{
  const dir=fixture(t),root=join(dir,'repo'),out=join(dir,'evidence');mkdirSync(join(root,'tools'),{recursive:true});mkdirSync(join(root,'src'));mkdirSync(out,{mode:0o700});
  for(const f of ['refinement-proxy-export.mjs','refinement-runner.mjs','refinement-ledger.mjs','refinement-schedule.mjs'])copyFileSync('tools/'+f,join(root,'tools',f));
  for(const f of ['cpu-difficulty-table.js','match-telemetry.js','cpu-personalities.js','proxy-evidence.js'])if(existsSync('src/'+f))copyFileSync('src/'+f,join(root,'src',f));
  writeFileSync(join(root,'package.json'),'{"type":"module"}');writeFileSync(join(root,'.gitignore'),'.frwf-checkout.lock/\n');
  writeFileSync(join(root,'src/league.js'),'export const currentRules=39,fighters={chad:{},dale:{}},venues={dome:{}};\n');
  const sim=`export function createMatch(options){return {version:options.rules,options,tick:0,limit:2,result:null,events:[],players:options.ids.map((id,slot)=>({id,slot,x:slot,z:0,hp:100,stamina:50,mode:'ready'}))};}export function bot(){return {act:'kick'};}export function step(m){if(m.options.seed%2===1)throw Error('native fixture fault');m.tick++;if(m.tick===2)m.result={winner:0,tick:2,method:'fixture'};}`;
  writeFileSync(join(root,'src/simulation.js'),sim.replace("if(m.options.seed%2===1)throw Error('native fixture fault');",''));
  const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim();git('init','-q');git('config','user.name','test');git('config','user.email','test@example.invalid');git('add','.');git('commit','-qm','fixture');
  const l=new ProxyDispatch(join(dir,'ledger.sqlite'));t.after(()=>l.close());const p=createProxyPlan({...config,revision:git('rev-parse','HEAD')}),id=l.register(p),options={ledger:l,id,root,outputDir:out,timeoutMs:10000};
  writeFileSync(join(root,'dirty.txt'),'dirty');assert.throws(()=>dispatchNext(options),/Exact clean/);rmSync(join(root,'dirty.txt'));assert.equal(l.status(id).counts.pending,3);
  const pass=dispatchNext(options);assert.equal(pass.status,'passed');assert.equal(l.status(id).counts.passed,1);assert.equal(JSON.parse(readFileSync(pass.receipt)).exitCode,0);
  writeFileSync(join(root,'src/simulation.js'),sim);git('add','.');git('commit','-qm','failure fixture');const q=createProxyPlan({...config,revision:git('rev-parse','HEAD')}),qid=l.register(q);
  const fail=dispatchNext({...options,id:qid});assert.equal(fail.status,'failed');assert.equal(JSON.parse(readFileSync(fail.receipt)).artifact,false);assert.equal(l.status(qid).counts.passed,0);assert.equal(git('status','--porcelain=v1'),'');
});


function identityFixture(t,{mutateAfterExport=false,requireIsolatedEnv=false}={}){
  const dir=fixture(t),root=join(dir,'repo'),out=join(dir,'evidence');
  mkdirSync(join(root,'tools'),{recursive:true});mkdirSync(join(root,'src'));mkdirSync(out,{mode:0o700});
  for(const f of ['refinement-proxy-export.mjs','refinement-runner.mjs','refinement-ledger.mjs','refinement-schedule.mjs'])copyFileSync('tools/'+f,join(root,'tools',f==='refinement-proxy-export.mjs'?'fixture-export.mjs':f));
  for(const f of ['cpu-difficulty-table.js','match-telemetry.js','cpu-personalities.js','proxy-evidence.js'])copyFileSync('src/'+f,join(root,'src',f));
  writeFileSync(join(root,'package.json'),'{"type":"module"}');
  writeFileSync(join(root,'.gitignore'),'.frwf-checkout.lock/\n');
  writeFileSync(join(root,'src/league.js'),'export const currentRules=39,fighters={chad:{},dale:{}},venues={dome:{}};\n');
  writeFileSync(join(root,'src/simulation.js'),`export function createMatch(options){return {version:options.rules,options,tick:0,limit:2,result:null,events:[],players:options.ids.map((id,slot)=>({id,slot,x:slot,z:0,hp:100,stamina:50,mode:'ready'}))};}export function bot(){return {act:'kick'};}export function step(m){m.tick++;if(m.tick===2)m.result={winner:0,tick:2,method:'fixture'};}`);
  // Run the genuine exporter, then emulate a hidden tracked mutation after its final checkout check.
  writeFileSync(join(root,'tools/refinement-proxy-export.mjs'),`import {spawnSync,execFileSync} from 'node:child_process';import {appendFileSync} from 'node:fs';
${requireIsolatedEnv?"if(process.env.NODE_OPTIONS!==undefined||process.env.NODE_PATH!==undefined||process.env.FRWF_FIXTURE_AMBIENT_SENTINEL!==undefined||process.env.LANG!=='C'||process.env.TZ!=='UTC')process.exit(23);":""}
const child=spawnSync(process.execPath,['tools/fixture-export.mjs',...process.argv.slice(2)],{stdio:'inherit'});
if(child.status!==0)process.exit(child.status??1);
${mutateAfterExport?"execFileSync('git',['update-index','--assume-unchanged','src/simulation.js']);appendFileSync('src/simulation.js','\\n// hidden fixture mutation\\n');":""}`);
  const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim();
  git('init','-q');git('config','user.name','test');git('config','user.email','test@example.invalid');git('add','.');git('commit','-qm','fixture');
  const ledger=new ProxyDispatch(join(dir,'ledger.sqlite'));t.after(()=>ledger.close());
  const p=createProxyPlan({...config,revision:git('rev-parse','HEAD')}),id=ledger.register(p);
  return {dir,root,out,git,ledger,id,options:{ledger,id,root,outputDir:out,timeoutMs:10000}};
}
for(const flag of ['assume-unchanged','skip-worktree'])test(`legacy dispatcher rejects ${flag} hidden tracked changes before consuming a lease`,t=>{
  const f=identityFixture(t),file=join(f.root,'src/simulation.js'),original=readFileSync(file);
  f.git('update-index','--'+flag,'src/simulation.js');writeFileSync(file,Buffer.concat([original,Buffer.from('\n// hidden fixture mutation\n')]));
  assert.equal(f.git('status','--porcelain=v1'),'');
  assert.throws(()=>dispatchNext(f.options),/Exact clean/);
  assert.equal(f.ledger.db.prepare('SELECT count(*) AS n FROM attempts').get().n,0);
  assert.equal(f.ledger.status(f.id).counts.pending,3);
  writeFileSync(file,original);f.git('update-index','--no-'+flag,'src/simulation.js');
  assert.equal(dispatchNext(f.options).status,'passed');
});
test('legacy dispatcher refuses settlement when a successful exporter is followed by hidden source mutation',t=>{
  const f=identityFixture(t,{mutateAfterExport:true});
  const result=dispatchNext(f.options),receipt=JSON.parse(readFileSync(result.receipt,'utf8'));
  assert.equal(f.git('status','--porcelain=v1'),'');assert.equal(receipt.exitCode,0);
  assert.equal(result.status,'failed');assert.equal(receipt.artifact,false);assert.match(receipt.problem,/Source identity changed/);
  assert.equal(f.ledger.status(f.id).counts.passed,0);
  assert.equal(f.ledger.db.prepare('SELECT outcome FROM attempts').get().outcome,'failed');
});

// Local evidence paths must fail closed before consuming a lease or writing a shard.
for (const kind of ['public-root','symlink-root','symlink-plan','public-plan','symlink-shard','public-shard','blocked-shard','later-shard']) test(`legacy dispatch refuses ${kind} evidence paths before claiming`, t=>{
  const f=identityFixture(t), plan=join(f.out,f.id), shard=join(plan,'0'), diverted=join(f.dir,'diverted');
  mkdirSync(diverted,{mode:0o700});
  let options=f.options;
  if(kind==='public-root')chmodSync(f.out,0o755);
  if(kind==='symlink-root'){const alias=join(f.dir,'alias');symlinkSync(f.out,alias,'dir');options={...options,outputDir:alias};}
  if(kind==='symlink-plan')symlinkSync(diverted,plan,'dir');
  if(kind==='public-plan'){mkdirSync(plan,{mode:0o700});chmodSync(plan,0o755);}
  if(kind.endsWith('shard')){mkdirSync(plan,{mode:0o700});
    if(kind==='symlink-shard')symlinkSync(diverted,shard,'dir');
    if(kind==='public-shard'){mkdirSync(shard,{mode:0o700});chmodSync(shard,0o755);}
    if(kind==='blocked-shard')writeFileSync(shard,'not a directory',{mode:0o600});
    if(kind==='later-shard')symlinkSync(diverted,join(plan,'8'),'dir');
  }
  assert.throws(()=>dispatchNext(options),/Private nonsymlink evidence directory required/);
  assert.equal(f.ledger.db.prepare('SELECT count(*) AS n FROM attempts').get().n,0);
  assert.equal(f.ledger.status(f.id).counts.pending,3);
});

test('legacy dispatch accepts a canonical private output directory through a parent alias',t=>{
  const f=identityFixture(t),alias=join(f.dir,'parent-alias');
  symlinkSync(f.dir,alias,'dir');
  const result=dispatchNext({...f.options,outputDir:join(alias,'evidence')});
  assert.equal(result.status,'passed');
  assert.ok(result.receipt.startsWith(f.out+'/'));
});

// Local evidence must remain private regular files both at settlement and reuse.
for(const kind of ['public','symlink','hardlink'])test(`local settlement rejects ${kind} shard evidence without consuming the lease`,t=>{
  const dir=fixture(t),l=new ProxyDispatch(join(dir,'ledger.sqlite'));t.after(()=>l.close());
  const p=createProxyPlan(config),id=l.register(p),job=l.claim(id,1),file=artifact(dir,p,job);
  let submitted=file;
  if(kind==='public')chmodSync(file,0o644);
  else{submitted=join(dir,'alias.json');(kind==='symlink'?symlinkSync:linkSync)(file,submitted);}
  assert.throws(()=>l.settle(job,{now:2,artifact:submitted,receipt:hash('unsafe artifact')}));
  assert.equal(l.status(id).counts.running,1);assert.equal(l.status(id).counts.passed,0);
  assert.equal(l.db.prepare('SELECT outcome FROM attempts WHERE token=?').get(job.token).outcome,null);
  if(kind==='public')chmodSync(file,0o600);else rmSync(submitted);
  assert(l.settle(job,{now:3,artifact:file,receipt:hash('private artifact')}));
});
for(const kind of ['public','symlink','hardlink'])test(`local assembly rechecks ${kind} shard evidence even when bytes are unchanged`,t=>{
  const dir=fixture(t),l=new ProxyDispatch(join(dir,'ledger.sqlite'));t.after(()=>l.close());
  const p=createProxyPlan(config),id=l.register(p);let first;
  for(let n=0;n<3;n++){const job=l.claim(id,n*2+1),file=artifact(dir,p,job);first??=file;assert(l.settle(job,{now:n*2+2,artifact:file,receipt:hash('receipt'+n)}));}
  const alias=join(dir,'alias.json');
  if(kind==='public')chmodSync(first,0o644);
  else if(kind==='symlink'){renameSync(first,alias);symlinkSync(alias,first);}
  else linkSync(first,alias);
  assert.throws(()=>l.assemble(id));assert(l.status(id).complete);
  if(kind==='public')chmodSync(first,0o600);
  else if(kind==='symlink'){rmSync(first);renameSync(alias,first);}
  else rmSync(alias);
  assert.equal(l.assemble(id).rows.length,48);
});

test('local late receipt remains expired after a clock rollback and restart',t=>{
  const dir=fixture(t),db=join(dir,'ledger.sqlite');let l=new ProxyDispatch(db);
  const p=createProxyPlan(config),id=l.register(p),job=l.claim(id,1),file=artifact(dir,p,job),receipt=hash('late fixture');
  try{assert.equal(l.settle(job,{now:job.leaseUntil,artifact:file,receipt}),false);}finally{l.close();}
  l=new ProxyDispatch(db);try{
    assert.throws(()=>l.settle(job,{now:job.leaseUntil-1,artifact:file,receipt}),/clock.*regressed/i);
    assert.equal(l.status(id).counts.passed,0);
    const other=l.claim(id,job.leaseUntil);assert.equal(other.start,8);
    assert.equal(l.db.prepare('SELECT outcome FROM attempts WHERE token=?').get(job.token).outcome,'expired');
    assert(l.settle(other,{now:job.leaseUntil,receipt:hash('fixture failure')}));
    const retry=l.claim(id,job.leaseUntil+100000);assert.equal(retry.start,0);assert.equal(retry.attempt,2);assert.notEqual(retry.token,job.token);
    assert(l.settle(retry,{now:job.leaseUntil+100001,artifact:artifact(dir,p,retry),receipt:hash('retry')}));
  }finally{l.close();}
});

test('local idle claims preserve a global time watermark across handles and plans',t=>{
  const dir=fixture(t),db=join(dir,'ledger.sqlite'),a=new ProxyDispatch(db);let b;
  try{const id=a.register(createProxyPlan(config)),other=a.register(createProxyPlan({...config,revision:'b'.repeat(40)})),job=a.claim(id,10);
    assert.equal(a.claim(other,100),null);b=new ProxyDispatch(db);
    assert.throws(()=>b.claim(other,99),/clock.*regressed/i);
    assert.throws(()=>b.settle(job,{now:99,receipt:hash('backdated')}),/clock.*regressed/i);
    assert.equal(b.status(id).counts.running,1);assert(b.settle(job,{now:100,receipt:hash('current')}));
    assert(b.claim(other,100));
  }finally{b?.close();a.close();}
});

test('legacy local attempt history recovers the persisted clock without resetting leases',t=>{
  const dir=fixture(t),db=join(dir,'ledger.sqlite');let l=new ProxyDispatch(db);
  const id=l.register(createProxyPlan(config)),job=l.claim(id,10);
  assert(l.settle(job,{now:30,receipt:hash('historical fixture')}));
  l.db.exec('DROP TABLE IF EXISTS local_clock');l.close();l=new ProxyDispatch(db);
  try{assert.throws(()=>l.claim(id,29),/clock.*regressed/i);assert.equal(l.claim(id,30).start,8);}
  finally{l.close();}
});

test('local settlement requires the exact original lease deadline',t=>{
  const dir=fixture(t),l=new ProxyDispatch(join(dir,'ledger.sqlite'));t.after(()=>l.close());
  const p=createProxyPlan(config),id=l.register(p),job=l.claim(id,1),file=artifact(dir,p,job),receipt=hash('fixture');
  assert.equal(l.settle({...job,leaseUntil:job.leaseUntil+1},{now:2,artifact:file,receipt}),false);
  assert.equal(l.status(id).counts.running,1);assert(l.settle(job,{now:2,artifact:file,receipt}));
});

test('legacy local exporter uses bounded environment and never executes ambient preload',t=>{
  const f=identityFixture(t,{requireIsolatedEnv:true}),preload=join(f.dir,'ambient.cjs'),marker=join(f.dir,'preload-ran');
  writeFileSync(preload,`require('node:fs').writeFileSync(${JSON.stringify(marker)},'fixture preload');process.exit(0);\n`);
  const values={NODE_OPTIONS:`--require=${preload}`,NODE_PATH:f.dir,FRWF_FIXTURE_AMBIENT_SENTINEL:'synthetic-only',LANG:'fr_FR.UTF-8',TZ:'Pacific/Honolulu'};
  const previous=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));
  let result;try{Object.assign(process.env,values);result=dispatchNext(f.options);}
  finally{for(const [key,value] of Object.entries(previous)){if(value===undefined)delete process.env[key];else process.env[key]=value;}}
  assert.equal(result.status,'passed');assert.equal(existsSync(marker),false);
  assert.equal(f.ledger.status(f.id).counts.passed,1);
  assert.equal(JSON.parse(readFileSync(result.receipt,'utf8')).promotionAuthorized,false);
});

// Receipt digests must commit to the raw subprocess output, including failures.
for(const mutateAfterExport of [false,true])test(`local dispatch binds raw evidence for ${mutateAfterExport?'failed':'passed'} attempts`,t=>{
  const f=identityFixture(t,{mutateAfterExport});
  const result=dispatchNext(f.options),bytes=readFileSync(result.receipt),receipt=JSON.parse(bytes);
  const dir=dirname(result.receipt),log=readFileSync(join(dir,'runner.log'));
  assert.ok(log.length>0);
  assert.equal(result.status,mutateAfterExport?'failed':'passed');
  assert.deepEqual(receipt.runnerLog,{sha256:hash(log),bytes:log.length});
  assert.equal(receipt.artifactSha256,mutateAfterExport?null:hash(readFileSync(join(dir,'shard.json'))));
  const attempt=f.ledger.db.prepare('SELECT outcome,receipt FROM attempts WHERE token=?').get(receipt.job.token);
  assert.equal(attempt.receipt,hash(bytes));
  assert.equal(attempt.outcome,result.status);
  if(!mutateAfterExport)assert.equal(f.ledger.db.prepare('SELECT digest FROM jobs WHERE plan=? AND start=?').get(f.id,receipt.job.start).digest,receipt.artifactSha256);
});

// A valid replacement shard must not detach the ledger digest from its dispatch receipt.
test('local dispatch refuses a different valid shard at settlement',t=>{
  const f=identityFixture(t),settle=f.ledger.settle.bind(f.ledger);let replacement,receipt;
  f.ledger.settle=(job,options)=>{
    receipt=JSON.parse(readFileSync(join(dirname(options.artifact),'receipt.json'),'utf8'));
    const p=f.ledger.getPlan(f.id);
    replacement=Buffer.from(JSON.stringify(runProxyShard(p,{start:job.start,count:job.count,execute:record})));
    assert.notEqual(hash(replacement),receipt.artifactSha256);
    writeFileSync(options.artifact,replacement);
    return settle(job,options);
  };
  assert.throws(()=>dispatchNext(f.options),/Stored artifact changed/);
  assert.equal(f.ledger.status(f.id).counts.running,1);
  assert.equal(f.ledger.status(f.id).counts.passed,0);
  assert.equal(f.ledger.db.prepare('SELECT outcome FROM attempts WHERE token=?').get(receipt.job.token).outcome,null);
});
test('local settlement can bind the expected artifact digest and recover a rejected lease',t=>{
  const dir=fixture(t),l=new ProxyDispatch(join(dir,'ledger.sqlite'));t.after(()=>l.close());
  const p=createProxyPlan(config),id=l.register(p),job=l.claim(id,1),file=artifact(dir,p,job),receipt=hash('fixture');
  const expected=hash(readFileSync(file));
  assert.throws(()=>l.settle(job,{now:2,artifact:file,receipt,expectedArtifactSha256:hash('different')}),/Stored artifact changed/);
  assert.equal(l.status(id).counts.running,1);
  assert(l.settle(job,{now:3,artifact:file,receipt,expectedArtifactSha256:expected}));
  assert.equal(l.db.prepare('SELECT digest FROM jobs WHERE plan=? AND start=?').get(id,job.start).digest,expected);
});

// A canonical plan stored under a different key is still invalid ledger evidence.
for(const action of ['status','claim','settle'])test(`dispatch rejects a substituted persisted plan before ${action}`,t=>{
  const dir=fixture(t),db=join(dir,'ledger.sqlite'),l=new ProxyDispatch(db);t.after(()=>l.close());
  const p=createProxyPlan(config),q=createProxyPlan({...config,revision:'b'.repeat(40)}),id=l.register(p);
  const job=action==='settle'?l.claim(id,1):null;
  l.db.prepare('UPDATE plans SET body=? WHERE id=?').run(JSON.stringify(q),id);
  const before=l.db.prepare('SELECT * FROM attempts ORDER BY start,attempt').all();
  const invoke=()=>action==='status'?l.status(id):action==='claim'?l.claim(id,2):l.settle(job,{now:2,receipt:hash('substituted plan')});
  assert.throws(invoke,/Persisted plan ID mismatch/);
  assert.deepEqual(l.db.prepare('SELECT * FROM attempts ORDER BY start,attempt').all(),before);
  l.db.prepare('UPDATE plans SET body=? WHERE id=?').run(JSON.stringify(p),id);
  assert.equal(l.status(id).revision,p.revision);
  if(job)assert(l.settle(job,{now:2,receipt:hash('restored plan')}));
  else assert(l.claim(id,2));
});

// Persisted job geometry must match the canonical plan, not merely its key.
for(const kind of ['count','start','missing'])test(`corrupt persisted shard ${kind} fails closed without recreating work`,t=>{
  const dir=fixture(t),l=new ProxyDispatch(join(dir,'ledger.sqlite'));t.after(()=>l.close());
  const p=createProxyPlan(config),id=l.register(p);
  if(kind==='count')l.db.prepare('UPDATE jobs SET count=1 WHERE plan=? AND start=0').run(id);
  if(kind==='start')l.db.prepare('UPDATE jobs SET start=1 WHERE plan=? AND start=0').run(id);
  if(kind==='missing')l.db.prepare('DELETE FROM jobs WHERE plan=? AND start=0').run(id);
  assert.throws(()=>l.status(id),/Persisted shard layout mismatch/);
  assert.throws(()=>l.claim(id,1),/Persisted shard layout mismatch/);
  assert.throws(()=>l.register(p),/Persisted shard layout mismatch/);
  assert.equal(l.db.prepare('SELECT count(*) AS n FROM attempts').get().n,0);
  assert.equal(l.db.prepare('SELECT count(*) AS n FROM jobs WHERE plan=?').get(id).n,kind==='missing'?2:3);
});
test('settlement refuses corrupted shard geometry and retains the original lease',t=>{
  const dir=fixture(t),l=new ProxyDispatch(join(dir,'ledger.sqlite'));t.after(()=>l.close());
  const p=createProxyPlan(config),id=l.register(p),job=l.claim(id,1),file=artifact(dir,p,job);
  l.db.prepare('UPDATE jobs SET count=1 WHERE plan=? AND start=8').run(id);
  assert.throws(()=>l.settle(job,{now:2,artifact:file,receipt:hash('layout fixture')}),/Persisted shard layout mismatch/);
  assert.equal(l.db.prepare('SELECT outcome FROM attempts WHERE token=?').get(job.token).outcome,null);
  l.db.prepare('UPDATE jobs SET count=8 WHERE plan=? AND start=8').run(id);
  assert(l.settle(job,{now:3,artifact:file,receipt:hash('restored fixture')}));
});

// A reopened scheduler must retain its bounded shared capacity contract.
for(const capacity of [0,9,1.5])test(`reopen rejects invalid persisted capacity ${capacity}`,t=>{
  const dir=fixture(t),db=join(dir,'ledger.sqlite'),l=new ProxyDispatch(db,1);
  try{l.db.prepare('UPDATE config SET capacity=? WHERE id=1').run(capacity);}finally{l.close();}
  assert.throws(()=>{const reopened=new ProxyDispatch(db);reopened.close();},/Invalid persisted dispatch capacity/);
});
test('live scheduler refuses changed shared capacity before consuming another lease',t=>{
  const dir=fixture(t),db=join(dir,'ledger.sqlite'),a=new ProxyDispatch(db,1);t.after(()=>a.close());
  const id=a.register(createProxyPlan(config)),job=a.claim(id,1);
  a.db.prepare('UPDATE config SET capacity=2 WHERE id=1').run();
  assert.throws(()=>a.claim(id,2),/Shared dispatch configuration differs/);
  assert.equal(a.db.prepare('SELECT count(*) AS n FROM attempts').get().n,1);
  a.db.prepare('UPDATE config SET capacity=1 WHERE id=1').run();
  assert.equal(a.claim(id,2),null);
  assert(a.settle(job,{now:3,receipt:hash('fixture failure')}));
  assert(a.claim(id,4));
});
test('shared capacity cannot be modified on an open dispatcher',t=>{
  const dir=fixture(t),l=new ProxyDispatch(join(dir,'ledger.sqlite'),1);t.after(()=>l.close());
  const id=l.register(createProxyPlan(config));assert(l.claim(id,1));
  assert.throws(()=>{l.capacity=8;},TypeError);
  assert.equal(l.claim(id,2),null);
});

// A provider clock is an observed watermark, not a disposable default.
function providerClockFixture(t){
  const dir=fixture(t),db=join(dir,'ledger.sqlite'),l=new ProxyDispatch(db,1,{mode:'provider'});
  const keys={provider:'fixture',commandPublicKey:generateKeyPairSync('ed25519').publicKey,receiptPublicKey:generateKeyPairSync('ed25519').publicKey};
  l.bindProviderAuthority(keys);
  const id=l.register(createProxyPlan({...config,rosterIds:Array.from({length:23},(_,i)=>`fighter_${i}`),venueIds:['a','b','c','d','e']}));
  return {db,l,id};
}
for(const seen of [-1,1.5,'invalid'])test(`provider claim refuses invalid persisted clock ${seen}`,t=>{
  const {l,id}=providerClockFixture(t);t.after(()=>l.close());
  l.db.prepare('UPDATE provider_clock SET seen_at=? WHERE id=1').run(seen);
  assert.throws(()=>l.claimProvider(id,10),/Provider scheduler clock invalid or regressed/);
  assert.equal(l.db.prepare('SELECT count(*) AS n FROM attempts').get().n,0);
  assert.equal(l.db.prepare('SELECT seen_at FROM provider_clock WHERE id=1').get().seen_at,seen);
});
test('provider reopen does not silently reset a missing observed clock',t=>{
  const {l,db,id}=providerClockFixture(t);
  try{const job=l.claimProvider(id,10);assert(job);assert.equal(l.claimProvider(id,100),null);l.db.exec('DELETE FROM provider_clock WHERE id=1');}finally{l.close();}
  assert.throws(()=>{const reopened=new ProxyDispatch(db,1,{mode:'provider'});reopened.close();},/Provider scheduler clock invalid or regressed/);
});
test('provider reopen rejects corrupt clock without consuming a lease',t=>{
  const {l,db}=providerClockFixture(t);
  try{l.db.exec('UPDATE provider_clock SET seen_at=-1 WHERE id=1');}finally{l.close();}
  assert.throws(()=>{const reopened=new ProxyDispatch(db,1,{mode:'provider'});reopened.close();},/Provider scheduler clock invalid or regressed/);
});
test('provider clock preserves valid idle observations across reopen',t=>{
  const {l,db,id}=providerClockFixture(t);
  try{assert(l.claimProvider(id,10));assert.equal(l.claimProvider(id,100),null);}finally{l.close();}
  const reopened=new ProxyDispatch(db,1,{mode:'provider'});t.after(()=>reopened.close());
  assert.throws(()=>reopened.claimProvider(id,99),/Provider scheduler clock invalid or regressed/);
  assert.equal(reopened.claimProvider(id,100),null);
});

// A running job must correspond to an intact, still-open attempt journal row.
for(const kind of ['wrong-plan','wrong-lease','terminal','missing'])test(`local settlement rejects ${kind} attempt journal`,t=>{
  const dir=fixture(t),l=new ProxyDispatch(join(dir,'ledger.sqlite'));t.after(()=>l.close());
  const p=createProxyPlan(config),id=l.register(p),job=l.claim(id,1),file=artifact(dir,p,job);
  if(kind==='wrong-plan')l.db.prepare('UPDATE attempts SET plan=? WHERE token=?').run('b'.repeat(64),job.token);
  if(kind==='wrong-lease')l.db.prepare('UPDATE attempts SET leaseUntil=leaseUntil+1 WHERE token=?').run(job.token);
  if(kind==='terminal')l.db.prepare("UPDATE attempts SET outcome='failed',endedAt=1,receipt=? WHERE token=?").run(hash('old outcome'),job.token);
  if(kind==='missing')l.db.prepare('DELETE FROM attempts WHERE token=?').run(job.token);
  const before=l.db.prepare('SELECT * FROM attempts').all();
  assert.throws(()=>l.settle(job,{now:2,artifact:file,receipt:hash('new outcome')}),/Pending attempt journal mismatch/);
  assert.deepEqual(l.db.prepare('SELECT * FROM attempts').all(),before);
  assert.equal(l.status(id).counts.running,1);
});
test('expiry cannot silently erase a running claim with no attempt journal',t=>{
  const dir=fixture(t),l=new ProxyDispatch(join(dir,'ledger.sqlite'));t.after(()=>l.close());
  const id=l.register(createProxyPlan(config)),job=l.claim(id,1);
  l.db.prepare('DELETE FROM attempts WHERE token=?').run(job.token);
  assert.throws(()=>l.claim(id,job.leaseUntil),/Pending attempt journal mismatch/);
  assert.equal(l.status(id).counts.running,1);
  assert.equal(l.db.prepare('SELECT count(*) AS n FROM attempts').get().n,0);
});
for(const kind of ['wrong-lease','terminal'])test(`provider command authorization refuses ${kind} attempt journal`,t=>{
  const {l,id}=providerClockFixture(t);t.after(()=>l.close());
  const job=l.claimProvider(id,10);
  if(kind==='wrong-lease')l.db.prepare('UPDATE attempts SET leaseUntil=leaseUntil+1 WHERE token=?').run(job.token);
  else l.db.prepare("UPDATE attempts SET outcome='failed',endedAt=10,receipt=? WHERE token=?").run(hash('old outcome'),job.token);
  assert.throws(()=>l.isCurrentProviderClaim(job,config.revision,11),/Pending attempt journal mismatch/);
  assert.equal(l.status(id).counts.running,1);
});

// Missing row in an already migrated local clock cannot be treated as a legacy schema.
for(const kind of ['missing','out-of-range'])test(`local reopen rejects ${kind} persisted clock without resetting idle observations`,t=>{
  const dir=fixture(t),db=join(dir,'ledger.sqlite'),l=new ProxyDispatch(db,1);
  try{
    const id=l.register(createProxyPlan(config));assert(l.claim(id,10));assert.equal(l.claim(id,100),null);
    if(kind==='missing')l.db.exec('DELETE FROM local_clock WHERE id=1');
    else l.db.prepare('UPDATE local_clock SET seen_at=? WHERE id=1').run(Number.MAX_SAFE_INTEGER);
  }finally{l.close();}
  assert.throws(()=>{const reopened=new ProxyDispatch(db,1);reopened.close();},/Local scheduler clock invalid or regressed/);
});
test('local clock preserves valid idle observations across reopen',t=>{
  const dir=fixture(t),db=join(dir,'ledger.sqlite'),l=new ProxyDispatch(db,1);let id;
  try{id=l.register(createProxyPlan(config));assert(l.claim(id,10));assert.equal(l.claim(id,100),null);}finally{l.close();}
  const reopened=new ProxyDispatch(db,1);t.after(()=>reopened.close());
  assert.throws(()=>reopened.claim(id,99),/Local scheduler clock invalid or regressed/);
  assert.equal(reopened.claim(id,100),null);
});

// A duplicate signed terminal receipt must not mask a divergent scheduler journal.
function terminalReceiptFixture(t,outcome='passed'){
  const dir=fixture(t),l=new ProxyDispatch(join(dir,'ledger.sqlite'),1,{mode:'provider'});t.after(()=>l.close());
  const commandKeys=generateKeyPairSync('ed25519'),receiptKeys=generateKeyPairSync('ed25519');
  const keys={provider:'fixture',commandPublicKey:commandKeys.publicKey,receiptPublicKey:receiptKeys.publicKey};
  l.bindProviderAuthority(keys);
  const p=createProxyPlan({...config,rosterIds:Array.from({length:23},(_,i)=>`fighter_${i}`),venueIds:['a','b','c','d','e']}),id=l.register(p),job=l.claimProvider(id,10);
  const file=outcome==='passed'?artifact(dir,p,job):null,digest=file?hash(readFileSync(file)):null;
  const key=hash(JSON.stringify(['frwf2.proxy-provider.v1',job.plan,job.start,job.count,job.attempt,job.token,keys.provider]));
  const payload={schema:1,kind:'frwf2.synthetic-provider-command',provider:keys.provider,revision:p.revision,job,key,maxCostMicros:0};
  const command={payload,signature:sign(null,providerCommandMessage(payload),commandKeys.privateKey).toString('base64url')};
  const result={schema:1,kind:'frwf2.synthetic-provider-receipt',key,commandSha256:hash(JSON.stringify(command)),outcome,actualMicros:0,artifactSha256:digest};
  const receipt={payload:result,signature:sign(null,providerReceiptMessage(result),receiptKeys.privateKey).toString('base64url')};
  const settle=(now=20,artifactPath=file)=>l.settleProvider(command,receipt,{...keys,now,artifact:artifactPath});
  assert.equal(settle(),true);assert.equal(settle(21),false);
  return {l,id,job,settle,file,digest};
}
for(const kind of ['status','digest','missing-end','wrong-lease'])test(`duplicate passed receipt rejects divergent ${kind}`,t=>{
  const {l,job,settle,digest}=terminalReceiptFixture(t);
  if(kind==='status')l.db.prepare("UPDATE jobs SET status='pending' WHERE plan=? AND start=?").run(job.plan,job.start);
  if(kind==='digest')l.db.prepare('UPDATE jobs SET digest=? WHERE plan=? AND start=?').run(hash('wrong'),job.plan,job.start);
  if(kind==='missing-end')l.db.prepare('UPDATE attempts SET endedAt=NULL WHERE token=?').run(job.token);
  if(kind==='wrong-lease')l.db.prepare('UPDATE attempts SET claimedAt=11 WHERE token=?').run(job.token);
  assert.throws(()=>settle(22),/Terminal provider (attempt|job) mismatch/);
  assert.equal(l.db.prepare('SELECT seen_at FROM provider_clock WHERE id=1').get().seen_at,21);
  if(kind==='status')l.db.prepare("UPDATE jobs SET status='passed' WHERE plan=? AND start=?").run(job.plan,job.start);
  if(kind==='digest')l.db.prepare('UPDATE jobs SET digest=? WHERE plan=? AND start=?').run(digest,job.plan,job.start);
  if(kind==='missing-end')l.db.prepare('UPDATE attempts SET endedAt=20 WHERE token=?').run(job.token);
  if(kind==='wrong-lease')l.db.prepare('UPDATE attempts SET claimedAt=10 WHERE token=?').run(job.token);
  assert.equal(settle(22),false);
});
test('duplicate failed receipt rejects a divergent retry deadline',t=>{
  const {l,job,settle}=terminalReceiptFixture(t,'failed');
  l.db.prepare('UPDATE jobs SET nextAt=0 WHERE plan=? AND start=?').run(job.plan,job.start);
  assert.throws(()=>settle(22),/Terminal provider job mismatch/);
  assert.equal(l.db.prepare('SELECT seen_at FROM provider_clock WHERE id=1').get().seen_at,21);
});
test('duplicate historical failure remains idempotent after a legitimate retry',t=>{
  const {l,id,job,settle}=terminalReceiptFixture(t,'failed');
  const retry=l.claimProvider(id,60021);assert.equal(retry.start,job.start);assert.equal(retry.attempt,2);
  assert.equal(settle(60022),false);assert(l.isCurrentProviderClaim(retry,config.revision,60022));
});
test('duplicate passed receipt cannot conceal a missing stored artifact behind a valid copy',t=>{
  const {l,job,settle,file}=terminalReceiptFixture(t),copy=file+'.copy';
  writeFileSync(copy,readFileSync(file),{mode:0o600,flag:'wx'});
  assert.equal(settle(22,copy),false);
  assert.equal(l.db.prepare('SELECT artifact FROM jobs WHERE plan=? AND start=?').get(job.plan,job.start).artifact,file);
  rmSync(file);assert.throws(()=>settle(23,copy),/ENOENT/);
  assert.equal(l.db.prepare('SELECT seen_at FROM provider_clock WHERE id=1').get().seen_at,22);
});

// Completed shard counts and assembly must agree with the terminal attempt journal.
for(const kind of ['missing','outcome','receipt','future-end','lease','local-expiry','later-attempt'])test(`completed local shard refuses ${kind} journal divergence`,t=>{
  const dir=fixture(t),l=new ProxyDispatch(join(dir,'ledger.sqlite'));t.after(()=>l.close());
  const p=createProxyPlan(config),id=l.register(p);let first;
  for(let n=0;n<3;n++){const job=l.claim(id,n*2+1);first??=job;assert(l.settle(job,{now:n*2+2,artifact:artifact(dir,p,job),receipt:hash('receipt'+n)}));}
  assert.equal(l.assemble(id).rows.length,48);
  if(kind==='missing')l.db.prepare('DELETE FROM attempts WHERE token=?').run(first.token);
  if(kind==='outcome')l.db.prepare("UPDATE attempts SET outcome='failed' WHERE token=?").run(first.token);
  if(kind==='receipt')l.db.prepare('UPDATE attempts SET receipt=NULL WHERE token=?').run(first.token);
  if(kind==='future-end')l.db.prepare('UPDATE attempts SET endedAt=7 WHERE token=?').run(first.token);
  if(kind==='lease')l.db.prepare('UPDATE attempts SET leaseUntil=leaseUntil+1 WHERE token=?').run(first.token);
  if(kind==='local-expiry'){l.db.prepare('UPDATE attempts SET endedAt=leaseUntil WHERE token=?').run(first.token);l.db.prepare('UPDATE local_clock SET seen_at=?').run(first.leaseUntil);}
  if(kind==='later-attempt')l.db.prepare('INSERT INTO attempts(plan,start,attempt,token,claimedAt,leaseUntil) VALUES(?,?,?,?,?,?)').run(id,first.start,2,'later-fixture',7,1800007);
  const before=l.db.prepare('SELECT * FROM attempts ORDER BY start,attempt').all(),clock=l.db.prepare('SELECT seen_at FROM local_clock').get();
  assert.throws(()=>l.status(id),/Completed shard journal mismatch/);
  assert.throws(()=>l.assemble(id),/Completed shard journal mismatch/);
  assert.deepEqual(l.db.prepare('SELECT * FROM attempts ORDER BY start,attempt').all(),before);
  assert.deepEqual(l.db.prepare('SELECT seen_at FROM local_clock').get(),clock);
});
test('provider status rejects a missing successful attempt journal without altering the clock',t=>{
  const {l,id,job}=terminalReceiptFixture(t);
  assert.equal(l.status(id).counts.passed,1);
  l.db.prepare('DELETE FROM attempts WHERE token=?').run(job.token);
  assert.throws(()=>l.status(id),/Completed shard journal mismatch/);
  assert.equal(l.db.prepare('SELECT seen_at FROM provider_clock WHERE id=1').get().seen_at,21);
});
test('completed local shards retain legitimate retry history during assembly',t=>{
  const dir=fixture(t),l=new ProxyDispatch(join(dir,'ledger.sqlite'));t.after(()=>l.close());
  const p=createProxyPlan(config),id=l.register(p),first=l.claim(id,1);
  assert(l.settle(first,{now:2,receipt:hash('failed')}));
  for(let n=0;n<3;n++){const job=l.claim(id,60002+n*2);assert(job);if(n===0){assert.equal(job.start,first.start);assert.equal(job.attempt,2);}assert(l.settle(job,{now:60003+n*2,artifact:artifact(dir,p,job),receipt:hash('passed'+n)}));}
  assert.equal(l.status(id).complete,true);assert.equal(l.assemble(id).rows.length,48);
});

// A pending job may be retried only from its intact, bounded failure history.
for(const mode of ['local','provider'])test(`${mode} claim refuses a completed shard reverted to pending`,t=>{
  let l,id,job;
  if(mode==='provider')({l,id,job}=terminalReceiptFixture(t));
  else{
    const dir=fixture(t);l=new ProxyDispatch(join(dir,'ledger.sqlite'));t.after(()=>l.close());
    const p=createProxyPlan(config);id=l.register(p);job=l.claim(id,10);
    assert(l.settle(job,{now:20,artifact:artifact(dir,p,job),receipt:hash('passed')}));
  }
  l.db.prepare("UPDATE jobs SET status='pending',artifact=NULL,digest=NULL WHERE plan=? AND start=?").run(id,job.start);
  const table=mode==='provider'?'provider_clock':'local_clock';
  const before=l.db.prepare('SELECT * FROM attempts ORDER BY start,attempt').all(),clock=l.db.prepare(`SELECT seen_at FROM ${table}`).get();
  assert.throws(()=>mode==='provider'?l.claimProvider(id,22):l.claim(id,22),/Retryable shard journal mismatch/);
  assert.deepEqual(l.db.prepare('SELECT * FROM attempts ORDER BY start,attempt').all(),before);
  assert.deepEqual(l.db.prepare(`SELECT seen_at FROM ${table}`).get(),clock);
});
for(const kind of ['missing','early-retry','orphan','exhausted'])test(`pending local claim refuses ${kind} retry history`,t=>{
  const dir=fixture(t),l=new ProxyDispatch(join(dir,'ledger.sqlite'));t.after(()=>l.close());
  const id=l.register(createProxyPlan(config));let job;
  if(kind==='orphan')l.db.prepare('INSERT INTO attempts(plan,start,attempt,token,claimedAt,leaseUntil) VALUES(?,?,?,?,?,?)').run(id,0,2,'orphan-fixture',10,1800010);
  else{
    job=l.claim(id,10);assert(l.settle(job,{now:20,receipt:hash('failed')}));
    if(kind==='missing')l.db.prepare('DELETE FROM attempts WHERE token=?').run(job.token);
    if(kind==='early-retry')l.db.prepare('UPDATE jobs SET nextAt=21 WHERE plan=? AND start=?').run(id,job.start);
    if(kind==='exhausted')l.db.prepare('UPDATE jobs SET attempt=3 WHERE plan=? AND start=?').run(id,job.start);
  }
  const before=l.db.prepare('SELECT * FROM attempts ORDER BY start,attempt').all(),clock=l.db.prepare('SELECT seen_at FROM local_clock').get();
  assert.throws(()=>l.claim(id,kind==='early-retry'?21:60021),/Retryable shard journal mismatch/);
  assert.deepEqual(l.db.prepare('SELECT * FROM attempts ORDER BY start,attempt').all(),before);
  assert.deepEqual(l.db.prepare('SELECT seen_at FROM local_clock').get(),clock);
});
test('provider not-submitted receipt retains a legitimate zero-cost retry',t=>{
  const {l,id,job}=terminalReceiptFixture(t,'not-submitted');
  const retry=l.claimProvider(id,60021);assert.equal(retry.start,job.start);assert.equal(retry.attempt,2);
  assert(l.isCurrentProviderClaim(retry,config.revision,60022));
});
