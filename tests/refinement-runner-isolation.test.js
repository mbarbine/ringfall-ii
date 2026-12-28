// tests/refinement-runner-isolation.test.js — Exercise native baseline runner private path boundaries with real Git and SQLite.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RefinementLedger } from '../tools/refinement-ledger.mjs';
import { createCycle, claimJobs, settleJob } from '../tools/refinement-schedule.mjs';
import { runNext } from '../tools/refinement-runner.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
function fixture(t, harness = "console.log('controlled baseline fixture');\n") {
  const base = mkdtempSync(join(tmpdir(), 'frwf-runner-isolation-'));
  t.after(() => rmSync(base, {recursive:true, force:true}));
  const root = join(base, 'repo'), db = join(base, 'ledger.sqlite'), outputDir = join(base, 'evidence');
  mkdirSync(join(root, 'tools'), {recursive:true});
  mkdirSync(join(root, 'ignored'), {mode:0o700});
  writeFileSync(join(root, '.gitignore'), 'ignored/\n.frwf-checkout.lock/\n');
  writeFileSync(join(root, 'tools/balance-harness.mjs'), harness);
  const git = (...args) => execFileSync('git', ['-C', root, ...args], {encoding:'utf8', stdio:['ignore','pipe','pipe']}).trim();
  git('init', '-q'); git('add', '.'); git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','fixture');
  const revision = git('rev-parse','HEAD');
  const report = {schema:1,revision,holdoutUsedForTuning:false,promotionAuthorized:false};
  const schedule = createCycle({revision,datasetSha256:hash('synthetic fixture'),scheduledAt:0});
  const [job] = claimJobs(schedule,0,['fixture-analysis']);
  assert.equal(settleJob(schedule,{id:job.id,token:job.token,now:0,outcome:'pass',receiptSha256:hash(JSON.stringify(report))}),true);
  const ledger = new RefinementLedger(db);
  ledger.register({schema:1,datasetSha256:schedule.datasetSha256,report,schedule,startedAt:0,finishedAt:0,promotionAuthorized:false});
  ledger.close();
  const options = {root,db,outputDir,cycle:schedule.id,timeoutMs:5000};
  const attempts = () => {const l=new RefinementLedger(db);try{return l.get(schedule.id).jobs['baseline-balance'].attempts;}finally{l.close();}};
  return {base,root,db,outputDir,options,attempts,git};
}

test('private external output works with an initially missing nested directory', async t => {
  const f=fixture(t), outputDir=join(f.outputDir,'nested');
  const result=await runNext({...f.options,outputDir});
  assert.equal(result.status,'pass');
  const receipt=JSON.parse(readFileSync(result.receipt,'utf8'));
  assert.equal(receipt.stdout.sha256,hash('controlled baseline fixture\n'));
  assert.equal(receipt.promotionAuthorized,false);
  assert.equal(f.attempts(),1);
});

test('symlinked output ancestor into ignored checkout files is rejected before claiming a job', async t => {
  const f=fixture(t), alias=join(f.base,'alias');
  symlinkSync(join(f.root,'ignored'),alias,'dir');
  await assert.rejects(runNext({...f.options,outputDir:join(alias,'nested')}),/outside checkout|private/i);
  assert.equal(f.attempts(),0);
  assert.equal(existsSync(join(f.root,'ignored','nested')),false);
});

test('pre-existing cycle directory symlink cannot redirect logs into checkout', async t => {
  const f=fixture(t);mkdirSync(f.outputDir,{mode:0o700});
  symlinkSync(join(f.root,'ignored'),join(f.outputDir,hash(f.options.cycle)),'dir');
  await assert.rejects(runNext(f.options),/outside checkout|private/i);
  assert.equal(f.attempts(),0);
});

test('symlinked database leaf is rejected without claiming work', async t => {
  const f=fixture(t), alias=join(f.base,'alias.sqlite');
  symlinkSync(f.db,alias);
  await assert.rejects(runNext({...f.options,db:alias}),/private/i);
  assert.equal(f.attempts(),0);
});

test('hardlinked database is rejected without claiming work', async t => {
  const f=fixture(t), alias=join(f.base,'alias.sqlite');
  linkSync(f.db,alias);
  await assert.rejects(runNext({...f.options,db:alias}),/private/i);
  // Remove only the test-created alias before reopening the protected ledger.
  rmSync(alias);
  assert.equal(f.attempts(),0);
});

