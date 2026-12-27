// tools/refinement-provider-scheduler.mjs — Bridge held synthetic claims to signed zero-cost execution.
import { createPublicKey } from 'node:crypto';
import { authenticateSyntheticCommand, authenticateSyntheticReceipt, createSyntheticProviderDispatch } from './refinement-provider-dispatch.mjs';
import { verifyPrivateProviderArtifact } from './refinement-proxy-dispatch.mjs';

// A dedicated provider-mode scheduler and private budget ledger are required. No provider transport is performed.
// Use claimAndPrepare with one private SQLite connection for atomic publication. Separate claims remain held on uncertainty.
export function createScheduledProviderDispatch({ledger,budget,provider,commandPrivateKey,receiptPublicKey,now=Date.now}) {
  if(ledger?.mode!=='provider'||typeof budget?.status!=='function'||typeof budget?.usesDatabase!=='function'||typeof budget?.inTransaction!=='function'||typeof budget?.commandForToken!=='function'||typeof now!=='function')throw Error('Provider scheduler and budget required');
  const policy=budget.status();
  if(policy.ceilingMicros!==0||policy.maxInFlight!==ledger.capacity)throw Error('Matching zero-cost budget and scheduler capacity required');
  const commandPublicKey=createPublicKey(commandPrivateKey);
  const keys={provider,commandPublicKey,receiptPublicKey};
  const dispatcher=createSyntheticProviderDispatch({budget,provider,commandPrivateKey,receiptPublicKey,now,durableCommands:true,
    isCurrentClaim:(job,revision,at)=>ledger.isCurrentProviderClaim(job,revision,at),
    // Artifact verification is performed independently during each reconciliation below.
    verifyArtifact:()=>false});
  ledger.bindProviderAuthority(keys);
  const prepare=job=>{const plan=ledger.getPlan(job.plan);
    if(!ledger.isCurrentProviderClaim(job,plan.revision,now()))throw Error('Current authorized synthetic claim required');
    return dispatcher.prepare({job,revision:plan.revision,maxCostMicros:0});};
  const claim=id=>{const state=budget.status();if(state.ceilingMicros!==0||state.maxInFlight!==ledger.capacity||state.halted||state.inFlight>=state.maxInFlight)return null;return ledger.claimProvider(id,now());};
  const requireCommitted=()=>{if(ledger.db.isTransaction!==false||budget.inTransaction()!==false)throw Error('Outermost transaction required');};
  return {
    prepare(job){requireCommitted();return prepare(job);},
    claim(id){requireCommitted();return claim(id);},
    claimAndPrepare(id){
      // Never expose a command from a transaction controlled by the caller.
      if(!budget.usesDatabase(ledger.db))throw Error('One private shared database connection required');
      requireCommitted();
      const denied=Symbol('reservation-denied');let refusal;
      try{return ledger.tx(()=>{
        const job=claim(id);if(!job)return {dispatch:false,reason:'idle',promotionAuthorized:false};
        const result=prepare(job);if(!result.dispatch){refusal=result;throw denied;}
        return result;
      });}catch(error){if(error===denied)return refusal;throw error;}
    },
    // Inspection only, including after expiry. Never create another signature or resend automatically.
    recoverHeld(id){
      requireCommitted();
      const plan=ledger.getPlan(id);
      return ledger.heldProviderClaims(id).map(job=>{
        const saved=budget.commandForToken(job.token);
        if(saved===null)return {job,command:null,promotionAuthorized:false};
        const command=authenticateSyntheticCommand(saved,{publicKey:commandPublicKey,provider});
        const p=command.payload,j=p.job;
        if(p.revision!==plan.revision||p.maxCostMicros!==0||!Object.keys(job).every(k=>job[k]===j[k]))throw Error('Stored command does not bind held claim');
        return {job,command,promotionAuthorized:false};
      });
    },
    reconcile(command,receipt,{artifact=null}={}){
      requireCommitted();
      const checked=authenticateSyntheticReceipt(command,receipt,keys),p=checked.command.payload,r=checked.receipt.payload;
      if(p.maxCostMicros!==0)throw Error('Only zero-cost scheduled commands are supported');
      const saved=budget.commandForToken(p.job.token);
      if(saved!==null&&JSON.stringify(saved)!==JSON.stringify(checked.command))throw Error('Receipt command differs from durable command');
      // Actual billing is reconciled even when the evaluation artifact is missing or invalid.
      const billing=dispatcher.reconcile(checked.command,checked.receipt);
      if(r.outcome==='submitted')return {status:'submitted',billingRecorded:billing.recorded,schedulerRecorded:false,promotionAuthorized:false};
      if(r.actualMicros!==0)return {status:'cost-overrun',billingRecorded:billing.recorded,schedulerRecorded:false,promotionAuthorized:false};
      if(r.outcome==='passed'){
        try{verifyPrivateProviderArtifact(ledger.getPlan(p.job.plan),p.job,artifact,r.artifactSha256);}catch{return {status:'artifact-unverified',billingRecorded:billing.recorded,schedulerRecorded:false,promotionAuthorized:false};}
      }
      const schedulerRecorded=ledger.settleProvider(checked.command,checked.receipt,{...keys,now:now(),artifact});
      return {status:r.outcome,billingRecorded:billing.recorded,schedulerRecorded,promotionAuthorized:false};
    }
  };
}
