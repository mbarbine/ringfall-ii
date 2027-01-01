// tests/refinement-replay-consent-canonical.test.js — One signature must identify one consent receipt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { produceLocalReplay, consentMessage } from '../tools/refinement-replay-producer.mjs';
import { REPLAY_RETENTION_MS, validateReplayTape } from '../src/replay-tape.js';

const revision = 'a'.repeat(40), createdAt = 10000, expiresAt = createdAt + REPLAY_RETENTION_MS;
const result = {winner:0, team:null, method:'Pinfall', tick:1};
const tape = validateReplayTape({schema:1,kind:'command-replay',id:'consent-encoding-fixture',v:39,
  createdAt,expiresAt,options:{ids:['chad','dale'],rules:39,seed:7},initial:'{}',through:1,
  terminal:JSON.stringify({version:39,tick:1,phase:'result',result}),result,changes:[],highlights:[]},39);
const bytes = Buffer.from(JSON.stringify(tape));
const consent = generateKeyPairSync('ed25519'), producer = generateKeyPairSync('ed25519');
const hash = value => createHash('sha256').update(value).digest('hex');
const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])) : value;
const payload = {schema:1,scope:'local-replay-refinement',origin:'authenticated-local',revision,
  tapeSha256:hash(bytes),createdAt,expiresAt,split:'holdout',consentId:'b'.repeat(64),humanSeats:[0],issuedAt:createdAt,context:{input:'touch'}};
const signature = sign(null,consentMessage(payload),consent.privateKey).toString('base64url');
const receipt = {payload,signature};
const digest = hash(JSON.stringify(canonical(receipt)));
const opts = (receipt,consentStatus) => ({revision,authority:{currentRules:39},receipt,
  consentPublicKey:consent.publicKey,producerPrivateKey:producer.privateKey,consentStatus,now:()=>createdAt+1});

test('canonical signature reaches independent withdrawal lookup with original digest',async()=>{
  const calls=[];
  await assert.rejects(produceLocalReplay(bytes,opts(receipt,async entry=>{calls.push(entry);return 'withdrawn';})),/Consent withdrawn or unavailable/);
  assert.equal(calls.length,1);
  assert.equal(calls[0].receiptSha256,digest);
});

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const last = alphabet.indexOf(signature.at(-1));
assert.equal(last%16,0);
for(let offset=1;offset<16;offset++){
  test(`reject equivalent noncanonical consent signature encoding ${offset} before lookup`,async()=>{
    const alias={payload,signature:signature.slice(0,-1)+alphabet[last+offset]};
    assert.deepEqual(Buffer.from(alias.signature,'base64url'),Buffer.from(signature,'base64url'));
    assert.notEqual(hash(JSON.stringify(canonical(alias))),digest);
    const calls=[];
    await assert.rejects(produceLocalReplay(bytes,opts(alias,async entry=>{calls.push(entry);return 'withdrawn';})),/Consent authority signature invalid/);
    assert.equal(calls.length,0);
  });
}

test('canonical signature with changed consent payload still fails authentication',async()=>{
  let calls=0;
  await assert.rejects(produceLocalReplay(bytes,opts({...receipt,payload:{...payload,split:'development'}},async()=>{calls++;return 'withdrawn';})),/Consent authority signature invalid/);
  assert.equal(calls,0);
});

// Sign the original bytes, including malformed encodings, to isolate the decoding boundary.
const actorToken = Buffer.from('"chad"');
const actorOffset = bytes.indexOf(actorToken);
assert(actorOffset >= 0);
function encodedTape(actorBytes) {
  return Buffer.concat([bytes.subarray(0,actorOffset),Buffer.from('"ch'),actorBytes,Buffer.from('ad"'),bytes.subarray(actorOffset+actorToken.length)]);
}
function signedBytes(raw) {
  const body={...payload,tapeSha256:hash(raw)};
  return {payload:body,signature:sign(null,consentMessage(body),consent.privateKey).toString('base64url')};
}
for(const [name,sequence] of [
  ['lone continuation',[0x80]],
  ['overlong encoding',[0xc0,0xaf]],
  ['encoded surrogate',[0xed,0xa0,0x80]],
  ['truncated sequence',[0xe2,0x82]],
  ['out of range code point',[0xf4,0x90,0x80,0x80]],
  ['invalid leading byte',[0xff]],
]) {
  test(`reject ${name} in signed raw replay bytes before consent lookup`,async()=>{
    const raw=encodedTape(Buffer.from(sequence));
    // The legacy lossy decode yields parseable JSON and a structurally valid tape.
    assert.doesNotThrow(()=>validateReplayTape(JSON.parse(raw.toString('utf8')),39));
    let calls=0;
    await assert.rejects(produceLocalReplay(raw,opts(signedBytes(raw),async()=>{calls++;return 'withdrawn';})),/Invalid UTF-8 replay bytes/);
    assert.equal(calls,0);
  });
}
for(const [name,sequence] of [['literal replacement character',[0xef,0xbf,0xbd]],['valid multibyte character',[0xc3,0xa9]]]) {
  test(`accept ${name} at UTF-8 preflight with the original signed digest`,async()=>{
    const raw=encodedTape(Buffer.from(sequence)), signed=signedBytes(raw), calls=[];
    await assert.rejects(produceLocalReplay(raw,opts(signed,async entry=>{calls.push(entry);return 'withdrawn';})),/Consent withdrawn or unavailable/);
    assert.equal(calls.length,1);
    assert.equal(calls[0].tapeSha256,hash(raw));
  });
}