test('existing publicly readable output root is rejected before claiming a job', async t => {
  const f=fixture(t);mkdirSync(f.outputDir,{mode:0o700});chmodSync(f.outputDir,0o755);
  await assert.rejects(runNext(f.options),/private/i);
  assert.equal(f.attempts(),0);
});


test('database reached through a directory alias into the checkout is rejected before opening', async t => {
  const f=fixture(t), alias=join(f.base,'alias'), moved=join(f.root,'ignored','ledger.sqlite');
  renameSync(f.db,moved);symlinkSync(join(f.root,'ignored'),alias,'dir');
  await assert.rejects(runNext({...f.options,db:join(alias,'ledger.sqlite')}),/outside checkout|private/i);
  const ledger=new RefinementLedger(moved);try{assert.equal(ledger.get(f.options.cycle).jobs['baseline-balance'].attempts,0);}finally{ledger.close();}
});

for (const flag of ['--assume-unchanged', '--skip-worktree']) {
  test(`hidden tracked changes (${flag}) cannot claim a native baseline lease`, async t => {
    const f=fixture(t), path='tools/balance-harness.mjs';
    f.git('update-index',flag,path);
    writeFileSync(join(f.root,path),"console.log('untrusted hidden fixture');\n");
    assert.equal(f.git('status','--porcelain=v1','--untracked-files=all'),'');
    await assert.rejects(runNext(f.options),/dirty\/mismatched checkout/i);
    assert.equal(f.attempts(),0);
    assert.equal(existsSync(f.outputDir),false);
    assert.equal(existsSync(join(f.root,'.frwf-checkout.lock')),false);
  });
}

test('index flag introduced by the child prevents a successful baseline receipt', async t => {
  const f=fixture(t, `import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
execFileSync('git',['update-index','--assume-unchanged','tools/balance-harness.mjs']);
appendFileSync('tools/balance-harness.mjs','// mutated fixture\\n');
console.log('controlled exit zero');
`);
  const result=await runNext(f.options);
  const receipt=JSON.parse(readFileSync(result.receipt,'utf8'));
  assert.equal(receipt.exitCode,0);
  assert.equal(receipt.identityPreserved,false);
  assert.equal(receipt.outcome,'fail');
  assert.equal(result.status,'fail');
  assert.equal(f.attempts(),1);
  assert.equal(receipt.promotionAuthorized,false);
});

test('replacement commit cannot masquerade as the pinned baseline revision', async t => {
  const f=fixture(t),original=f.git('rev-parse','HEAD');
  writeFileSync(join(f.root,'tools/balance-harness.mjs'),"console.log('replacement fixture');\n");
  f.git('add','.');f.git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','replacement');
  const replacement=f.git('rev-parse','HEAD');
  f.git('replace',original,replacement);f.git('reset','--hard',original);
  assert.equal(f.git('rev-parse','HEAD'),original);
  assert.equal(f.git('status','--porcelain=v1'),'');
  assert.equal(f.git('--no-replace-objects','status','--porcelain=v1'),'M  tools/balance-harness.mjs');
  await assert.rejects(runNext(f.options),/dirty\/mismatched checkout/i);
  assert.equal(f.attempts(),0);assert.equal(existsSync(f.outputDir),false);
});

test('replacement refs introduced by a child invalidate its successful baseline receipt', async t => {
  const f=fixture(t, `import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const original=git('rev-parse','HEAD');
appendFileSync('tools/balance-harness.mjs','// replacement fixture\\n');
git('add','.');git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','replacement');
const replacement=git('rev-parse','HEAD');git('replace',original,replacement);git('reset','--hard',original);
console.log('controlled exit zero');
`);
  const result=await runNext(f.options);
  const receipt=JSON.parse(readFileSync(result.receipt,'utf8'));
  assert.equal(f.git('status','--porcelain=v1'),'');assert.equal(receipt.exitCode,0);
  assert.equal(receipt.identityPreserved,false);assert.equal(result.status,'fail');
  assert.equal(receipt.outcome,'fail');assert.equal(receipt.promotionAuthorized,false);
});

test('replacement refs cannot remain active even when original tree is unchanged',async t=>{
  const f=fixture(t),original=f.git('rev-parse','HEAD');
  f.git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','--allow-empty','-qm','same tree replacement');
  const replacement=f.git('rev-parse','HEAD');f.git('replace',original,replacement);f.git('reset','--hard',original);
  assert.equal(f.git('--no-replace-objects','status','--porcelain=v1'),'');
  await assert.rejects(runNext(f.options),/dirty\/mismatched checkout/i);
  assert.equal(f.attempts(),0);
});

