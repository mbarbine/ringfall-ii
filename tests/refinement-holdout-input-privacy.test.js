// tests/refinement-holdout-input-privacy.test.js — Refuse aliased inputs and keep malformed private bytes out of diagnostic logs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, linkSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script=fileURLToPath(new URL('../tools/refinement-holdout-compare.mjs',import.meta.url));
const marker='synthetic_private_holdout_marker';
function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'frwf-holdout-private-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const first=join(dir,'baseline.json'),second=join(dir,'candidate.json'),output=join(dir,'pin.json');
  writeFileSync(first,'{}',{mode:0o600});writeFileSync(second,'{}',{mode:0o600});
  const run=(baseline=first,candidate=second)=>spawnSync(process.execPath,[script,'--action','pin','--baseline-plan',baseline,'--candidate-plan',candidate,'--output',output],{encoding:'utf8',timeout:5000});
  return {dir,first,second,output,run};
}
function denied(result,output,pattern){
  assert.equal(result.error,undefined);assert.equal(result.signal,null);assert.notEqual(result.status,0);
  assert.match(result.stderr,pattern);assert(!result.stderr.includes(marker));assert(!result.stdout.includes(marker));
  assert(!existsSync(output));
}

test('malformed private baseline input is rejected without disclosing its bytes',t=>{
  const {first,output,run}=fixture(t);writeFileSync(first,marker);
  denied(run(),output,/Malformed holdout input JSON/);
  assert.equal(readFileSync(first,'utf8'),marker);
});
test('malformed candidate input is sanitized after reading an ordinary private baseline',t=>{
  const {second,output,run}=fixture(t);writeFileSync(second,marker);
  denied(run(),output,/Malformed holdout input JSON/);
});
test('a hardlinked baseline is rejected before its malformed content is decoded',t=>{
  const {dir,first,output,run}=fixture(t);writeFileSync(first,marker);
  const alias=join(dir,'alias.json');linkSync(first,alias);
  denied(run(alias),output,/Private bounded input required/);
  assert.equal(statSync(first).nlink,2);assert.equal(readFileSync(first,'utf8'),marker);
});
test('a hardlinked candidate is rejected even when its content is valid JSON',t=>{
  const {dir,second,output,run}=fixture(t);
  const alias=join(dir,'alias.json');linkSync(second,alias);
  denied(run(undefined,alias),output,/Private bounded input required/);
  assert.equal(statSync(second).nlink,2);assert.equal(readFileSync(second,'utf8'),'{}');
});
test('a symlink is still rejected without reading or mutating its target',t=>{
  const {dir,first,output,run}=fixture(t);writeFileSync(first,marker);
  const alias=join(dir,'alias.json');symlinkSync(first,alias);
  denied(run(alias),output,/ELOOP|symlink/);
  assert.equal(readFileSync(first,'utf8'),marker);
});
