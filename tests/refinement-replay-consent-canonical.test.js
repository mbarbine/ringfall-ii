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
