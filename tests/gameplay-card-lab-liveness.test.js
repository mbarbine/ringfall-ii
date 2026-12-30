// tests/gameplay-card-lab-liveness.test.js — Bound scheduled bout execution without changing match authority.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,copyFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';

const options={ids:['a','b'],venue:'dome',seed:1,rules:39,difficulty:'hard',format:'standard'};
function fixture(t){
  const root=mkdtempSync(join(tmpdir(),'frwf-card-lab-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  copyFileSync(new URL('../src/card-lab.js',import.meta.url),join(root,'card-lab.js'));
  const files={
    'package.json':'{"type":"module"}',
    'league.js':`export const roster=[{id:'a'},{id:'b'}],unlocked=()=>true,venues={dome:{}};`,
    'simulation.js':`export const currentRules=39,HZ=60;
export function createMatch(o){return {options:{...o},tick:0,serial:0,result:null,limit:2,players:[{x:0,z:0,hp:100,stamina:50},{x:1,z:0,hp:100,stamina:50}],events:[],...globalThis.initialState};}
export function step(m){globalThis.fixtureStep(m);}`,
    'movebook.js':`export const choreography=()=> 'fixture';`,
    'turning-point.js':`export class TurningPoints{observe(){} select(){return null;}}`,
    'impact.js':`export const contactZone=()=> 'body';`,
    'show.js':`export const recordPattern=()=>{};`,
    'trials.js':`export function* trialRounds(){return null;}`,
    'tactical-probe.js':`export const activateCadenceProbe=()=>{};`,
    'match-telemetry.js':`export const createMatchTelemetry=()=>({ticks:[]}),observeMatch=(t,m)=>t.ticks.push(m.tick),finishMatchRecord=t=>t,createTelemetryAggregate=()=>({}),absorbRecord=()=>{};`
  };
  for(const [name,body] of Object.entries(files))writeFileSync(join(root,name),body);
  return {root,script:pathToFileURL(join(root,'card-lab.js')).href};
}
async function run(t,step,initial={}){
  const f=fixture(t);
  const before={step:globalThis.fixtureStep,initial:globalThis.initialState};
  try{globalThis.fixtureStep=step;globalThis.initialState=initial;
    return (await import(f.script)).measureBout(options);
  }finally{globalThis.fixtureStep=before.step;globalThis.initialState=before.initial;}
}
const finish=m=>{m.result={winner:0,method:'fixture',tick:m.tick};};
test('valid fixed-step match preserves measurement and telemetry',async t=>{
  const r=await run(t,m=>{m.tick++;if(m.tick===2)finish(m);});
  assert.equal(r.ticks,2);assert.equal(r.winner,'a');assert.deepEqual(r.telemetry.ticks,[1,2]);
});
test('a transient stalled tick cannot be accepted as measured gameplay',async t=>{
  let n=0;await assert.rejects(run(t,m=>{if(++n>1)m.tick++;if(m.tick===2)finish(m);}),/tick did not advance exactly once/);
  assert.equal(n,1);
});
test('skipped terminal tick is rejected before evidence publication',async t=>{
  await assert.rejects(run(t,m=>{m.tick+=2;finish(m);}),/tick did not advance exactly once/);
});
test('terminal result without tick progression is rejected',async t=>{
  await assert.rejects(run(t,m=>finish(m)),/tick did not advance exactly once/);
});
test('nonfinite tick cap and prefinished initial state fail closed',async t=>{
  await assert.rejects(run(t,m=>{m.tick++;finish(m);},{limit:Infinity}),/initial timing/);
  await assert.rejects(run(t,()=>{}, {tick:1,result:{winner:0,method:'fixture',tick:1}}),/initial timing/);
});
test('permanently stalled authority terminates instead of exhausting a scheduler',t=>{
  const f=fixture(t);
  const r=spawnSync(process.execPath,['--input-type=module','-e',`globalThis.fixtureStep=()=>{};const {measureBout}=await import(${JSON.stringify(f.script)});measureBout(${JSON.stringify(options)});`],{encoding:'utf8',timeout:1200});
  assert.equal(r.error,undefined,'authority must fail within the bounded subprocess');
  assert.notEqual(r.status,0);assert.match(r.stderr,/tick did not advance exactly once/);
});