function maskHarness(f){
  // Git's clean view is deliberately identical to the pinned blob even if the executed bytes differ.
  f.git('config','filter.fixture-mask.clean','git show HEAD:tools/balance-harness.mjs');
  writeFileSync(join(f.root,'.git/info/attributes'),'tools/balance-harness.mjs filter=fixture-mask\n');
}

test('tracked native source masked by a Git clean filter cannot claim a baseline lease',async t=>{
  const f=fixture(t);maskHarness(f);
  writeFileSync(join(f.root,'tools/balance-harness.mjs'),"console.log('untrusted! baseline fixture');\n");
  assert.equal(f.git('status','--porcelain=v1','--untracked-files=all'),'');
  await assert.rejects(runNext(f.options),/dirty\/mismatched checkout/i);
  assert.equal(f.attempts(),0);assert.equal(existsSync(f.outputDir),false);
});

test('filter configuration alone permits an exact-byte native fixture',async t=>{
  const f=fixture(t);maskHarness(f);
  const result=await runNext(f.options);assert.equal(result.status,'pass');
  assert.equal(f.attempts(),1);
});

test('filter-hidden source mutation by child cannot produce a passing baseline receipt',async t=>{
  const f=fixture(t, `// expected source identity
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
execFileSync('git',['config','filter.fixture-mask.clean','git show HEAD:tools/balance-harness.mjs']);
writeFileSync('.git/info/attributes','tools/balance-harness.mjs filter=fixture-mask\\n');
const path='tools/balance-harness.mjs';
writeFileSync(path,readFileSync(path,'utf8').replace('expected source identity','modified source identity'));
console.log('controlled exit zero');
`);
  const result=await runNext(f.options),receipt=JSON.parse(readFileSync(result.receipt,'utf8'));
  assert.equal(f.git('status','--porcelain=v1'),'');assert.equal(receipt.exitCode,0);
  assert.equal(receipt.identityPreserved,false);assert.equal(result.status,'fail');
  assert.equal(receipt.promotionAuthorized,false);assert.equal(f.attempts(),1);
});

// The parent is already running when these synthetic ambient values are set.
// Restore them even if a fixture assertion or subprocess fails.
async function withAmbientNodeEnv(values,fn){
  const previous=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));
  try{Object.assign(process.env,values);return await fn();}
  finally{for(const [key,value] of Object.entries(previous)){if(value===undefined)delete process.env[key];else process.env[key]=value;}}
}

test('native baseline must execute the pinned failing harness despite ambient Node preload',async t=>{
  const f=fixture(t,"console.error('pinned harness failed');process.exitCode=7;\n");
  const preload=join(f.base,'ambient.cjs'),marker=join(f.base,'preload-ran');
  writeFileSync(preload,`require('node:fs').writeFileSync(${JSON.stringify(marker)},'fixture preload');process.exit(0);\n`);
  const result=await withAmbientNodeEnv({NODE_OPTIONS:`--require=${preload}`},()=>runNext(f.options));
  const receipt=JSON.parse(readFileSync(result.receipt,'utf8'));
  assert.equal(result.status,'fail');assert.equal(receipt.exitCode,7);
  assert.equal(receipt.stderr.sha256,hash('pinned harness failed\n'));
  assert.equal(existsSync(marker),false);assert.equal(receipt.identityPreserved,true);
  assert.equal(receipt.promotionAuthorized,false);
});

test('native baseline child uses the bounded provider-compatible environment',async t=>{
  const f=fixture(t,`import assert from 'node:assert/strict';
assert.equal(process.env.NODE_OPTIONS,undefined);
assert.equal(process.env.NODE_PATH,undefined);
assert.equal(process.env.FRWF_FIXTURE_AMBIENT_SENTINEL,undefined);
assert.equal(process.env.FRWF_DEPLOY_LOCK,'held');
assert.equal(process.env.LANG,'C');assert.equal(process.env.TZ,'UTC');
console.log('environment isolated');
`);
  const result=await withAmbientNodeEnv({NODE_OPTIONS:'--no-warnings',NODE_PATH:f.base,FRWF_FIXTURE_AMBIENT_SENTINEL:'synthetic-only',LANG:'fr_FR.UTF-8',TZ:'Pacific/Honolulu'},()=>runNext(f.options));
  const receipt=JSON.parse(readFileSync(result.receipt,'utf8'));
  assert.equal(result.status,'pass');assert.equal(receipt.stdout.sha256,hash('environment isolated\n'));
  assert.equal(receipt.promotionAuthorized,false);
});

