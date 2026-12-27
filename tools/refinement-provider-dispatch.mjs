// tools/refinement-provider-dispatch.mjs — Signed synthetic shard admission and billing reconciliation.
import { createHash, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const hex = (value, length) => typeof value === 'string' && value.length === length && /^[a-f0-9]+$/.test(value);
const int = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
const money = value => int(value, 0, 1_000_000_000_000);
const providerId = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,31}$/.test(value);
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);
const clock = value => int(value, 0, Number.MAX_SAFE_INTEGER);
const exact = (value, keys) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
function keyOf(value, kind) {
  const key = value?.type === kind ? value : kind === 'public' ? createPublicKey(value) : createPrivateKey(value);
  if (key.type !== kind || key.asymmetricKeyType !== 'ed25519') throw Error('Ed25519 key required');
  return key;
}
function claimOf(value) {
  if (!exact(value, ['plan','start','count','attempt','token','leaseUntil'])) throw Error('Invalid shard claim fields');
  const {plan,start,count,attempt,token,leaseUntil} = value;
  if (!hex(plan,64) || !int(start,0,1379) || start % 8 !== 0 || count !== Math.min(8,1380-start) ||
      !int(attempt,1,3) || !uuid(token) || !clock(leaseUntil)) throw Error('Invalid shard claim identity');
  return {plan,start,count,attempt,token,leaseUntil};
}
// Must remain identical to the budget ledger reservation identity.
const reservationKey = (job, provider) => hash(['frwf2.proxy-provider.v1',job.plan,job.start,job.count,job.attempt,job.token,provider]);
function commandOf(value) {
  if (!exact(value,['schema','kind','provider','revision','job','key','maxCostMicros']) ||
      value.schema !== 1 || value.kind !== 'frwf2.synthetic-provider-command' || !providerId(value.provider) ||
      !hex(value.revision,40) || !money(value.maxCostMicros)) throw Error('Invalid synthetic command');
  const job = claimOf(value.job);
  if (value.key !== reservationKey(job,value.provider)) throw Error('Reservation identity mismatch');
  return {schema:1,kind:value.kind,provider:value.provider,revision:value.revision,job,key:value.key,maxCostMicros:value.maxCostMicros};
}
function receiptOf(value) {
  if (!exact(value,['schema','kind','key','commandSha256','outcome','actualMicros','artifactSha256']) ||
      value.schema !== 1 || value.kind !== 'frwf2.synthetic-provider-receipt' || !hex(value.key,64) ||
      !hex(value.commandSha256,64) || !['submitted','passed','failed','not-submitted'].includes(value.outcome)) throw Error('Invalid provider receipt');
  const {outcome,actualMicros,artifactSha256} = value;
  if ((outcome === 'submitted' ? actualMicros !== null : !money(actualMicros)) ||
      (outcome === 'not-submitted' && actualMicros !== 0) ||
      (outcome === 'passed' ? !hex(artifactSha256,64) : artifactSha256 !== null)) throw Error('Invalid provider receipt outcome');
  return {schema:1,kind:value.kind,key:value.key,commandSha256:value.commandSha256,outcome,actualMicros,artifactSha256};
}
const message = (domain, payload) => Buffer.from(domain + '\n' + JSON.stringify(payload));
export const providerCommandMessage = payload => message('frwf2.provider.command.v1', commandOf(payload));
export const providerReceiptMessage = payload => message('frwf2.provider.receipt.v1', receiptOf(payload));
function signedEnvelope(value, publicKey, normalize, signingMessage) {
  if (!exact(value,['payload','signature']) || typeof value.signature !== 'string' || !/^[A-Za-z0-9_-]{86}$/.test(value.signature)) throw Error('Invalid signed provider envelope');
  const payload = normalize(value.payload), signature = Buffer.from(value.signature,'base64url');
  if (signature.toString('base64url') !== value.signature || !verify(null,signingMessage(payload),publicKey,signature)) throw Error('Provider envelope signature invalid');
  return {payload,signature:value.signature};
}
// Authenticate an envelope for lookup or terminal reconciliation, not execution authorization.
export function authenticateSyntheticCommand(command, {publicKey,provider}) {
  const result = signedEnvelope(command,keyOf(publicKey,'public'),commandOf,providerCommandMessage);
  if (result.payload.provider !== provider) throw Error('Synthetic command not authorized');
  return result;
}
// A trusted provider must independently enforce the cap and durably deduplicate the command key.
export function verifySyntheticCommand(command, {publicKey,provider,now=Date.now(),allowPaid=false}) {
  const result = authenticateSyntheticCommand(command,{publicKey,provider});
  const p = result.payload;
  if (!clock(now) || now >= p.job.leaseUntil || (p.maxCostMicros > 0 && allowPaid !== true)) throw Error('Synthetic command not authorized');
  return result;
}

