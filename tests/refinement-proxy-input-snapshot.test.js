// tests/refinement-proxy-input-snapshot.test.js — Private CLI input snapshot regression fixtures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createProxyPlan, runProxyShard, maxShardPairs } from '../tools/refinement-proxy-export.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const cli=join(root,'tools/refinement-proxy-export.mjs');
function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'frwf-proxy-input-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const p=createProxyPlan({revision:'a'.repeat(40),rules:39,tableVersion:'cpu-diff-v1',slot:0,rosterIds:['chad','dale'],venueIds:['dome']});
  const record=(p,f,seat)=>({schema:'frwf2.match-telemetry',v:1,rules:p.rules,seed:f.seed,venue:f.venue,difficulty:f.tier,mode:'singles',format:'standard',cpuPolicy:'brain-v1',difficultyTable:p.tableVersion,lengthTicks:2,result:{winner:0},fighters:[0,1].map(slot=>({slot,id:slot===seat?f.proxy:f.cpu,control:slot===seat?'proxy':'cpu',stats:{attempts:{jab:1}}}))});
  const plan=join(dir,'plan.json'),shards=[];writeFileSync(plan,JSON.stringify(p)+'\n',{mode:0o600});
  for(let start=0;start<p.pairs.length;start+=maxShardPairs){const file=join(dir,`shard-${start}.json`);writeFileSync(file,JSON.stringify(runProxyShard(p,{start,count:Math.min(maxShardPairs,p.pairs.length-start),execute:record}))+'\n',{mode:0o600});shards.push(file);}
  const output=join(dir,'output.json');
  const run=({planFile=plan,shardFiles=shards,outputFile=output,preload}={})=>spawnSync(process.execPath,[...(preload?['--import',preload]:[]),cli,'--action','assemble','--plan',planFile,...shardFiles.flatMap(f=>['--shard',f]),'--output',outputFile],{encoding:'utf8',timeout:10000});
  const refused=result=>{assert.equal(result.error,undefined);assert.notEqual(result.status,0,result.stdout);assert.match(result.stderr,/Private external regular input required|Input identity or metadata changed/);assert.equal(readFileSync(output).length,0);};
  return {dir,p,plan,shards,output,run,refused};
}

