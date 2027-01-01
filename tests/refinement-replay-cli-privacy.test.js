// tests/refinement-replay-cli-privacy.test.js — Private bounded local replay CLI I/O.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, statSync, chmodSync, symlinkSync, linkSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { makeReplayTape, captureReplayOrigin } from '../src/replay-tape.js';

const authoritySource = `export const currentRules=39;
export function createMatch(options){return {version:39,tick:0,serial:0,phase:'playing',options,players:options.ids.map((id,slot)=>({id,slot,x:0,z:0,hp:100,stamina:100})),events:[]};}
export function step(game){game.tick++;game.phase='result';game.result={winner:0,team:null,method:'Pinfall',tick:1};}
`;
function fixture(t, highlightSource = 'export class HighlightDesk{rows=[];observe(){}};export function makeHighlightClip(){return null}'){
  const dir=mkdtempSync(join(tmpdir(),'frwf-replay-cli-')),repo=join(dir,'repo'),privateDir=join(dir,'private');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  mkdirSync(repo,{mode:0o700});mkdirSync(privateDir,{mode:0o700});
  for(const p of ['src','tools'])mkdirSync(join(repo,p));
  for(const p of ['tools/replay-analysis.mjs','src/replay-tape.js'])copyFileSync(new URL('../'+p,import.meta.url),join(repo,p));
  writeFileSync(join(repo,'package.json'),'{"type":"module"}');
  writeFileSync(join(repo,'src/simulation.js'),authoritySource);
  writeFileSync(join(repo,'src/match-telemetry.js'),'export function createMatchTelemetry(){return {}}');
  writeFileSync(join(repo,'src/highlight-desk.js'),highlightSource);
  const git=(...args)=>execFileSync('git',args,{cwd:repo,stdio:'ignore'});
  git('init','-q');git('add','.');git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','fixture');
  const options={ids:['chad','dale'],rules:39,seed:7};
  const start={version:39,tick:0,serial:0,phase:'playing',options,players:options.ids.map((id,slot)=>({id,slot,x:0,z:0,hp:100,stamina:100})),events:[]};
  const end={...start,tick:1,phase:'result',result:{winner:0,team:null,method:'Pinfall',tick:1}};
  const tape=makeReplayTape({id:'cli-fixture',origin:captureReplayOrigin(options,start),changes:[],match:end,now:Date.now()-1000});
  const input=join(privateDir,'tape.json'),output=join(privateDir,'report.json');
  writeFileSync(input,JSON.stringify(tape),{mode:0o600});
  const run=(source=input,dest=output,extra=[])=>spawnSync(process.execPath,['tools/replay-analysis.mjs','--input',source,'--output',dest,...extra],{cwd:repo,encoding:'utf8',timeout:2500});
  return {dir,privateDir,input,output,tape,run};
}
const rejected=(f,result,pattern)=>{assert.equal(result.error,undefined);assert.notEqual(result.status,0);assert.match(result.stderr,pattern);assert.equal(existsSync(f.output),false);};
test('private regular input produces an exclusive private report with original expiry',t=>{
  const f=fixture(t),r=f.run();assert.equal(r.status,0,r.stderr);
  const report=JSON.parse(readFileSync(f.output,'utf8'));assert.equal(report.expiresAt,f.tape.expiresAt);assert.equal(report.training,null);assert.equal(report.promotionAuthorized,false);assert.equal(statSync(f.output).mode&0o777,0o600);
  assert.notEqual(f.run().status,0);assert.deepEqual(JSON.parse(readFileSync(f.output,'utf8')),report);
});
test('group-readable replay input is rejected before publication',t=>{
  const f=fixture(t);chmodSync(f.input,0o644);rejected(f,f.run(),/Private bounded replay input/);
});
test('symlinked replay input is rejected',t=>{
  const f=fixture(t),alias=join(f.privateDir,'alias');symlinkSync(f.input,alias);rejected(f,f.run(alias),/Private bounded replay input/);
});
test('multiply linked replay input is rejected',t=>{
  const f=fixture(t);linkSync(f.input,join(f.privateDir,'alias'));rejected(f,f.run(),/Private bounded replay input/);
});
test('FIFO replay input fails promptly without waiting for a writer',t=>{
  const f=fixture(t),fifo=join(f.privateDir,'fifo');execFileSync('mkfifo',['-m','600',fifo]);rejected(f,f.run(fifo),/Private bounded replay input/);
});
test('public output directory is rejected before writing',t=>{
  const f=fixture(t),dir=join(f.dir,'public');mkdirSync(dir,{mode:0o755});chmodSync(dir,0o755);const dest=join(dir,'report.json');rejected(f,f.run(f.input,dest),/Private external replay directory/);assert.equal(existsSync(dest),false);
});
test('public input directory is rejected even for a mode-0600 file',t=>{
  const f=fixture(t),dir=join(f.dir,'public');mkdirSync(dir,{mode:0o755});chmodSync(dir,0o755);const source=join(dir,'tape.json');writeFileSync(source,JSON.stringify(f.tape),{mode:0o600});rejected(f,f.run(source),/Private external replay directory/);
});
test('malformed replay JSON does not disclose private input in diagnostics',t=>{
  const f=fixture(t),marker='SYNTHETIC_PRIVATE_REPLAY_MARKER';writeFileSync(f.input,marker);const r=f.run();rejected(f,r,/Invalid private replay JSON/);assert(!r.stderr.includes(marker));
});
test('malformed attestation JSON does not disclose its bytes',t=>{
  const f=fixture(t),file=join(f.privateDir,'attestation.json'),marker='SYNTHETIC_PRIVATE_ATTESTATION_MARKER';writeFileSync(file,marker,{mode:0o600});const r=f.run(f.input,f.output,['--attestation',file]);rejected(f,r,/Invalid private attestation JSON/);assert(!r.stderr.includes(marker));
});

function serializationClockSource(clock) {
  return `export class HighlightDesk{rows=[{}];observe(){}};
export function makeHighlightClip(){return {toJSON(){Date.now=()=>${clock};return {synthetic:true};}};}`;
}
test('expiry during report serialization prevents private publication',t=>{
  const f=fixture(t,serializationClockSource('Number.MAX_SAFE_INTEGER'));
  rejected(f,f.run(),/Replay expired before report publication/);
});
test('clock regression during report serialization prevents private publication',t=>{
  const f=fixture(t,serializationClockSource('0'));
  rejected(f,f.run(),/Replay clock regressed or invalid before report publication/);
});
