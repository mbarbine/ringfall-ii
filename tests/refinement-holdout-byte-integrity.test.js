// tests/refinement-holdout-byte-integrity.test.js — Reject lossy decoding before evaluating private holdouts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const script=fileURLToPath(new URL('../tools/refinement-holdout-compare.mjs',import.meta.url));
for(const target of ['baseline','candidate']){
  test(`invalid UTF-8 in ${target} JSON is rejected before holdout evaluation`,t=>{
    const dir=mkdtempSync(join(tmpdir(),'frwf-holdout-bytes-'));
    t.after(()=>rmSync(dir,{recursive:true,force:true}));
    const baseline=join(dir,'baseline.json'),candidate=join(dir,'candidate.json'),output=join(dir,'pin.json');
    const bytes=Buffer.concat([Buffer.from('{"private":"'),Buffer.from([0xc3,0x28]),Buffer.from('"}')]);
    const invalid=target==='baseline'?baseline:candidate;
    writeFileSync(baseline,'{}',{mode:0o600});writeFileSync(candidate,'{}',{mode:0o600});writeFileSync(invalid,bytes);
    const r=spawnSync(process.execPath,[script,'--action','pin','--baseline-plan',baseline,'--candidate-plan',candidate,'--output',output],{encoding:'utf8',timeout:5000});
    assert.equal(r.error,undefined);assert.equal(r.signal,null);assert.notEqual(r.status,0);
    assert.match(r.stderr,/Malformed holdout input JSON/);assert.equal(r.stdout,'');
    assert.equal(existsSync(output),false);assert.deepEqual(readFileSync(invalid),bytes);
  });
}
