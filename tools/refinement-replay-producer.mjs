// tools/refinement-replay-producer.mjs — Local replay producer, separate consent authority and expiring managed evidence.
import { createHash, createPublicKey, verify } from 'node:crypto';
import { analyzeReplay } from './replay-analysis.mjs';
import { sealReplayObservation, verifyReplayObservation } from './refinement-replay-admission.mjs';
import { validateReplayTape, replayAvailable, MAX_REPLAY_BYTES } from '../src/replay-tape.js';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])])) : value;
const json = value => JSON.stringify(canonical(value));
const hex = (value, length) => typeof value === 'string' && value.length === length && /^[a-f0-9]+$/.test(value);
const axes = ['input','device','motion','network','skill','region','accessibility'];
const key = value => {
  const k = value?.type === 'public' ? value : createPublicKey(value);
  if (k.type !== 'public' || k.asymmetricKeyType !== 'ed25519') throw Error('Ed25519 consent authority required');
  return k;
};
export const consentMessage = payload => Buffer.from('frwf2.local-replay-consent.v1\n' + json(payload));

// The consent authority must establish provenance, exact human seats, consent and independent split before signing.
// No client-facing endpoint should expose the producer or its signing key.
export async function produceLocalReplay(bytes, { revision, authority, telemetry, highlights, receipt, consentPublicKey, producerPrivateKey, consentStatus, now = Date.now }) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength > MAX_REPLAY_BYTES || !hex(revision,40) || typeof consentStatus !== 'function') throw Error('Bounded tape and trusted live consent verifier required');
  const snapshot = Buffer.from(bytes);
  // Signed raw bytes must decode without replacement or normalization.
  let decoded;
  try { decoded = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(snapshot); }
  catch { throw Error('Invalid UTF-8 replay bytes'); }
  const tape = validateReplayTape(JSON.parse(decoded), authority.currentRules);
  const started = now();
  let lastSeen = started;
  const monotonicNow = () => {
    const at = now();
    if (!Number.isSafeInteger(at) || at < lastSeen) throw Error('Replay clock regressed or invalid');
    lastSeen = at;
    return at;
  };
  if (!Number.isSafeInteger(started) || tape.kind !== 'command-replay' || !replayAvailable(tape, started)) throw Error('Replay expired or incomplete');
  // Detach signed fields before any await; reject oversized authority receipts.
  const encoded = JSON.stringify(receipt);
  if (!encoded || Buffer.byteLength(encoded) > 8192) throw Error('Invalid bounded consent receipt');
  receipt = JSON.parse(encoded);
  const p = receipt.payload;
  if (!p || p.schema !== 1 || p.scope !== 'local-replay-refinement' || p.origin !== 'authenticated-local' || p.revision !== revision || p.tapeSha256 !== hash(snapshot) || p.createdAt !== tape.createdAt || p.expiresAt !== tape.expiresAt || !['development','holdout'].includes(p.split) || !hex(p.consentId,64) || !Array.isArray(p.humanSeats) || p.humanSeats.length !== 1 || p.humanSeats[0] !== 0 || !Number.isSafeInteger(p.issuedAt) || p.issuedAt < tape.createdAt || p.issuedAt > started) throw Error('Consent receipt identity mismatch');
  if (!p.context || typeof p.context !== 'object' || Array.isArray(p.context) || Object.entries(p.context).some(([k,v]) => !axes.includes(k) || typeof v !== 'string' || !/^[a-z-]{1,32}$/.test(v))) throw Error('Invalid consent context');
  const expected = {schema:1,scope:p.scope,origin:p.origin,revision,tapeSha256:p.tapeSha256,createdAt:p.createdAt,expiresAt:p.expiresAt,split:p.split,consentId:p.consentId,humanSeats:[0],issuedAt:p.issuedAt,context:p.context};
  if (typeof receipt.signature !== 'string' || !/^[A-Za-z0-9_-]{86}$/.test(receipt.signature) || Buffer.from(receipt.signature,'base64url').toString('base64url') !== receipt.signature || json(receipt) !== json({payload:expected,signature:receipt.signature}) || !verify(null,consentMessage(expected),key(consentPublicKey),Buffer.from(receipt.signature,'base64url'))) throw Error('Consent authority signature invalid');
  const producerPublicKey = key(createPublicKey(producerPrivateKey));
  if (producerPublicKey.export({type:'spki',format:'der'}).equals(key(consentPublicKey).export({type:'spki',format:'der'}))) throw Error('Separate consent and producer keys required');
  const receiptDigest = hash(json(receipt));
  const check = async () => {
    const before = monotonicNow();
    if (!replayAvailable(tape,before) || before < started) throw Error('Replay expired or clock regressed');
    if (await consentStatus({consentId:p.consentId,receiptSha256:receiptDigest,tapeSha256:p.tapeSha256,revision}) !== 'active') throw Error('Consent withdrawn or unavailable');
    const after = monotonicNow();
    if (!replayAvailable(tape,after) || after < before) throw Error('Replay expired or clock regressed');
    return after;
  };
  await check();
  const report = analyzeReplay(snapshot,{revision,authority,telemetry,highlights,now:monotonicNow,attestation:{schema:1,scope:'replay-refinement',allHumanSeats:true,revision,tapeSha256:p.tapeSha256,split:p.split,context:p.context}});
  const row = report.training;
  if (!row || row.record.mode === 'online' || row.record.fighters.filter(f => f.control === 'human').map(f => f.slot).join(',') !== '0' || row.replayEvidence.expiresAt !== p.expiresAt) throw Error('Unsupported local seat provenance');
  const issuedAt = await check();
  const envelope = sealReplayObservation(row,{privateKey:producerPrivateKey,consentReceiptSha256:receiptDigest,allHumanSeats:true,issuedAt});
  verifyReplayObservation(envelope,{publicKey:producerPublicKey,revision,rules:row.record.rules,tableVersion:row.record.difficultyTable,now:monotonicNow()});
  return envelope;
}

