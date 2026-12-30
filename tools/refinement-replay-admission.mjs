// tools/refinement-replay-admission.mjs — Verify short-lived, producer-attested player evidence.
import { createHash, createPublicKey, createPrivateKey, sign, verify } from 'node:crypto';
import { analyzeRefinement, developmentMotion } from './refinement-cohorts.mjs';

export const REPLAY_EVIDENCE_TTL_MS = 12 * 60 * 60 * 1000;
const domain = 'frwf2.replay-refinement.v1\n';
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const hex = (v, n = 64) => typeof v === 'string' && v.length === n && /^[a-f0-9]+$/.test(v);
const int = (v, min, max) => Number.isSafeInteger(v) && v >= min && v <= max;
const time = v => int(v, 0, Number.MAX_SAFE_INTEGER - REPLAY_EVIDENCE_TTL_MS);
const hash = v => createHash('sha256').update(v).digest('hex');
const axes = {
  input: ['keyboard','touch','gamepad','mixed'], device: ['desktop','phone','tablet'],
  motion: ['standard','reduced'], network: ['local','low','medium','high'],
  skill: ['new','returning','experienced'], region: ['africa','asia','europe','north-america','oceania','south-america'],
  accessibility: ['standard','adapted','unknown'],
};
const word = v => typeof v === 'string' && /^[a-z][a-z0-9_-]{0,95}$/.test(v);
const moveId = v => typeof v === 'string' && /^[a-z][a-z0-9_]{0,95}$/.test(v);
const canonical = v => Array.isArray(v) ? v.map(canonical) : object(v) ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])) : v;
const json = v => JSON.stringify(canonical(v));
const message = v => Buffer.from(domain + json(v));
function keyOf(value, kind) {
  const key = value?.type === kind ? value : kind === 'private' ? createPrivateKey(value) : createPublicKey(value);
  if (key.type !== kind || key.asymmetricKeyType !== 'ed25519') throw Error('Ed25519 producer key required');
  return key;
}
// The optional extension is confined to the local replay producer. Absent
// fields stay absent so signatures on earlier evidence remain valid.
function projectMotion(row, fighters) {
  if (!Object.hasOwn(row, 'motion')) return {};
  const m = row.motion, r = row.record;
  if (row.split !== 'development' || row.replayEvidence.origin !== 'reconstructed-local' ||
      r.rules !== 39 || r.mode !== 'singles' || fighters.length !== 2 ||
      fighters[0].control !== 'human' || fighters[1].control !== 'cpu' ||
      !object(m) || m.v !== 1 || !int(m.exchanges, 1, 2 * r.lengthTicks) ||
      !int(m.short, 0, m.exchanges) || !int(m.starts, 0, m.exchanges) ||
      !int(m.recoveries, 0, m.exchanges) ||
      !int(m.startToResolutionTicks, 0, m.starts * r.lengthTicks) ||
      !int(m.resolutionToReadyTicks, 0, m.recoveries * r.lengthTicks))
    throw Error('Invalid replay motion counters');
  const { v, exchanges, short, starts, startToResolutionTicks, recoveries, resolutionToReadyTicks } = m;
  return { motion: { v, exchanges, short, starts, startToResolutionTicks, recoveries, resolutionToReadyTicks } };
}
function project(row) {
  const e = row?.replayEvidence, r = row?.record;
  if (row?.source !== 'player' || row.consent !== true || !['development','holdout'].includes(row.split) ||
      !hex(e?.revision,40) || !hex(e?.tapeSha256) || !time(e?.expiresAt) || e.expiresAt < REPLAY_EVIDENCE_TTL_MS ||
      !['reconstructed-local','reconstructed-authority'].includes(e.origin) || row.sampleId !== hash(e.revision+':'+e.tapeSha256)) throw Error('Invalid replay identity');
  if (r?.schema !== 'frwf2.match-telemetry' || r.v !== 1 || !int(r.rules,1,100000) ||
      !['rookie','normal','hard'].includes(r.difficulty) || !word(r.difficultyTable) || !word(r.venue) || !word(r.mode) ||
      !int(r.lengthTicks,1,25200) || !Array.isArray(r.fighters) || r.fighters.length < 2 || r.fighters.length > 4 || !object(r.result)) throw Error('Invalid replay telemetry');
  const slots = new Set();
  const fighters = r.fighters.map(f => {
    if (!int(f?.slot,0,r.fighters.length-1) || slots.has(f.slot) || !['human','cpu'].includes(f.control) || !object(f.stats?.attempts)) throw Error('Invalid replay seat');
    slots.add(f.slot);
    const attempts = Object.entries(f.stats.attempts);
    if (attempts.length>240 || attempts.some(([k,v])=>!moveId(k)||['constructor','prototype'].includes(k)||!int(v,0,36000))) throw Error('Invalid replay counters');
    return {slot:f.slot,control:f.control,stats:{attempts:Object.fromEntries(attempts)}};
  }).sort((a,b)=>a.slot-b.slot);
  if (!fighters.some(f=>f.control==='human') || (r.result.winner!==null && !slots.has(r.result.winner))) throw Error('Invalid replay outcome');
  return {sampleId:row.sampleId,source:'player',split:row.split,consent:true,
    ...projectMotion(row, fighters),
    context:Object.fromEntries(Object.entries(axes).map(([k,a])=>[k,a.includes(row.context?.[k])?row.context[k]:'unknown'])),
    record:{schema:r.schema,v:r.v,rules:r.rules,difficulty:r.difficulty,difficultyTable:r.difficultyTable,venue:r.venue,mode:r.mode,lengthTicks:r.lengthTicks,fighters,result:{winner:r.result.winner}},
    replayEvidence:{revision:e.revision,tapeSha256:e.tapeSha256,expiresAt:e.expiresAt,origin:e.origin}};
}
function windowValid(row, issuedAt, now) {
  const expiresAt=row.replayEvidence.expiresAt, createdAt=expiresAt-REPLAY_EVIDENCE_TTL_MS;
  return time(issuedAt)&&time(now)&&issuedAt>=createdAt&&issuedAt<=now&&now<expiresAt;
}
// Invoke only in a trusted producer AFTER reconstructing the tape, verifying consent
// for every human seat, and assigning an independent participant/cohort split.
export function sealReplayObservation(row,{privateKey,consentReceiptSha256,allHumanSeats,issuedAt=Date.now()}) {
  const observation=project(row);
  if (allHumanSeats!==true||!hex(consentReceiptSha256)||!windowValid(observation,issuedAt,issuedAt)) throw Error('Verified current consent receipt required');
  const payload={schema:1,scope:'replay-refinement',allHumanSeats:true,consentReceiptSha256,issuedAt,observation};
  return {source:'signed-replay-player',payload,signature:sign(null,message(payload),keyOf(privateKey,'private')).toString('base64url')};
}
export function verifyReplayObservation(envelope,{publicKey,revision,rules,tableVersion,now=Date.now()}) {
  if (!object(envelope)||envelope.source!=='signed-replay-player'||!object(envelope.payload)||typeof envelope.signature!=='string'||!/^[A-Za-z0-9_-]{86}$/.test(envelope.signature)) throw Error('Invalid signed replay envelope');
  if (Buffer.byteLength(JSON.stringify(envelope))>65536) throw Error('Replay envelope exceeds budget');
  const p=envelope.payload, observation=project(p.observation);
  if (p.schema!==1||p.scope!=='replay-refinement'||p.allHumanSeats!==true||!hex(p.consentReceiptSha256)||!windowValid(observation,p.issuedAt,now)) throw Error('Replay consent or retention invalid');
  const expected={source:'signed-replay-player',payload:{schema:1,scope:p.scope,allHumanSeats:true,consentReceiptSha256:p.consentReceiptSha256,issuedAt:p.issuedAt,observation},signature:envelope.signature};
  const signature=Buffer.from(envelope.signature,'base64url');
  if (signature.toString('base64url')!==envelope.signature||json(expected)!==json(envelope)||!verify(null,message(expected.payload),keyOf(publicKey,'public'),signature)) throw Error('Replay producer signature invalid');
  if (observation.replayEvidence.revision!==revision||observation.record.rules!==rules||observation.record.difficultyTable!==tableVersion) throw Error('Replay dataset identity mismatch');
  return observation;
}
// The operational CLI uses this boundary; the original pure analyzer remains
// available for controlled fixtures. Unsigned client rows never earn consent.
export function analyzeAdmittedRefinement(dataset,{publicKey=null,now=Date.now}={}) {
  if (!Array.isArray(dataset?.rows)||dataset.rows.length>20000) throw Error('Invalid bounded dataset');
  const rows=[],counts={verified:0,unsigned:0,expired:0},startedAt=now();let deadline=Infinity,producerKey=null;
  const motionBySample = new Map();
  if(!time(startedAt))throw Error('Invalid analysis clock');
  for (const row of dataset.rows) {
    if (row?.source==='player'||row?.source==='unverified-client') {counts.unsigned++;continue;}
    if (row?.source!=='signed-replay-player') {rows.push(row);continue;}
    if (!publicKey) throw Error('Trusted replay producer public key required');
    producerKey??=keyOf(publicKey,'public');
    // Expired evidence is not re-signed or renewed. Check authenticity at the
    // original issued time before counting it as a legitimate expired row.
    const expiry=row.payload?.observation?.replayEvidence?.expiresAt;
    const observed=verifyReplayObservation(row,{publicKey:producerKey,revision:dataset.revision,rules:dataset.rules,tableVersion:dataset.tableVersion,now:time(expiry)&&expiry<=startedAt?row.payload.issuedAt:startedAt});
    if (observed.replayEvidence.expiresAt<=startedAt) {counts.expired++;continue;}
    deadline=Math.min(deadline,observed.replayEvidence.expiresAt);counts.verified++;
    const {replayEvidence,motion,...projected}=observed;rows.push(projected);
    if (motionBySample.has(observed.sampleId) && json(motionBySample.get(observed.sampleId)) !== json(motion))
      throw Error('Conflicting duplicate replay motion');
    motionBySample.set(observed.sampleId, motion);
  }
  const report=analyzeRefinement({...dataset,rows});
  report.player.development.motion = developmentMotion([...motionBySample.values()].filter(Boolean));
  const finishedAt=now();
  if (!time(finishedAt)||finishedAt<startedAt) throw Error('Analysis clock invalid or regressed');
  if (finishedAt>=deadline) throw Error('Replay evidence expired during analysis');
  report.excluded+=counts.unsigned+counts.expired;
  return {report:{...report,replayAdmission:counts,sourceBoundary:'Player rows require a trusted Ed25519 producer assertion of replay reconstruction and all-seat consent. A signature does not independently establish consent, original match authenticity, or independent participant splits. Scheduled proxy provenance remains producer-attested. No player identity is emitted.'},deadline:Number.isFinite(deadline)?deadline:null};
}
