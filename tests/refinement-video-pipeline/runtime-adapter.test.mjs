// tests/refinement-video-pipeline/runtime-adapter.test.mjs — validate the native consumer and evidence boundary.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const adapter=process.env.FRWF2_RUNTIME_ADAPTER?pathToFileURL(resolve(process.env.FRWF2_RUNTIME_ADAPTER)):
  new URL('../../tools/refinement-video/runtime-adapter.mjs',import.meta.url);
const {verifySourceClosure,loadRuntime,runIllustrativeScenario,replayNativeTape}=await import(adapter.href);
const repo=process.env.FRWF2_NATIVE_SOURCE_ROOT,manifest=process.env.FRWF2_NATIVE_SOURCE_MANIFEST;
const nativeAvailable=!!repo&&!!manifest;
const runtime=nativeAvailable?await loadRuntime(repo,manifest):null;
const run=runtime?runIllustrativeScenario(runtime):null;

test('source verifier rejects path traversal before importing any source',async()=>{
  const root=await mkdtemp(join(tmpdir(),'frwf-native-source-'));
  try{
    const doc={schema:'frwf2.exact-source-runtime-fixture.v1',revision:'1'.repeat(40),tree:'2'.repeat(40),
      roots:['src/simulation.js','src/match-telemetry.js'],modules:[{path:'../escape.js',gitBlob:'3'.repeat(40)},{path:'src/match-telemetry.js',gitBlob:'4'.repeat(40)}]};
    const path=join(root,'manifest.json');await writeFile(path,JSON.stringify(doc));
    await assert.rejects(verifySourceClosure(root,path),/Invalid source manifest path/);
  }finally{await rm(root,{recursive:true,force:true});}
});

test('source verifier rejects altered source bytes',async()=>{
  const root=await mkdtemp(join(tmpdir(),'frwf-native-source-'));
  try{
    const doc={schema:'frwf2.exact-source-runtime-fixture.v1',revision:'1'.repeat(40),tree:'2'.repeat(40),
      roots:['src/simulation.js','src/match-telemetry.js'],modules:[{path:'module.js',gitBlob:'3'.repeat(40)},{path:'src/match-telemetry.js',gitBlob:'4'.repeat(40)}]};
    const path=join(root,'manifest.json');await writeFile(path,JSON.stringify(doc));await writeFile(join(root,'module.js'),'export const changed=true;\n');
    await assert.rejects(verifySourceClosure(root,path),/Source blob mismatch/);
  }finally{await rm(root,{recursive:true,force:true});}
});

test('scenario rejects unbounded or malformed options before invoking authority',()=>{
  for(const config of [{maxTicks:Infinity},{maxTicks:3601},{seed:-1},{seed:1.2},{ids:['chad']},{settleTicks:0}])
    assert.throws(()=>runIllustrativeScenario({},config),/Invalid bounded scenario options/);
});

test('exact source executes complete legal approach, throw and both recoveries at60Hz',{skip:!nativeAvailable&&'Set FRWF2_NATIVE_SOURCE_ROOT and FRWF2_NATIVE_SOURCE_MANIFEST for actual-source integration.'},()=>{
  assert.equal(run.completeMovement,true);assert.equal(run.matchComplete,false);
  assert.equal(run.frames.length,run.tape.inputs.length+1);
  assert.ok(run.source.verifiedModules>2);
  assert.ok(run.summary.outcomes.some(e=>e.move==='gale_suplex'&&e.outcome==='hit'));
  assert.ok(run.summary.finalActors.every(a=>a.mode==='ready'));
  const phases=new Set(run.stages.map(s=>s.phase));
  for(const p of ['approach','settle','grip','throw','recovered'])assert.ok(phases.has(p),p);
  for(const [i,frame] of run.frames.entries()){
    assert.equal(frame.tick,i);assert.equal(frame.time_s,i/60);
    assert.equal(frame.source_frame,null);assert.equal(frame.training_eligible,false);
    assert.equal(frame.actors.length,2);assert.ok(frame.actors.every(a=>a.rootXZ.every(Number.isFinite)));
  }
  const presses=run.tape.inputs.flatMap(row=>Object.values(row.commands).filter(c=>c.act));
  assert.deepEqual(presses.map(c=>c.act),['grapple','throw']);
  assert.ok(run.record.fighters.every(f=>f.control==='proxy'));
  assert.equal(run.record.result,null);
});

test('second native run matches every complete state, event and incremental record',{skip:!nativeAvailable&&'Actual-source integration fixture not supplied.'},()=>{
  const proof=replayNativeTape(runtime,run);
  assert.equal(proof.deterministic,true);assert.equal(proof.stateSamplesMatched,run.frames.length);
  assert.match(proof.fullStateTimelineSha256,/^[a-f0-9]{64}$/);
});

test('native tape discontinuity and altered event claims are rejected',{skip:!nativeAvailable&&'Actual-source integration fixture not supplied.'},()=>{
  const discontinuous=structuredClone(run);discontinuous.tape.inputs[4].tick++;
  assert.throws(()=>replayNativeTape(runtime,discontinuous),/Noncontiguous native tape/);
  const changed=structuredClone(run);changed.events.find(e=>e.outcome==='hit').outcome='miss';
  assert.throws(()=>replayNativeTape(runtime,changed),/Native replay differs/);
});
