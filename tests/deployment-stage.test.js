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
  const dir=mkdtempSync(join(tmpdir(),'frwf-stage-')),events=join(dir,'events'),temp=join(dir,'tmp');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  copyFileSync(script,join(dir,'cloudflare-deploy.sh'));mkdirSync(temp);
  for(const path of ['bin/node','bin/npm','node_modules/.bin/wrangler']){const p=join(dir,path);mkdirSync(dirname(p),{recursive:true});writeFileSync(p,stub,{mode:0o755});}
  // Test-only command failures outside Wrangler must not be reported as provider failures.
  return {dir,temp,run(args=[],fail='',options={}){
    if(options.teeExit){
      const target=join(dir,'bin/tee');
      writeFileSync(target,'#!/usr/bin/env bash\ncat >/dev/null\nexit '+options.teeExit+'\n',{mode:0o755});
    }
    if(options.locked){mkdirSync(join(dir,'.frwf-checkout.lock'));writeFileSync(join(dir,'.frwf-checkout.lock/owner'),'other-process');}
    const r=spawnSync('bash',[join(dir,'cloudflare-deploy.sh'),...args],{cwd:dir,encoding:'utf8',timeout:20000,env:{...process.env,PATH:join(dir,'bin')+':'+process.env.PATH,TMPDIR:temp,EVENTS:events,FAIL:fail,CLOUDFLARE_ACCOUNT_ID:'',CLOUDFLARE_API_TOKEN:token}});
    assert.ifError(r.error);assert.equal(r.signal,null);assert(!`${r.stdout}${r.stderr}`.includes(token));
    if(options.locked)assert.equal(readFileSync(join(dir,'.frwf-checkout.lock/owner'),'utf8'),'other-process');
    else assert.equal(existsSync(join(dir,'.frwf-checkout.lock')),false);
    assert.deepEqual(readdirSync(temp),[]);
    return {...r,events:readFileSync(events,'utf8').trim().split('\n').map(JSON.parse)};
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