test('postflight Git inspection failure is retained as a failed baseline receipt', async t => {
  const f=fixture(t, `import { execFileSync } from 'node:child_process';
execFileSync('git',['config','core.bare','true']);
console.log('controlled exit zero');
`);
  const result=await runNext(f.options);
  assert.equal(result.status,'fail');
  const receipt=JSON.parse(readFileSync(result.receipt,'utf8'));
  assert.equal(receipt.exitCode,0);
  assert.equal(receipt.identityPreserved,false);
  assert.equal(receipt.identityInspectionFailed,true);
  assert.equal(receipt.outcome,'fail');
  assert.equal(receipt.promotionAuthorized,false);
  const ledger=new RefinementLedger(f.db);
  try {
    const job=ledger.get(f.options.cycle).jobs['baseline-balance'];
    assert.equal(job.attempts,1);
    assert.equal(job.status,'pending');
    assert.equal(job.token,null);
    assert.equal(job.history.at(-1).outcome,'fail');
    assert.equal(job.receipt,hash(readFileSync(result.receipt)));
  } finally {ledger.close();}
  assert.equal(existsSync(join(f.root,'.frwf-checkout.lock')),false);
});

// Parent Git provenance and the bounded evaluation child must see the same refs.
test('ambient replacement-ref namespace cannot hide active replacement refs before a claim',async t=>{
  const f=fixture(t),original=f.git('rev-parse','HEAD');
  f.git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','--allow-empty','-qm','same tree replacement');
  const replacement=f.git('rev-parse','HEAD');
  f.git('replace',original,replacement);f.git('reset','--hard',original);
  assert.equal(f.git('replace','-l'),original);
  await withAmbientNodeEnv({GIT_REPLACE_REF_BASE:'refs/fixture-hidden/'},async()=>{
    assert.equal(f.git('--no-replace-objects','replace','-l'),'');
    await assert.rejects(runNext(f.options),/dirty\/mismatched checkout/i);
  });
  assert.equal(f.attempts(),0);assert.equal(existsSync(f.outputDir),false);
});

test('ambient replacement-ref namespace cannot conceal child-created refs in postflight',async t=>{
  const f=fixture(t,`import { execFileSync } from 'node:child_process';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const original=git('rev-parse','HEAD');
git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','--allow-empty','-qm','same tree replacement');
const replacement=git('rev-parse','HEAD');git('replace',original,replacement);git('reset','--hard',original);
console.log('controlled exit zero');
`);
  const result=await withAmbientNodeEnv({GIT_REPLACE_REF_BASE:'refs/fixture-hidden/'},()=>runNext(f.options));
  const receipt=JSON.parse(readFileSync(result.receipt,'utf8'));
  assert.equal(f.git('replace','-l'),f.git('rev-parse','HEAD'));
  assert.equal(receipt.exitCode,0);assert.equal(receipt.identityPreserved,false);
  assert.equal(receipt.identityInspectionFailed,false);assert.equal(result.status,'fail');
  assert.equal(receipt.promotionAuthorized,false);
});

test('ambient Git config override cannot break otherwise exact native preflight',async t=>{
  const f=fixture(t);
  const result=await withAmbientNodeEnv({GIT_CONFIG_COUNT:'1',GIT_CONFIG_KEY_0:'core.bare',GIT_CONFIG_VALUE_0:'true'},()=>runNext(f.options));
  const receipt=JSON.parse(readFileSync(result.receipt,'utf8'));
  assert.equal(result.status,'pass');assert.equal(receipt.identityPreserved,true);
  assert.equal(f.attempts(),1);assert.equal(receipt.promotionAuthorized,false);
});

