// tests/deployment-stage.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {copyFileSync, mkdirSync, mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync, readdirSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

const script=fileURLToPath(new URL('../cloudflare-deploy.sh',import.meta.url));
const phases=['runtime','install','art','archive','acceptance','build','rooms','assets','inventory','upload','confirm'];
const token='fixture-deploy-secret';
const stub=`#!${process.execPath}\n`+String.raw`
const {appendFileSync,mkdirSync,writeFileSync,existsSync}=require('node:fs');
const {basename,dirname,join}=require('node:path');
const name=basename(process.argv[1]),a=process.argv.slice(2);
if(name==='git'||a[0]==='--version'||a[0]==='-p'){
  const probe=name==='git'?'revision':a[0]==='-p'?(a[1].includes('vite/')?'vite':'wrangler'):name;
  appendFileSync(process.env.PROBES,JSON.stringify({probe,credentials:['CLOUDFLARE_API_TOKEN','CLOUDFLARE_ACCOUNT_ID','CLOUDFLARE_API_KEY','CLOUDFLARE_EMAIL'].filter(key=>!!process.env[key])})+'\n');
  if(process.env.PROBE_FAIL==='1'){console.error('fixture-deploy-secret');process.exit(19);}
  if(process.env.PROBE_UNSAFE==='1'){console.log('fixture-deploy-secret');console.error('fixture-deploy-secret');process.exit(0);}
  console.log(({revision:'0123456789abcdef0123456789abcdef01234567',node:'v24.11.1',npm:'11.6.2',vite:'7.2.0',wrangler:'4.50.0'})[probe]);
  process.exit(0);
}
const phase=name==='wrangler'?'upload':name==='npm'?(a[0]==='ci'?'install':a[0]==='test'?'acceptance':({'verify:art':'art','verify:archive':'archive','build':'build'})[a[1]]):a[0]==='-e'?'runtime':a[0]==='--input-type=module'?'inventory':a[0]==='tests/rooms.integration.mjs'?'rooms':'confirm';
appendFileSync(process.env.EVENTS,JSON.stringify({phase,token:!!process.env.CLOUDFLARE_API_TOKEN,lock:existsSync('.frwf-checkout.lock'),suiteLock:process.env.FRWF_DEPLOY_LOCK??null,args:a})+'\n');
if(process.env.FAIL===phase)process.exit(23);
if(phase==='build')for(const file of ['index.html','exhibition.html','sw.js','pwa-assets.json','manifest.webmanifest','offline.html','assets/file','characters/file','portraits/file','kit/file','audio/file']){
  if(process.env.FAIL==='assets'&&file==='sw.js')continue;
  const p=join('dist',file);mkdirSync(dirname(p),{recursive:true});writeFileSync(p,'fixture');
}
if(phase==='upload')console.log('Current Version ID: 00000000-1111-2222-3333-444444444444');
`;
function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'frwf-stage-')),events=join(dir,'events'),probes=join(dir,'probes'),temp=join(dir,'tmp');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  copyFileSync(script,join(dir,'cloudflare-deploy.sh'));mkdirSync(temp);
  for(const path of ['bin/node','bin/npm','bin/git','node_modules/.bin/wrangler']){const p=join(dir,path);mkdirSync(dirname(p),{recursive:true});writeFileSync(p,stub,{mode:0o755});}
  // Test-only command failures outside Wrangler must not be reported as provider failures.
  return {dir,temp,run(args=[],fail='',options={}){
    if(options.teeExit){
      const target=join(dir,'bin/tee');
      writeFileSync(target,'#!/usr/bin/env bash\ncat >/dev/null\nexit '+options.teeExit+'\n',{mode:0o755});
    }
    if(options.locked){mkdirSync(join(dir,'.frwf-checkout.lock'));writeFileSync(join(dir,'.frwf-checkout.lock/owner'),'other-process');}
    const r=spawnSync('bash',[join(dir,'cloudflare-deploy.sh'),...args],{cwd:dir,encoding:'utf8',timeout:20000,env:{...process.env,PATH:join(dir,'bin')+':'+process.env.PATH,TMPDIR:temp,EVENTS:events,PROBES:probes,FAIL:fail,PROBE_FAIL:options.probeFail?'1':'0',PROBE_UNSAFE:options.probeUnsafe?'1':'0',FRWF_DEPLOY_DEBUG:options.debug??'',CLOUDFLARE_ACCOUNT_ID:options.account??'',CLOUDFLARE_API_TOKEN:token,CLOUDFLARE_API_KEY:'fixture-api-key',CLOUDFLARE_EMAIL:'fixture@example.invalid'}});
    assert.ifError(r.error);assert.equal(r.signal,null);assert(!`${r.stdout}${r.stderr}`.includes(token));
    if(options.locked)assert.equal(readFileSync(join(dir,'.frwf-checkout.lock/owner'),'utf8'),'other-process');
    else assert.equal(existsSync(join(dir,'.frwf-checkout.lock')),false);
    assert.deepEqual(readdirSync(temp),[]);
    const readEvents=path=>existsSync(path)?readFileSync(path,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse):[];
    return {...r,events:readEvents(events),probes:readEvents(probes)};
  }};
}
for(const phase of phases)test(`failure identifies the ${phase} stage and preserves exit status`,{skip:process.platform==='win32'},t=>{
  const r=fixture(t).run([],phase),expected=phase==='assets'?1:23;
  assert.equal(r.status,expected,r.stderr);
  assert.match(r.stderr,new RegExp(`FRWF_DEPLOY_FAILURE stage=${phase} exit=${expected}\\b`));
  assert.equal(r.events.at(-1).phase,phase==='assets'?'rooms':phase);
  assert(!r.events.some(e=>e.phase==='upload')||['upload','confirm'].includes(phase));
});
test('fast deployment reports each successful stage without exposing credentials', {skip:process.platform==='win32'},t=>{
  const r=fixture(t).run(['--fast']);assert.equal(r.status,0,r.stderr);
  const expected=['runtime','install','build','assets','inventory','upload','confirm'];
  for(const phase of expected)assert.match(r.stdout,new RegExp(`FRWF_DEPLOY_STAGE stage=${phase} status=passed`));
  assert(!r.stderr.includes('FRWF_DEPLOY_FAILURE'));
  assert.deepEqual(r.events.map(e=>e.phase),expected.filter(x=>x!=='assets'));
  for(const e of r.events.filter(e=>['install','build','inventory','confirm'].includes(e.phase)))assert.equal(e.token,false);
});
test('dry-run failure identifies bundle stage without credentials or confirmation', {skip:process.platform==='win32'},t=>{
  const r=fixture(t).run(['--fast','--dry-run'],'upload');assert.equal(r.status,23);
  assert.match(r.stderr,/FRWF_DEPLOY_FAILURE stage=bundle exit=23/);
  assert.equal(r.events.at(-1).token,false);assert.equal(r.events.at(-1).args.at(-1),'--dry-run');
});
test('full deployment retains acceptance and nested lock ownership', {skip:process.platform==='win32'},t=>{
  const r=fixture(t).run();assert.equal(r.status,0,r.stderr);
  for(const phase of phases)assert.match(r.stdout,new RegExp(`FRWF_DEPLOY_STAGE stage=${phase} status=passed`));
  assert.deepEqual(r.events.map(e=>e.phase),phases.filter(x=>x!=='assets'));
  assert.equal(r.events.find(e=>e.phase==='acceptance').suiteLock,'held');
  for(const e of r.events.filter(e=>!['runtime','upload'].includes(e.phase)))assert.equal(e.token,false);
  assert(r.events.filter(e=>e.phase!=='runtime').every(e=>e.lock));
});


