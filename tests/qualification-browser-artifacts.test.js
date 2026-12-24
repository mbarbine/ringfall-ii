// tests/qualification-browser-artifacts.test.js
// Exercise the real wrapper and config with a subprocess double for Playwright cleanup.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,copyFileSync,existsSync,readdirSync,rmSync} from 'node:fs';
import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {join,resolve,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
const source=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const fakeReport='{"suites":[],"errors":[],"stats":{"expected":0}}\n';
function fixture(t){
 const root=mkdtempSync(join(tmpdir(),'frwf-qualification-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 mkdirSync(join(root,'tools'));mkdirSync(join(root,'test-results'));
 for(const file of ['qualification-plan.mjs','qualify-release.mjs','qualification-browser-artifacts.mjs'])if(existsSync(join(source,'tools',file)))copyFileSync(join(source,'tools',file),join(root,'tools',file));
 // Use actual config data, replacing only the unavailable defineConfig import.
 writeFileSync(join(root,'playwright.config.js'),readFileSync(join(source,'playwright.config.js'),'utf8').replace('import { defineConfig } from "@playwright/test";','const defineConfig=value=>value;'));
 writeFileSync(join(root,'package.json'),'{"type":"module"}');
 writeFileSync(join(root,'.gitignore'),'test-results/\n.frwf-checkout.lock/\ndist/\n');
 writeFileSync(join(root,'tools/release-evidence.mjs'),"export async function readReleaseAssets(){return {pages:[],assets:new Map()};}\n");
 writeFileSync(join(root,'tools/check-unleashed-gates.mjs'),"import {readFileSync} from 'node:fs';if(readFileSync(process.argv.at(-1),'utf8')!=='pinned input\\n')process.exitCode=1;\n");
 writeFileSync(join(root,'fake-npm.mjs'),`import {rmSync,mkdirSync,writeFileSync} from 'node:fs';import {dirname,resolve} from 'node:path';
 const config=(await import('./playwright.config.js')).default;
 if(process.argv[3]==='test:browser'){
  const output=resolve(config.outputDir??'test-results');
  rmSync(output,{recursive:true,force:true});mkdirSync(output,{recursive:true});writeFileSync(resolve(output,'raw.txt'),'browser artifact');
  const report=resolve(process.env.PLAYWRIGHT_JSON_OUTPUT_FILE??config.reporter.find(x=>x[0]==='json')[1].outputFile);
  if(process.env.FRWF_QUALIFICATION_BROWSER_DIR&&['PLAYWRIGHT_JSON_OUTPUT_DIR','PLAYWRIGHT_JSON_OUTPUT_NAME','PLAYWRIGHT_JSON_ONLY_FAILURES'].some(key=>key in process.env))throw Error('Reporter override leaked into qualification');
  if(process.env.FIXTURE_MODE!=='missing'){mkdirSync(dirname(report),{recursive:true});writeFileSync(report,${JSON.stringify(fakeReport)});}
  if(process.env.FIXTURE_MODE==='fail')process.exitCode=23;
 }
 if(process.argv[3]==='test:show'&&process.env.FIXTURE_MODE==='tamper'){
  const {readdirSync,appendFileSync}=await import('node:fs');
  const dir=readdirSync('test-results').find(x=>x.startsWith('qualification-')&&x!=='qualification-older');
  appendFileSync(resolve('test-results',dir,'browser-report.json'),'tampered');
 }`);
 const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim();
 git('init','-q');git('config','user.name','Fixture');git('config','user.email','fixture@example.invalid');git('add','.');git('commit','-qm','fixture');
 const results=join(root,'test-results'),older=join(results,'qualification-older');mkdirSync(older);
 writeFileSync(join(older,'receipt.json'),'previous receipt');writeFileSync(join(results,'browser-report.json'),'previous ordinary report');
 const input=join(results,'input.json');writeFileSync(input,'pinned input\n');
 const run=mode=>{const result=spawnSync(process.execPath,[join(root,'tools/qualify-release.mjs'),'--receipt',input],{cwd:root,encoding:'utf8',env:{...process.env,npm_execpath:join(root,'fake-npm.mjs'),FIXTURE_MODE:mode,PLAYWRIGHT_JSON_OUTPUT_FILE:join(results,'browser-report.json'),PLAYWRIGHT_JSON_OUTPUT_DIR:results,PLAYWRIGHT_JSON_OUTPUT_NAME:'browser-report.json',PLAYWRIGHT_JSON_ONLY_FAILURES:'1'},timeout:20000});
  const dirs=existsSync(results)?readdirSync(results).filter(x=>x.startsWith('qualification-')&&x!=='qualification-older'):[];
  const dir=dirs.length?join(results,dirs[0]):null;
  assert(dir&&existsSync(join(dir,'receipt.json')),result.stdout+'\n'+result.stderr);
  const receipt=JSON.parse(readFileSync(join(dir,'receipt.json'),'utf8'));
  assert.equal(readFileSync(join(older,'receipt.json'),'utf8'),'previous receipt');
  assert.equal(readFileSync(join(results,'browser-report.json'),'utf8'),'previous ordinary report');
  assert.equal(readFileSync(join(dir,'input-receipt.json'),'utf8'),'pinned input\n');
  assert.equal(readFileSync(join(dir,'browser-artifacts','raw.txt'),'utf8'),'browser artifact');
  assert(!existsSync(join(root,'.frwf-checkout.lock')));
  return {result,receipt,dir};};
 return {root,run};
}
for(const mode of ['pass','fail','missing','tamper'])test(`wrapper retains isolated evidence on ${mode}`,t=>{
 const {result,receipt,dir}=fixture(t).run(mode);
 const browser=receipt.stages.find(x=>x.id==='browser');
 assert.equal(receipt.releaseAuthorized,false);
 assert.equal(receipt.browserArtifacts.status,'executed');
 assert.equal(receipt.browserArtifacts.reportFile,join(dir,'browser-report.json'));
 if(mode==='missing'){
  assert.equal(result.status,1);assert.equal(receipt.failedStage,'browser');assert.equal(browser.status,'fail');assert.match(browser.error,/without a retained report/);assert.equal(receipt.browserArtifacts.report,null);
 }else{
  assert.deepEqual(receipt.browserArtifacts.report,{bytes:Buffer.byteLength(fakeReport),sha256:digest(fakeReport)});
  if(mode==='pass'){assert.equal(result.status,0);assert.equal(receipt.outcome,'local-checks-passed');}
  if(mode==='fail'){assert.equal(result.status,1);assert.equal(receipt.failedStage,'browser');assert.equal(browser.exitCode,23);}
  if(mode==='tamper'){assert.equal(result.status,1);assert.equal(receipt.failedStage,'evidence');assert.match(receipt.evidenceError,/changed after execution/);}
 }
});
test('ordinary Playwright configuration uses a sibling output directory and original report path',async t=>{
 const {root}=fixture(t);
 const result=spawnSync(process.execPath,['--input-type=module','-e',`const c=(await import(${JSON.stringify(pathToFileURL(join(root,'playwright.config.js')).href)})).default;console.log(JSON.stringify(c));`],{encoding:'utf8',env:{...process.env,FRWF_QUALIFICATION_BROWSER_DIR:undefined}});
 assert.equal(result.status,0,result.stderr);const config=JSON.parse(result.stdout);
 assert.equal(config.outputDir,join(root,'test-results','playwright'));assert.equal(config.reporter[1][1].outputFile,join(root,'test-results','browser-report.json'));
});

test('qualification path policy rejects parents, unrelated roots and empty overrides',async()=>{
 const {browserArtifactPaths}=await import('../tools/qualification-browser-artifacts.mjs');
 const root=resolve('/tmp/frwf-project');
 for(const invalid of ['',root,join(root,'test-results'),join(root,'test-results','playwright'),join(root,'test-results','qualification-abc','nested'),'/tmp/other/qualification-abc'])assert.throws(()=>browserArtifactPaths(root,invalid),/Invalid qualification browser directory/);
 assert.deepEqual(browserArtifactPaths(root,join(root,'test-results','qualification-abc')),{outputDir:join(root,'test-results','qualification-abc','browser-artifacts'),reportFile:join(root,'test-results','qualification-abc','browser-report.json')});
});
