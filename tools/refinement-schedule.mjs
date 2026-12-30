// tools/refinement-schedule.mjs — Portable bounded job ledger; no provider provisioning.
const interval = 6*60*60*1000;
const sha = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const time = n => Number.isSafeInteger(n) && n >= 0;
const validToken = token => typeof token==='string' && token.length>0 && token.length<=128;
const definitions = [
  {id:'analysis',requires:[],resource:'io'},
  {id:'baseline-balance',requires:['analysis'],resource:'native'},
  {id:'baseline-reciprocal',requires:['analysis'],resource:'native'},
  {id:'candidate-holdout',requires:['baseline-balance','baseline-reciprocal'],resource:'native',manual:true},
  {id:'review',requires:['candidate-holdout'],resource:'io',manual:true},
];
export const scheduleBudget = Object.freeze({parallel:2,native:1,attempts:3,leaseMs:30*60*1000});
export function createCycle({revision,datasetSha256,scheduledAt}) {
  if (!/^[a-f0-9]{40}$/.test(revision ?? '') || !sha(datasetSha256) || !time(scheduledAt)) throw Error('Invalid cycle identity');
  const slot = Math.floor(scheduledAt/interval)*interval;
  return {schema:1,id:revision+':'+datasetSha256+':'+slot,revision,datasetSha256,slot,budget:{...scheduleBudget},
    jobs:Object.fromEntries(definitions.map(d=>[d.id,{...d,requires:[...d.requires],status:'pending',attempts:0,nextAt:slot,leaseUntil:null,token:null,receipt:null,history:[]}])) ,promotionAuthorized:false};
}
// Recovered automatic attempts cannot predate the cycle or their completed dependencies.
function admittedAfterDependencies(j,state,attempt) {
  return time(state.slot)&&time(attempt?.claimedAt)&&attempt.claimedAt>=state.slot&&j.requires.every(id=>{
    const dependency=state.jobs[id];
    if(dependency?.status!=='passed'||!Array.isArray(dependency.history))return false;
    const endedAt=dependency.history.at(-1)?.endedAt;
    return time(endedAt)&&attempt.claimedAt>=endedAt;
  });
}
// Validate retained retries before admitting the next attempt or trusting a later result.
function validRetryHistory(j,state,count) {
  for(let i=0;i<count;i++){
    const h=j.history[i];
    if(!h||h.attempt!==i+1||!admittedAfterDependencies(j,state,h)||!time(h.leaseUntil)||
      h.leaseUntil-h.claimedAt!==scheduleBudget.leaseMs||!time(h.endedAt)||h.endedAt<h.claimedAt)return false;
    if(h.outcome==='fail'){
      if(!sha(h.receipt)||h.endedAt>=h.leaseUntil)return false;
    }else if(h.outcome==='expired'){
      if(h.receipt!==null||h.endedAt<h.leaseUntil)return false;
    }else return false;
    const next=j.history[i+1];
    if(i+1<j.history.length&&(!time(next?.claimedAt)||next.claimedAt-h.endedAt<delay(j.id,i+1)))return false;
  }
  return true;
}
// Completed status is structural evidence only, never authentication or promotion authority.
function validCompletion(j,state) {
  if(j.status!=='passed'&&j.status!=='recorded')return true;
  if(!sha(j.receipt)||j.token!==null||j.leaseUntil!==null||!Array.isArray(j.history)||
    j.requires.some(id=>!['passed','recorded'].includes(state.jobs[id]?.status)))return false;
  if(j.status==='recorded')return j.attempts===0&&j.history.length===0;
  const last=j.history.at(-1);
  return Number.isSafeInteger(j.attempts)&&j.attempts>=1&&j.attempts<=scheduleBudget.attempts&&
    j.history.length===j.attempts&&last?.attempt===j.attempts&&validToken(last.token)&&
    last.outcome==='pass'&&last.receipt===j.receipt&&time(last.claimedAt)&&time(last.leaseUntil)&&
    last.leaseUntil-last.claimedAt===scheduleBudget.leaseMs&&time(last.endedAt)&&
    last.endedAt>=last.claimedAt&&last.endedAt<last.leaseUntil&&admittedAfterDependencies(j,state,last)&&
    validRetryHistory(j,state,j.attempts-1);
}
// Exhaustion is a terminal outcome, not permission to discard the attempt ledger.
function validDeadLetter(j,state) {
  if(j.status!=='dead-letter')return true;
  if(j.attempts!==scheduleBudget.attempts||!Array.isArray(j.history)||j.history.length!==j.attempts||
    j.token!==null||j.leaseUntil!==null||!time(j.nextAt)||!validRetryHistory(j,state,j.attempts))return false;
  const last=j.history.at(-1),lastFailure=j.history.findLast(h=>h.outcome==='fail');
  return j.nextAt-last.endedAt===delay(j.id,j.attempts)&&j.receipt===(lastFailure?.receipt??null);
}
// Manual gates never acquire leases or retries; only explicit attestation may set a receipt.
function validManualState(j,state) {
  if(!j.manual)return true;
  return j.attempts===0&&Array.isArray(j.history)&&j.history.length===0&&
    j.token===null&&j.leaseUntil===null&&time(state.slot)&&j.nextAt===state.slot&&
    (j.status==='pending'?j.receipt===null:sha(j.receipt));
}
// Recovered state may carry outcomes, not redefine the fixed job graph or resource gates.
function validTopology(state) {
  const jobs=state?.jobs;
  if(state?.schema!==1||state.promotionAuthorized!==false||!jobs||Object.keys(jobs).length!==definitions.length)return false;
  return definitions.every(d=>{
    if(!Object.hasOwn(jobs,d.id))return false;
    const j=jobs[d.id];
    return j?.id===d.id&&j.resource===d.resource&&j.manual===d.manual&&
      Array.isArray(j.requires)&&j.requires.length===d.requires.length&&
      d.requires.every((dep,i)=>j.requires[i]===dep)&&
      (d.manual?['pending','recorded']:['pending','running','passed','dead-letter']).includes(j.status)&&validManualState(j,state)&&validCompletion(j,state)&&validDeadLetter(j,state);
  });
}
function requireTopology(state) {
  if(!validTopology(state))throw Error('Invalid cycle job topology');
}
function delay(id,attempt) { return 60000*2**(attempt-1)+[...id].reduce((n,c)=>n+c.charCodeAt(0),0)%15000; }
function deadline(now,offset) {
  const at=now+offset;
  if(!Number.isSafeInteger(at))throw Error('Scheduling deadline exceeds safe integer range');
  return at;
}
function retry(job,nextAt) {
  job.status=job.attempts>=scheduleBudget.attempts?'dead-letter':'pending';
  job.nextAt=nextAt;job.token=null;job.leaseUntil=null;
}
// Persisted history establishes a lower bound for portable/recovered cycle state.
// The SQLite ledger additionally remembers observations that create no history.
function historyClock(state) {
  let latest=0;
  for(const job of Object.values(state.jobs))for(const attempt of job.history){
    for(const at of [attempt.claimedAt,attempt.endedAt]){
      if(at===undefined)continue;
      if(!time(at))throw Error('Invalid historical cycle clock');
      latest=Math.max(latest,at);
    }
  }
  return latest;
}
// Both settlement and maintenance must close only the original open attempt.
function openAttempt(j,state) {
  const attempt=Array.isArray(j.history)?j.history.at(-1):null;
  if(!attempt||!Number.isSafeInteger(j.attempts)||j.attempts<1||j.attempts>scheduleBudget.attempts||j.history.length!==j.attempts||
    attempt.attempt!==j.attempts||attempt.token!==j.token||attempt.leaseUntil!==j.leaseUntil||
    !time(attempt.claimedAt)||!time(j.leaseUntil)||j.leaseUntil-attempt.claimedAt!==scheduleBudget.leaseMs||
    attempt.outcome!==null||attempt.receipt!==null||attempt.endedAt!==undefined||!admittedAfterDependencies(j,state,attempt)||
    !validRetryHistory(j,state,j.attempts-1))return null;
  return attempt;
}
export function expireLeases(state,now) {
  if(!time(now))throw Error('Invalid time');
  requireTopology(state);
  // Validate every running record and derived deadline before recording any expiration.
  // Consistently malformed credentials may be retired, but never used to settle.
  const running=Object.values(state.jobs).filter(j=>j.status==='running').map(j=>{
    const attempt=openAttempt(j,state);
    if(!attempt)throw Error('Invalid running lease history');
    return {j,attempt};
  });
  if(now<historyClock(state))throw Error('Cycle clock regressed');
  const expired=running.filter(({j})=>j.leaseUntil<=now)
    .map(({j,attempt})=>({j,attempt,nextAt:deadline(now,delay(j.id,j.attempts))}));
  for(const {j,attempt,nextAt} of expired){
    attempt.outcome='expired';attempt.endedAt=now;retry(j,nextAt);
  }
}
// A recovered pending record must still describe its original retry boundary.
function validPending(j,state) {
  if(!Number.isSafeInteger(j.attempts)||j.attempts<0||j.attempts>=scheduleBudget.attempts||
    !Array.isArray(j.history)||j.history.length!==j.attempts||j.token!==null||j.leaseUntil!==null||!time(j.nextAt))return false;
  if(j.attempts===0)return time(state.slot)&&j.nextAt===state.slot;
  return validRetryHistory(j,state,j.attempts)&&j.nextAt-j.history.at(-1).endedAt===delay(j.id,j.attempts);
}
export function claimJobs(state, now, tokens, occupied={parallel:0,native:0}) {
  if (!time(now) || !Array.isArray(tokens)) throw Error('Invalid claim');
  requireTopology(state);
  // Snapshot explicit credentials once before expiration or claim mutation. Sparse slots
  // and mutable accessors must not bypass validation or issue a different credential.
  const supplied=tokens, seen=new Set();tokens=[];
  for(let i=0,n=supplied.length;i<n;i++){
    if(!Object.hasOwn(supplied,i))throw Error('Invalid claim');
    const token=supplied[i];
    if(!validToken(token)||seen.has(token))throw Error('Invalid claim');
    seen.add(token);tokens.push(token);
  }
  if(!time(occupied.parallel)||!time(occupied.native)||occupied.native>occupied.parallel)throw Error('Invalid occupied capacity');
  const jobs=definitions.map(d=>state.jobs[d.id]);
  // Validate pending automatic records before expiration can mutate any job.
  if(jobs.some(j=>!j.manual&&j.status==='pending'&&!validPending(j,state)))throw Error('Invalid pending lease history');
  if(tokens.some(token=>jobs.some(j=>j.history.some(h=>h.token===token))))throw Error('Lease token reuse');
  // Reject invalid claims before expiration can mutate the supplied state.
  const leaseUntil=tokens.length?deadline(now,scheduleBudget.leaseMs):null;
  expireLeases(state,now);
  let active=occupied.parallel+jobs.filter(j=>j.status==='running').length,native=occupied.native+jobs.filter(j=>j.status==='running'&&j.resource==='native').length;
  const claimed=[];
  for(const j of jobs){
    if(active>=scheduleBudget.parallel||!tokens.length)break;
    if(j.manual||j.status!=='pending'||j.nextAt>now||j.requires.some(id=>!['passed','recorded'].includes(state.jobs[id].status))||(j.resource==='native'&&native>=scheduleBudget.native))continue;
    const token=tokens[0];tokens=tokens.slice(1);
    j.attempts++;j.status='running';j.token=token;j.leaseUntil=leaseUntil;
    j.history.push({attempt:j.attempts,token,claimedAt:now,leaseUntil:j.leaseUntil,outcome:null,receipt:null});
    active++;native+=Number(j.resource==='native');claimed.push({id:j.id,token,leaseUntil:j.leaseUntil,attempt:j.attempts});
  }
  return claimed;
}
export function settleJob(state,{id,token,now,outcome,receiptSha256}) {
  if(!validTopology(state))return false;
  const j=Object.hasOwn(state.jobs,id)?state.jobs[id]:null;
  if (!j||!time(now)||!validToken(token)||j.status!=='running'||j.token!==token||!time(j.leaseUntil)||j.leaseUntil<=now||!['pass','fail'].includes(outcome)||!sha(receiptSha256))return false;
  // A recovered settlement may close only its original, still-open attempt.
  const attempt=openAttempt(j,state);
  if(!attempt||attempt.claimedAt>now||now<historyClock(state))return false;
  const nextAt=outcome==='fail'?deadline(now,delay(j.id,j.attempts)):null;
  j.receipt=receiptSha256;Object.assign(attempt,{outcome,receipt:receiptSha256,endedAt:now});
  if(outcome==='fail')retry(j,nextAt);
  else {j.status='passed';j.token=null;j.leaseUntil=null;}
  return true;
}
// Manual gates may record evidence, but cannot grant release or policy-promotion permission.
export function attestManual(state,{id,receiptSha256}) {
  if(!validTopology(state))return false;
  const j=Object.hasOwn(state.jobs,id)?state.jobs[id]:null;
  if(!j?.manual||j.status!=='pending'||!sha(receiptSha256)||j.requires.some(dep=>!['passed','recorded'].includes(state.jobs[dep].status)))return false;
  j.receipt=receiptSha256;j.status='recorded';return true;
}