test('a failed local log sink after a successful upload identifies log-write, not provider failure', {skip:process.platform==='win32'},t=>{
  const r=fixture(t).run(['--fast'],'',{teeExit:28});
  assert.equal(r.status,28);assert.match(r.stderr,/FRWF_DEPLOY_FAILURE stage=log-write exit=28/);
  assert.match(r.stdout,/FRWF_DEPLOY_STAGE stage=upload status=passed/);
  assert(!r.stderr.includes('FRWF_DEPLOY_FAILURE stage=upload'));
  assert.equal(r.events.at(-1).phase,'upload');
});
test('simultaneous provider and local log failures preserve both exit codes and the provider exit', {skip:process.platform==='win32'},t=>{
  const r=fixture(t).run(['--fast'],'upload',{teeExit:28});
  assert.equal(r.status,23);assert.match(r.stderr,/FRWF_DEPLOY_FAILURE stage=upload exit=23/);
  assert.match(r.stderr,/FRWF_DEPLOY_FAILURE stage=log-write exit=28/);
  assert.equal(r.events.at(-1).phase,'upload');
});
test('an occupied checkout reports the lock stage and preserves the existing owner', {skip:process.platform==='win32'},t=>{
  const r=fixture(t).run(['--fast'],'',{locked:true});
  assert.equal(r.status,1);assert.match(r.stderr,/FRWF_DEPLOY_FAILURE stage=lock exit=1/);
  assert.deepEqual(r.events.map(e=>e.phase),['runtime']);
});

