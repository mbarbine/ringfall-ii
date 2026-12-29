// tests/refinement-cycle-input-integrity.test.js — Private malformed input must not leak or normalize.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runRefinementCycle } from '../tools/refinement-cycle.mjs';
const marker='SYNTHETIC_PRIVATE_MARKER';
const slot='2026-12-27T00:00:00Z',at=Date.parse(slot)+1000;
const revision='a'.repeat(40);
const fixture=()=>({schema:1,revision,rules:39,tableVersion:'cpu-diff-v1',rows:[]});
const script=fileURLToPath(new URL('../tools/refinement-cycle.mjs',import.meta.url));
function setup(t,bytes){
  const dir=mkdtempSync(join(tmpdir(),'frwf-cycle-private-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const input=join(dir,'input.json'),output=join(dir,'receipt.json');
  writeFileSync(input,bytes,{mode:0o600});
  return {dir,input,output,run:()=>runRefinementCycle({input,output,slot,now:()=>at}),cli:()=>spawnSync(process.execPath,[script,'--input',input,'--output',output,'--slot',slot],{encoding:'utf8',timeout:5000})};
}
function rejected(f){
  assert.throws(f.run,e=>e.message==='Invalid private dataset JSON'&&!String(e.stack).includes(marker));
  assert.equal(existsSync(f.output),false);
  assert.deepEqual(readdirSync(f.dir),['input.json']);
}
test('API malformed JSON rejects without including private source bytes',t=>{
  rejected(setup(t,marker+' invalid JSON'));
});
test('CLI malformed JSON fails without printing private input bytes or publishing a receipt',t=>{
  const f=setup(t,marker+' invalid JSON'),r=f.cli();
  assert.notEqual(r.status,0);assert.equal(r.stdout,'');
  assert(!r.stderr.includes(marker));assert.match(r.stderr,/Invalid private dataset JSON/);
  assert.equal(existsSync(f.output),false);
});
test('invalid UTF-8 inside an otherwise valid JSON string is not normalized into admitted evidence',t=>{
  const prefix=JSON.stringify({...fixture(),extra:''}).slice(0,-2);
  rejected(setup(t,Buffer.concat([Buffer.from(prefix),Buffer.from([0xc3,0x28]),Buffer.from('"}')])));
});
test('UTF-8 BOM stays outside the accepted JSON contract and does not expose source bytes',t=>{
  rejected(setup(t,Buffer.concat([Buffer.from([0xef,0xbb,0xbf]),Buffer.from(JSON.stringify(fixture()))])));
});
test('well-formed UTF-8 preserves the exact input digest, private exclusive receipt and no promotion',t=>{
  const bytes=Buffer.from(JSON.stringify({...fixture(),extra:'valid UTF-8 café'})),f=setup(t,bytes),r=f.run();
  assert.equal(r.datasetSha256,createHash('sha256').update(bytes).digest('hex'));
  assert.equal(r.schedule.jobs.analysis.status,'passed');assert.equal(r.promotionAuthorized,false);
  assert.deepEqual(JSON.parse(readFileSync(f.output)),r);
  assert.equal(statSync(f.output).mode&0o777,0o600);
  assert.throws(f.run,/EEXIST/);assert.deepEqual(JSON.parse(readFileSync(f.output)),r);
});