// Authenticate terminal or submitted receipts independently of the command's execution deadline.
export function authenticateSyntheticReceipt(command,receipt,{provider,commandPublicKey,receiptPublicKey}) {
  const commandKey=keyOf(commandPublicKey,'public'),receiptKey=keyOf(receiptPublicKey,'public');
  if(commandKey.export({type:'spki',format:'der'}).equals(receiptKey.export({type:'spki',format:'der'})))throw Error('Separate command and receipt keys required');
  const verifiedCommand=authenticateSyntheticCommand(command,{publicKey:commandKey,provider});
  const verifiedReceipt=signedEnvelope(receipt,receiptKey,receiptOf,providerReceiptMessage);
  if(verifiedReceipt.payload.key!==verifiedCommand.payload.key||verifiedReceipt.payload.commandSha256!==hash(verifiedCommand))throw Error('Provider receipt does not bind this command');
  return {command:verifiedCommand,receipt:verifiedReceipt,receiptSha256:hash(verifiedReceipt)};
}

// No network calls, credentials or player data. The injected claim verifier is a trusted coordinator boundary.
// A failed reservation/receipt never grants another dispatch; ambiguous charges require independent reconciliation.
export function createSyntheticProviderDispatch({budget,provider,commandPrivateKey,receiptPublicKey,isCurrentClaim,verifyArtifact,allowPaid=false,now=Date.now,durableCommands=false}) {
  if (!providerId(provider) || !['reserve','submitted','settle'].every(k=>typeof budget?.[k]==='function') ||
      typeof isCurrentClaim !== 'function' || typeof verifyArtifact !== 'function' || typeof now !== 'function' || (durableCommands && !['reserveCommand','commandForToken'].every(k=>typeof budget?.[k]==='function'))) throw Error('Trusted provider dispatch dependencies required');
  const privateKey = keyOf(commandPrivateKey,'private'), publicKey = createPublicKey(privateKey), receiptKey = keyOf(receiptPublicKey,'public');
  if (publicKey.export({type:'spki',format:'der'}).equals(receiptKey.export({type:'spki',format:'der'}))) throw Error('Separate command and receipt keys required');
  return {
    prepare({job,revision,maxCostMicros}) {
      const p = commandOf({schema:1,kind:'frwf2.synthetic-provider-command',provider,revision,job:claimOf(job),key:reservationKey(job,provider),maxCostMicros});
      const at = now();
      if (!clock(at) || at >= p.job.leaseUntil || (p.maxCostMicros > 0 && allowPaid !== true) ||
          isCurrentClaim(Object.freeze({...p.job}),p.revision,at) !== true) throw Error('Current authorized synthetic claim required');
      const makeCommand = key => {
        if (key !== p.key) throw Error('Budget reservation key mismatch');
        const after = now();
        if (!clock(after) || after < at || after >= p.job.leaseUntil || isCurrentClaim(Object.freeze({...p.job}),p.revision,after) !== true) throw Error('Reserved claim is no longer current');
        return {payload:p,signature:sign(null,providerCommandMessage(p),privateKey).toString('base64url')};
      };
      const reservation = durableCommands ? budget.reserveCommand(p.job,p.provider,p.maxCostMicros,makeCommand) : budget.reserve(p.job,p.provider,p.maxCostMicros);
      if (reservation.key !== p.key) throw Error('Budget reservation key mismatch');
      if (reservation.dispatch !== true) return {dispatch:false,reason:reservation.reason,promotionAuthorized:false};
      // Legacy reservations stay locked on failure. The durable path publishes only after journal commit.
      const command = durableCommands ? reservation.command : makeCommand(reservation.key);
      return {dispatch:true,command,promotionAuthorized:false};
    },
    reconcile(command, receipt) {
      // Billing reconciliation remains valid after lease expiry; expired commands cannot start new work.
      const verifiedCommand = signedEnvelope(command,publicKey,commandOf,providerCommandMessage);
      const p = verifiedCommand.payload;
      const verifiedReceipt = signedEnvelope(receipt,receiptKey,receiptOf,providerReceiptMessage);
      const r = verifiedReceipt.payload;
      if (p.provider !== provider || r.key !== p.key || r.commandSha256 !== hash(verifiedCommand)) throw Error('Provider receipt does not bind this command');
      // Enforce the durable command identity here too, not only in the scheduler wrapper.
      // Legacy reservations without a journal remain reconcilable with their original signed receipt.
      const saved=typeof budget.commandForToken==='function'?budget.commandForToken(p.job.token):null;
      if(saved!==null){
        const prepared=authenticateSyntheticCommand(saved,{publicKey,provider});
        if(JSON.stringify(prepared)!==JSON.stringify(verifiedCommand))throw Error('Receipt command differs from durable command');
      }
      const receiptSha256 = hash(verifiedReceipt);
      if (r.outcome === 'submitted') return {recorded:budget.submitted(r.key,receiptSha256),outcome:r.outcome,artifactVerified:false,promotionAuthorized:false};
      // Preserve actual charges even when the claimed evaluation artifact fails independent validation.
      const recorded = budget.settle(r.key,{outcome:r.outcome,actualMicros:r.actualMicros,receiptSha256});
      let artifactVerified = false;
      if (r.outcome === 'passed') {
        try { artifactVerified = verifyArtifact(Object.freeze({...p,job:Object.freeze({...p.job})}),r.artifactSha256) === true; }
        catch { /* billing is final; evaluation remains unverified */ }
      }
      return {recorded,outcome:r.outcome,artifactVerified,promotionAuthorized:false};
    },
  };
}
