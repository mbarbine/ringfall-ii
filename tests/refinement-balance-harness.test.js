// tests/refinement-balance-harness.test.js — Exercise the actual CLI with a controlled authority.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, copyFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

function fixture(t) {
  const root=mkdtempSync(join(tmpdir(),'frwf-balance-fixture-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  mkdirSync(join(root,'tools'));mkdirSync(join(root,'src'));
  for(const path of ['tools/balance-harness.mjs','src/cpu-difficulty-table.js'])copyFileSync(new URL('../'+path,import.meta.url),join(root,path));
  writeFileSync(join(root,'package.json'),'{"type":"module"}');
  // Catalog keys match the current live league. The authority and telemetry are deliberately controlled.
  writeFileSync(join(root,'src/league.js'),`export const currentRules=39,fighters=Object.fromEntries(['chad','nova','dale','vex','steve','sonny','mondo','brick'].map(id=>[id,{}])),venues={dome:{},turkey_dome:{},yard:{},backstage:{},underground:{}};`);
  writeFileSync(join(root,'src/simulation.js'),`import {venues} from './league.js';
export const HZ=60;let count=0;const fault=process.env.FRWF_FIXTURE_FAULT;
export function createMatch(o){const options={rules:39,mode:'singles',format:'standard',difficultyTable:'cpu-diff-v1',...o,venue:Object.hasOwn(venues,o.venue)?o.venue:'dome'};
if(fault==='venue')options.venue=options.venue==='dome'?'yard':'dome';
if(fault==='seed')options.seed++;
if(fault==='policy')options.cpuPolicy='substituted';
if(fault==='table')options.difficultyTable='substituted';
if(fault==='seat')options.ids=[...options.ids].reverse();
return {version:39,options,tick:0,limit:2,result:null,events:[],serial:0,number:++count,players:options.ids.map((id,slot)=>({id,slot,x:slot,z:0,hp:100,stamina:50,mode:'ready'}))};}
export function bot(){return {};}
export function step(m){if(fault==='stall')return;m.tick++;m.serial++;
if(fault==='nonfinite')m.players[0].hp=m.tick===1?NaN:100;
if(m.tick===2)m.result={winner:fault==='winner'?5:0,method:'fixture',tick:2};
if(fault==='nondeterministic'&&m.tick===2&&m.number%2===0)m.serial++;}`);
  writeFileSync(join(root,'src/match-telemetry.js'),`export function createMatchTelemetry(){return {};}export function observeMatch(){}export function finishMatchRecord(t,m){return {difficulty:m.options.difficulty,lengthTicks:m.tick,result:m.result,fighters:m.players.map(()=>({stats:{env:0,taunts:0,signatures:0,dives:0}}))};}export function createTelemetryAggregate(){return {};}export function absorbRecord(){};`);
  writeFileSync(join(root,'src/telemetry-analysis.js'),`export function analyzeAggregate(){return {byTier:{}};}`);
  writeFileSync(join(root,'src/cpu-personalities.js'),`export function archetypeOf(){return {};}`);
  return (args=['--matches','1','--gate'],fault='')=>spawnSync(process.execPath,[join(root,'tools/balance-harness.mjs'),...args],{encoding:'utf8',timeout:1500,killSignal:'SIGKILL',env:{...process.env,FRWF_FIXTURE_FAULT:fault}});
}
function rejected(result,pattern){assert.equal(result.error,undefined,'harness must terminate without timing out');assert.notEqual(result.status,0,result.stdout);assert.match(result.stderr,pattern);}
test('baseline matrix covers real venues with exact identities and original bout counts',t=>{
  const r=fixture(t)();assert.equal(r.status,0,r.stderr);const report=JSON.parse(r.stdout);
  assert.equal(report.matchesPerCell,1);assert.equal(report.fixtureCoverage.bouts,74);assert.equal(report.fixtureCoverage.rules,39);
  assert.deepEqual(Object.keys(report.fixtureCoverage.venues).sort(),['backstage','dome','yard']);
  assert.equal(Object.values(report.fixtureCoverage.venues).reduce((a,b)=>a+b,0),74);
  assert(Object.values(report.cpuVsCpu).every(x=>x.matches===6));assert(Object.values(report.proxy).every(x=>x.matches===3));
  assert.deepEqual(report.determinism,{sameResult:true,sameEvents:true});
});
test('rejects silent authority substitution of venue, seed, CPU policy, table or seats',t=>{
  const run=fixture(t);for(const fault of ['venue','seed','policy','table','seat'])rejected(run(undefined,fault),/Authority silently changed fixture/);
});
test('stalled simulation fails promptly instead of hanging the native scheduler',t=>rejected(fixture(t)(undefined,'stall'),/Native tick did not advance/));
test('transient nonfinite state and invalid terminal winner cannot enter results',t=>{
  const run=fixture(t);rejected(run(undefined,'nonfinite'),/Non-finite state/);rejected(run(undefined,'winner'),/Invalid terminal result/);
});
test('CLI rejects invalid match counts, wrapped seeds and unknown flags',t=>{
  const run=fixture(t);for(const args of [['--matches','0'],['--matches','1.5'],['--matches','33'],['--seed-base','4294967295'],['--seed-base','-1'],['--unexpected']])rejected(run(args),/Invalid bounded|Unknown option|ERR_PARSE_ARGS_INVALID_OPTION_VALUE/);
});
test('existing deterministic outcome/event gate still rejects changed event counts',t=>rejected(fixture(t)(undefined,'nondeterministic'),/GATE FAIL: brain match is not deterministic/));
