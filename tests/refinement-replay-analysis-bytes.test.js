// tests/refinement-replay-analysis-bytes.test.js — Bind analysis to the admitted bytes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { analyzeReplay } from '../tools/replay-analysis.mjs';
import { REPLAY_RETENTION_MS } from '../src/replay-tape.js';

const revision = 'a'.repeat(40), createdAt = 10000;
const result = {winner:0,team:null,method:'Pinfall',tick:1};
const tape = {schema:1,kind:'command-replay',id:'analysis-bytes',v:39,
  createdAt,expiresAt:createdAt+REPLAY_RETENTION_MS,options:{ids:['chad','dale'],rules:39,seed:7},initial:'{}',through:1,
  terminal:JSON.stringify({version:39,tick:1,phase:'result',result}),result,changes:[],highlights:[]};
const fresh = () => createdAt+1;
const digest = raw => createHash('sha256').update(raw).digest('hex');
const attestation = raw => ({schema:1,scope:'replay-refinement',allHumanSeats:true,revision,tapeSha256:digest(raw),split:'holdout'});
const rawTape = () => Buffer.from(JSON.stringify(tape));
const reach = Error('Authority boundary reached');
const options = (raw,now=fresh) => ({revision,now,attestation:attestation(raw),
  authority:{currentRules:39,createMatch(){throw reach;}}});
function encodedActor(sequence) {
  const raw=rawTape(), token=Buffer.from('chad'), at=raw.indexOf(token);
  assert(at>=0);
  return Buffer.concat([raw.subarray(0,at),Buffer.from('ch'),Buffer.from(sequence),Buffer.from('ad'),raw.subarray(at+token.length)]);
}
for(const [label,sequence] of [['continuation',[0x80]],['surrogate',[0xed,0xa0,0x80]],['truncated',[0xe2,0x82]]]) {
  test(`direct analysis rejects attested malformed ${label} bytes before authority`,()=>{
    const raw=encodedActor(sequence);
    assert.throws(()=>analyzeReplay(raw,options(raw)),/Invalid UTF-8 replay bytes/);
  });
}
for(const sequence of [[0xef,0xbf,0xbd],[0xf0,0x9f,0x98,0x80]]) {
  test(`valid UTF-8 reaches authority (${sequence.join(',')})`,()=>{
    const raw=encodedActor(sequence);
    assert.throws(()=>analyzeReplay(raw,options(raw)),error=>error===reach);
  });
}
test('clock callback cannot change the provenance digest of parsed bytes',()=>{
  const raw=rawTape(), opts=options(raw,()=>{raw.fill(0);return fresh();});
  assert.throws(()=>analyzeReplay(raw,opts),error=>error===reach);
});
test('a digest for bytes modified by a clock callback cannot authorize the earlier tape',()=>{
  const raw=rawTape(), altered=Buffer.alloc(raw.length), opts=options(altered,()=>{raw.fill(0);return fresh();});
  assert.throws(()=>analyzeReplay(raw,opts),/Consent attestation does not match replay and revision/);
});