test('stable private external plan and shards assemble through a private directory alias',t=>{
  const f=fixture(t),alias=join(f.dir,'alias');symlinkSync(f.dir,alias,'dir');
  const r=f.run({planFile:join(alias,'plan.json')});assert.equal(r.status,0,r.stderr);
  const dataset=JSON.parse(readFileSync(f.output));assert.equal(dataset.rows.length,f.p.pairs.length*2);assert.equal(dataset.provenance.promotionAuthorized,false);
});
for(const kind of ['plan','shard'])test(`${kind} in nonprivate directory cannot enter assembly`,t=>{
  const f=fixture(t),publicDir=join(f.dir,'public');mkdirSync(publicDir,{mode:0o700});chmodSync(publicDir,0o755);
  const input=join(publicDir,'input.json'),source=kind==='plan'?f.plan:f.shards[0];writeFileSync(input,readFileSync(source),{mode:0o600});
  f.refused(f.run(kind==='plan'?{planFile:input}:{shardFiles:[input,...f.shards.slice(1)]}));
});
test('lexically in-checkout alias cannot import otherwise private plan',t=>{
  const f=fixture(t),dir=mkdtempSync(join(root,'.proxy-input-fixture-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const alias=join(dir,'external');symlinkSync(f.dir,alias,'dir');f.refused(f.run({planFile:join(alias,'plan.json')}));
});

// Mutate only generated fixtures, synchronously after the first descriptor read.
for(const [kind,mutation] of [['plan','mode'],['shard','link'],['plan','replace'],['shard','rewrite'],['plan','parent-mode']])test(`${kind} ${mutation} during snapshot fails closed`,t=>{
  const f=fixture(t),target=kind==='plan'?f.plan:f.shards[0],preload=join(f.dir,'mutate.mjs');
  writeFileSync(preload,`import fs from 'node:fs';import {syncBuiltinESMExports} from 'node:module';
const target=${JSON.stringify(target)},mutation=${JSON.stringify(mutation)},identity=fs.statSync(target),read=fs.readSync;let changed=false;
fs.readSync=function(fd,...args){const n=read.call(this,fd,...args),info=fs.fstatSync(fd);if(!changed&&n>0&&info.dev===identity.dev&&info.ino===identity.ino){changed=true;const bytes=fs.readFileSync(target);if(mutation==='mode')fs.chmodSync(target,0o644);if(mutation==='parent-mode')fs.chmodSync(${JSON.stringify(f.dir)},0o755);if(mutation==='link')fs.linkSync(target,target+'.link');if(mutation==='replace'){fs.renameSync(target,target+'.old');fs.writeFileSync(target,bytes,{mode:0o600});}if(mutation==='rewrite'){bytes[bytes.length-1]=32;fs.writeFileSync(target,bytes);}}return n;};syncBuiltinESMExports();`,{mode:0o600});
  f.refused(f.run({preload}));
});

// Output privacy is independent of input validity and must hold through publication.
test('lexically in-checkout output alias is rejected before reserving a file',t=>{
  const f=fixture(t),dir=mkdtempSync(join(root,'.proxy-output-fixture-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const alias=join(dir,'external');symlinkSync(f.dir,alias,'dir');
  const r=f.run({outputFile:join(alias,'output.json')});assert.equal(r.error,undefined);assert.notEqual(r.status,0,r.stdout);
  assert.match(r.stderr,/Private external output/);assert.throws(()=>readFileSync(f.output),{code:'ENOENT'});
});
test('stable private external output alias retains the complete dataset',t=>{
  const f=fixture(t),alias=join(f.dir,'alias');symlinkSync(f.dir,alias,'dir');
  const r=f.run({outputFile:join(alias,'output.json')});assert.equal(r.status,0,r.stderr);
  assert.equal(JSON.parse(readFileSync(f.output)).rows.length,f.p.pairs.length*2);
});
for(const mutation of ['mode','link','replace','parent-mode','alias','nonempty','post-write-mode'])test(`output ${mutation} is not published as a successful dataset`,t=>{
  const f=fixture(t),dir=join(f.dir,'out'),other=join(f.dir,'other'),alias=join(f.dir,'destination');
  mkdirSync(dir,{mode:0o700});mkdirSync(other,{mode:0o700});symlinkSync(dir,alias,'dir');
  const output=join(dir,'result.json'),preload=join(f.dir,'output-mutate.mjs');
  writeFileSync(preload,`import fs from 'node:fs';import {syncBuiltinESMExports} from 'node:module';
const target=${JSON.stringify(output)},dir=${JSON.stringify(dir)},alias=${JSON.stringify(alias)},other=${JSON.stringify(other)},mutation=${JSON.stringify(mutation)},identity=fs.statSync(${JSON.stringify(f.plan)}),read=fs.readSync,write=fs.writeFileSync;let changed=false;
fs.readSync=function(fd,...args){const n=read.call(this,fd,...args),info=fs.fstatSync(fd);if(!changed&&mutation!=='post-write-mode'&&n>0&&info.dev===identity.dev&&info.ino===identity.ino){changed=true;if(mutation==='mode')fs.chmodSync(target,0o644);if(mutation==='link')fs.linkSync(target,target+'.link');if(mutation==='replace'){fs.renameSync(target,target+'.old');write(target,'',{mode:0o600});}if(mutation==='parent-mode')fs.chmodSync(dir,0o755);if(mutation==='alias'){fs.unlinkSync(alias);fs.symlinkSync(other,alias,'dir');}if(mutation==='nonempty')write(target,'unexpected');}return n;};
fs.writeFileSync=function(fd,...args){const result=write.call(this,fd,...args);if(mutation==='post-write-mode'&&!changed&&typeof fd==='number'&&fs.fstatSync(fd).ino===fs.statSync(target).ino){changed=true;fs.chmodSync(target,0o644);}return result;};syncBuiltinESMExports();`,{mode:0o600});
  const r=f.run({outputFile:join(alias,'result.json'),preload});assert.equal(r.error,undefined);assert.notEqual(r.status,0,r.stdout);
  assert.match(r.stderr,/Output identity or metadata changed/);assert.equal(r.stdout,'');
  if(mutation==='nonempty')assert.equal(readFileSync(output,'utf8'),'unexpected');
  else if(mutation!=='post-write-mode')assert.equal(readFileSync(output).length,0);
  if(mutation==='replace')assert.equal(readFileSync(output+'.old').length,0);
});
