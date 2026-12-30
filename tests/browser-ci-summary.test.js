// tests/browser-ci-summary.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {browserCiSummary,writeBrowserCiSummary} from '../tools/browser-ci-summary.mjs';
const secret='DO_NOT_PUBLISH_SENTINEL';
const attempt=(status,retry=0)=>({status,duration:25,retry,attachments:[{name:'png',body:secret,path:'/home/private/'+secret}],stdout:[{buffer:secret}],stderr:[{text:secret}],error:{message:secret}});
const spec=(id,status,results)=>({id,title:id,file:'game.spec.js',line:2,column:1,tests:[{projectId:'',projectName:'',expectedStatus:'passed',status,results,annotations:[{description:secret}]}]});
const fixture=()=>({config:{rootDir:'/home/private/'+secret},errors:[{message:secret}],stats:{expected:1,unexpected:1,flaky:1,skipped:1,duration:100},suites:[{title:secret,suites:[{specs:[spec('pass','expected',[attempt('passed')]),spec('fail','unexpected',[attempt('failed')]),spec('retry','flaky',[attempt('failed'),attempt('passed',1)]),spec('skip','skipped',[])]}]}]});
test('allowlist retains exact outcomes and attempts, not arbitrary nested data',()=>{
 const raw=Buffer.from(JSON.stringify(fixture()));const summary=browserCiSummary(raw);
 assert.deepEqual(summary.tests.map(t=>[t.id,t.status,t.attempts.map(a=>a.status)]),[['pass','expected',['passed']],['fail','unexpected',['failed']],['retry','flaky',['failed','passed']],['skip','skipped',[]]]);
 assert.equal(summary.tests[2].attempts[1].retry,1);
 assert.equal(summary.totals.globalErrors,1);assert.equal(summary.rawReport.bytes,raw.length);
 assert.equal(summary.rawReport.sha256,createHash('sha256').update(raw).digest('hex'));
 const encoded=JSON.stringify(summary);for(const forbidden of [secret,'attachments','stdout','stderr','/home/private','annotations','config'])assert(!encoded.includes(forbidden));
});
test('absolute and traversal spec paths fail closed',()=>{
 for(const file of ['/home/private/game.spec.js','../game.spec.js','C:\\private\\game.spec.js']){
  const f=fixture();f.suites[0].suites[0].specs[0].file=file;assert.throws(()=>browserCiSummary(Buffer.from(JSON.stringify(f))),/spec path/);
 }
});
test('duplicate identities fail closed',()=>{
 const f=fixture(),specs=f.suites[0].suites[0].specs;specs.push(specs[0]);assert.throws(()=>browserCiSummary(Buffer.from(JSON.stringify(f))),/duplicate/);
});
test('raw bytes unchanged, separate output, stale summary removed on failure',()=>{
 const root=mkdtempSync(join(tmpdir(),'frwf-ci-summary-'));try{
  mkdirSync(join(root,'test-results'));const raw=Buffer.from(JSON.stringify(fixture()));const input=join(root,'test-results/browser-report.json'),output=join(root,'test-results/browser-ci-summary.json');writeFileSync(input,raw);
  const first=writeBrowserCiSummary(root);assert.deepEqual(readFileSync(input),raw);assert.deepEqual(JSON.parse(readFileSync(output)),first);
  writeFileSync(input,'{broken');assert.throws(()=>writeBrowserCiSummary(root));assert(!existsSync(output));assert.equal(readFileSync(input,'utf8'),'{broken');
 }finally{rmSync(root,{recursive:true,force:true});}
});
test('verification declares all three triggers and retains a read-only checkout',()=>{
 const workflow=readFileSync(new URL('../.github/workflows/verify.yml',import.meta.url),'utf8');
 const events=workflow.split(/^on:\s*\n/m)[1].split(/^permissions:/m)[0];
 assert.deepEqual(events.match(/^  \w+:[ \t]*$/gm),['  push:','  pull_request:','  workflow_dispatch:']);
 assert.match(events,/^    branches: \[main\]$/m);
 assert.match(workflow,/^permissions:\n  contents: read\n\w/m);
});
test('browser workflow uploads only the separately derived summary',()=>{
 const workflow=readFileSync(new URL('../.github/workflows/verify.yml',import.meta.url),'utf8');
 const uploads=workflow.split(/(?=^      - uses: actions\/upload-artifact@)/m);
 assert.equal(uploads.length,2);
 assert.match(uploads[0],/name: Derive allowlisted browser CI summary\n        if: always\(\)\n        run: node tools\/browser-ci-summary\.mjs\n$/);
 assert.deepEqual(uploads[1].match(/^          path: .*$/gm),['          path: test-results/browser-ci-summary.json']);
 assert.match(uploads[1],/^          if-no-files-found: error$/m);
});