// Dedicated private SQLite database, never a shared gameplay database. Store only the minimized envelope.
// secure_delete removes deleted cell content from this database; backups, filesystem and source tapes need separate lifecycle controls.
export function createReplayEvidenceStore(db) {
  db.exec('PRAGMA journal_mode=DELETE; PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS replay_evidence (id TEXT PRIMARY KEY, consent_digest TEXT NOT NULL, expires_at INTEGER NOT NULL, envelope TEXT NOT NULL) STRICT; CREATE INDEX IF NOT EXISTS replay_evidence_expiry ON replay_evidence(expires_at); CREATE INDEX IF NOT EXISTS replay_evidence_consent ON replay_evidence(consent_digest); CREATE TABLE IF NOT EXISTS replay_revocation (consent_digest TEXT PRIMARY KEY, expires_at INTEGER NOT NULL) STRICT; CREATE TABLE IF NOT EXISTS replay_clock (id INTEGER PRIMARY KEY CHECK(id=1), seen_at INTEGER NOT NULL) STRICT; INSERT OR IGNORE INTO replay_clock VALUES(1,0);');
  const purge = db.prepare('DELETE FROM replay_evidence WHERE expires_at <= ?');
  const revoke = db.prepare('DELETE FROM replay_evidence WHERE consent_digest = ?');
  const blocked = db.prepare('SELECT 1 FROM replay_revocation WHERE consent_digest = ?');
  const tombstone = db.prepare('INSERT INTO replay_revocation(consent_digest,expires_at) VALUES(?,?) ON CONFLICT(consent_digest) DO UPDATE SET expires_at=max(expires_at,excluded.expires_at)');
  const expiredRevocations = db.prepare('DELETE FROM replay_revocation WHERE expires_at <= ?');
  const get = db.prepare('SELECT envelope FROM replay_evidence WHERE expires_at > ? ORDER BY id');
  const insert = db.prepare('INSERT INTO replay_evidence(id,consent_digest,expires_at,envelope) VALUES(?,?,?,?) ON CONFLICT(id) DO NOTHING');
  const read = db.prepare('SELECT envelope FROM replay_evidence WHERE id = ?');
  const maxExpiry = db.prepare('SELECT max(expires_at) AS expiry FROM replay_evidence WHERE consent_digest = ?');
  const nextDeadline = db.prepare('SELECT min(expiry) AS expiry FROM (SELECT min(expires_at) AS expiry FROM replay_evidence UNION ALL SELECT min(expires_at) AS expiry FROM replay_revocation)');
  const seen = db.prepare('SELECT seen_at FROM replay_clock WHERE id=1'), advance = db.prepare('UPDATE replay_clock SET seen_at=? WHERE id=1');
  const clock = value => { if (!Number.isSafeInteger(value) || value < 0) throw Error('Invalid retention clock'); return value; };
  const transaction = (at, action) => {
    db.exec('BEGIN IMMEDIATE');
    try {
      if (at < seen.get().seen_at) throw Error('Retention clock regressed');
      advance.run(at);
      const deleted = purge.run(at).changes; expiredRevocations.run(at);
      const result = action(deleted); db.exec('COMMIT'); return result;
    } catch (error) { db.exec('ROLLBACK'); throw error; }
  };
  return {
    put(envelope, verification) {
      const at = clock(verification.now ?? Date.now());
      // A rejected admission must not undo an independently observed retention cutoff.
      // Database failures still roll back the complete transaction.
      const result = transaction(at, () => {
        let row, serialized;
        try {
          row = verifyReplayObservation(envelope,{...verification,now:at});
          serialized = json(envelope);
        } catch (error) { return {error}; }
        const id = row.sampleId;
        if (blocked.get(envelope.payload.consentReceiptSha256)) return {error:Error('Consent revoked')};
        const prior = read.get(id);
        if (prior && prior.envelope !== serialized) return {error:Error('Conflicting replay evidence')};
        return {inserted:insert.run(id,envelope.payload.consentReceiptSha256,row.replayEvidence.expiresAt,serialized).changes === 1};
      });
      if (Object.hasOwn(result,'error')) throw result.error;
      return result.inserted;
    },
    purge(now = Date.now()) { return transaction(clock(now), deleted => deleted); },
    maintain(now = Date.now()) { return transaction(clock(now), deleted => ({deleted, nextExpiry:nextDeadline.get().expiry})); },
    // Trusted withdrawal feed supplies the original receipt expiry, never a new lifetime.
    revoke(digest, expiresAt, now = Date.now()) {
      const at = clock(now);
      if (!hex(digest,64) || !Number.isSafeInteger(expiresAt) || expiresAt <= at || expiresAt - at > 12*60*60*1000) throw Error('Invalid consent revocation');
      return transaction(at, () => { tombstone.run(digest,Math.max(expiresAt,maxExpiry.get(digest).expiry ?? 0)); return revoke.run(digest).changes; });
    },
    list(now = Date.now()) {
      const at = clock(now);
      // Commit the observed cutoff even when a surviving stored envelope cannot be decoded.
      const rows = transaction(at, () => get.all(at));
      try { return rows.map(row => JSON.parse(row.envelope)); }
      catch { throw Error('Stored replay evidence is malformed'); }
    },
  };
}