const debugLine=(stage,status,code)=>new RegExp(`FRWF_DEPLOY_DEBUG stage=${stage} status=${status} exit=${code} elapsed_s=\\d+ total_s=\\d+`);
const finalExit=code=>new RegExp(`FRWF_DEPLOY_DEBUG final_exit=${code} total_s=\\d+`);
test('hosted fast mode automatically records allowlisted toolchain and timing evidence', {skip:process.platform==='win32'},t=>{
  const r=fixture(t).run(['--fast']);assert.equal(r.status,0,r.stderr);
  assert.match(r.stdout,/FRWF_DEPLOY_DEBUG mode=fast dry_run=false/);
  for(const [key,value] of Object.entries({revision:'0123456789abcdef0123456789abcdef01234567',node:'v24.11.1',npm:'11.6.2',vite:'7.2.0',wrangler:'4.50.0'}))assert(r.stdout.includes(`FRWF_DEPLOY_DEBUG ${key}=${value}`));
  assert.equal(r.probes.length,5);assert(r.probes.every(p=>p.credentials.length===0));
  for(const stage of ['preflight','runtime','lock','install','build','assets','inventory','log-setup','upload','log-write','confirm'])assert.match(r.stdout,debugLine(stage,'passed',0));
  assert.match(r.stdout,finalExit(0));
});
test('explicit debug keeps full acceptance and credentials isolated', {skip:process.platform==='win32'},t=>{
  const r=fixture(t).run(['--debug']);assert.equal(r.status,0,r.stderr);
  assert.match(r.stdout,/FRWF_DEPLOY_DEBUG mode=full dry_run=false/);
  for(const stage of ['art','archive','acceptance','rooms'])assert.match(r.stdout,debugLine(stage,'passed',0));
  assert.equal(r.events.find(e=>e.phase==='acceptance').suiteLock,'held');
  assert(r.probes.every(p=>p.credentials.length===0));
});
test('debug can be enabled by environment without skipping acceptance', {skip:process.platform==='win32'},t=>{
  const r=fixture(t).run([],'',{debug:'1'});assert.equal(r.status,0,r.stderr);
  assert.match(r.stdout,debugLine('acceptance','passed',0));assert.match(r.stdout,finalExit(0));
});
for(const [label,args,options] of [['ordinary full',[],{}],['fast with explicit opt-out',['--fast','--no-debug'],{debug:'1'}],['fast with environment opt-out',['--fast'],{debug:'0'}]])test(`${label} preserves ordinary markers without executing debug probes`,{skip:process.platform==='win32'},t=>{
  const r=fixture(t).run(args,'',options);assert.equal(r.status,0,r.stderr);
  assert(!`${r.stdout}${r.stderr}`.includes('FRWF_DEPLOY_DEBUG'));assert.equal(r.probes.length,0);assert.match(r.stdout,/FRWF_DEPLOY_STAGE stage=confirm status=passed/);
});
for(const [stage,args,fail,options,code] of [
  ['preflight',['--fast'],'',{account:'other-account'},1],
  ['runtime',['--fast'],'runtime',{},23],
  ['lock',['--fast'],'',{locked:true},1],
  ['install',['--fast'],'install',{},23],
  ['build',['--fast'],'build',{},23],
  ['assets',['--fast'],'assets',{},1],
  ['inventory',['--fast'],'inventory',{},23],
  ['bundle',['--fast','--dry-run'],'upload',{},23],
  ['upload',['--fast'],'upload',{},23],
  ['log-write',['--fast'],'',{teeExit:28},28],
  ['confirm',['--fast'],'confirm',{},23],
])test(`debug preserves ${stage} failure timing and original exit`,{skip:process.platform==='win32'},t=>{
  const r=fixture(t).run(args,fail,options);assert.equal(r.status,code,r.stderr);assert.match(r.stdout,debugLine(stage,'failed',code));assert.match(r.stdout,finalExit(code));
  assert.match(r.stderr,new RegExp(`FRWF_DEPLOY_FAILURE stage=${stage} exit=${code}\\b`));
  if(stage!=='confirm')assert(!r.events.some(e=>e.phase==='confirm'));
});
test('debug records both pipeline failures and preserves provider exit', {skip:process.platform==='win32'},t=>{
  const r=fixture(t).run(['--fast'],'upload',{teeExit:28});assert.equal(r.status,23);
  assert.match(r.stdout,debugLine('upload','failed',23));assert.match(r.stdout,debugLine('log-write','failed',28));assert.match(r.stdout,finalExit(23));
});
for(const option of ['probeFail','probeUnsafe'])test(`unsafe or unavailable diagnostic output (${option}) cannot leak or block deployment`,{skip:process.platform==='win32'},t=>{
  const r=fixture(t).run(['--fast'],'',{[option]:true});assert.equal(r.status,0,r.stderr);
  for(const key of ['revision','node','npm','vite','wrangler'])assert(r.stdout.includes(`FRWF_DEPLOY_DEBUG ${key}=unavailable`));
  assert(r.probes.every(p=>p.credentials.length===0));assert.match(r.stdout,finalExit(0));
});