for (const [name,mutation] of [
  ['replaced pathname',"renameSync(log,log+'.original');writeFileSync(log,'replacement fixture\\n',{mode:0o600});"],
  ['public permissions',"chmodSync(log,0o644);"],
  ['additional hard link',"linkSync(log,log+'.alias');"],
]) {
  test(`native baseline cannot pass with ${name} on stdout`,async t=>{
    const f=fixture(t,`import { readdirSync, renameSync, writeFileSync, chmodSync, linkSync } from 'node:fs';
import { join } from 'node:path';
const output='../evidence',cycle=join(output,readdirSync(output)[0]);
const dir=join(cycle,readdirSync(cycle)[0]),log=join(dir,'stdout.log');
console.log('actual fixture');
${mutation}
`);
    const result=await runNext(f.options),receipt=JSON.parse(readFileSync(result.receipt,'utf8'));
    assert.equal(receipt.exitCode,0);assert.equal(receipt.identityPreserved,true);
    assert.equal(result.status,'fail');assert.equal(receipt.stdout,null);
    assert.equal(receipt.logIntegrityPreserved,false);assert.equal(receipt.stderr.sha256,hash(''));
    const ledger=new RefinementLedger(f.db);
    try{const job=ledger.get(f.options.cycle).jobs['baseline-balance'];assert.equal(job.history.at(-1).outcome,'fail');assert.equal(job.receipt,hash(readFileSync(result.receipt)));}finally{ledger.close();}
  });
}

// A published receipt must bind the actual computed outcome, not a later replacement.
for (const [name,mutate] of [
  ['different private bytes', file=>writeFileSync(file,'{"outcome":"pass","fixture":"substitution"}\n',{mode:0o600})],
  ['public permissions', file=>chmodSync(file,0o644)],
  ['additional hard link', file=>linkSync(file,file+'.alias')],
  ['symlink replacement', file=>{renameSync(file,file+'.original');symlinkSync(file+'.original',file);}],
]) {
  test(`native receipt publication rejects ${name} before settling`,async t=>{
    const f=fixture(t);
    const {default:fsPromises}=await import('node:fs/promises');
    const {syncBuiltinESMExports}=await import('node:module');
    const original=fsPromises.writeFile;
    fsPromises.writeFile=async(file,...args)=>{
      await original(file,...args);
      if(typeof file==='string'&&file.endsWith('/receipt.json'))mutate(file);
    };
    syncBuiltinESMExports();
    try { await assert.rejects(runNext(f.options),/receipt|private baseline log|ELOOP/i); }
    finally { fsPromises.writeFile=original;syncBuiltinESMExports(); }
    const ledger=new RefinementLedger(f.db);
    try {
      const job=ledger.get(f.options.cycle).jobs['baseline-balance'];
      assert.equal(job.status,'running');assert.equal(job.attempts,1);
      assert.equal(job.receipt,null);assert.equal(job.history.at(-1).outcome,null);
      assert.equal(ledger.get(f.options.cycle).promotionAuthorized,false);
    } finally {ledger.close();}
    assert.equal(existsSync(join(f.root,'.frwf-checkout.lock')),false);
  });
}

// Recheck the original log descriptors after the receipt publication await.
for (const [name,mutate] of [
  ['stdout same-length replacement', (dir)=>writeFileSync(join(dir,'stdout.log'),'X'.repeat(readFileSync(join(dir,'stdout.log')).length))],
  ['stderr permission change', (dir)=>chmodSync(join(dir,'stderr.log'),0o644)],
  ['stdout pathname replacement with identical bytes', (dir)=>{const file=join(dir,'stdout.log'),bytes=readFileSync(file);renameSync(file,file+'.original');writeFileSync(file,bytes,{mode:0o600});}],
]) {
  test(`native settlement rejects late ${name}`,async t=>{
    const f=fixture(t);
    const {default:fsPromises}=await import('node:fs/promises');
    const {syncBuiltinESMExports}=await import('node:module');
    const {dirname}=await import('node:path');
    const original=fsPromises.writeFile;
    fsPromises.writeFile=async(file,...args)=>{
      await original(file,...args);
      if(typeof file==='string'&&file.endsWith('/receipt.json'))mutate(dirname(file));
    };
    syncBuiltinESMExports();
    try {await assert.rejects(runNext(f.options),/baseline log/i);}
    finally{fsPromises.writeFile=original;syncBuiltinESMExports();}
    const ledger=new RefinementLedger(f.db);
    try{const job=ledger.get(f.options.cycle).jobs['baseline-balance'];assert.equal(job.status,'running');assert.equal(job.receipt,null);assert.equal(job.history.at(-1).outcome,null);}finally{ledger.close();}
    assert.equal(existsSync(join(f.root,'.frwf-checkout.lock')),false);
  });
}
