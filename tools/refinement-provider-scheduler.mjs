// tools/refinement-provider-scheduler.mjs — Bridge held synthetic claims to signed zero-cost execution.
import { createPublicKey } from 'node:crypto';
import { authenticateSyntheticReceipt, createSyntheticProviderDispatch } from './refinement-provider-dispatch.mjs';
import { verifyPrivateProviderArtifact } from './refinement-proxy-dispatch.mjs';

// A dedicated provider-mode scheduler and private budget ledger are required. No provider transport is performed.
// Persist the returned signed command before delivery; failures after claiming are held for explicit recovery.
export function createScheduledProviderDispatch({ledger,budget,provider,commandPrivateKey,receiptPublicKey,now=Date.now}) {
  if(ledger?.mode!=='provider'||typeof budget?.status!=='function'||typeof now!=='function')throw Error('Provider scheduler and budget required');
  const policy=budget.status();
  if(policy.ceilingMicros!==0||policy.maxInFlight!==ledger.capacity)throw Error('Matching zero-cost budget and scheduler capacity required');
  const commandPublicKey=createPublicKey(commandPrivateKey);
  const keys={provider,commandPublicKey,receiptPublicKey};
  const dispatcher=createSyntheticProviderDispatch({budget,provider,commandPrivateKey,receiptPublicKey,now,
    isCurrentClaim:(job,revision,at)=>ledger.isCurrentProviderClaim(job,revision,at),
    // Artifact verification is performed independently during each reconciliation below.
    verifyArtifact:()=>false});
  ledger.bindProviderAuthority(keys);
  return {
    prepare(job){const plan=ledger.getPlan(job.plan);
      if(!ledger.isCurrentProviderClaim(job,plan.revision,now()))throw Error('Current authorized synthetic claim required');
      return dispatcher.prepare({job,revision:plan.revision,maxCostMicros:0});},
    claim(id){const state=budget.status();if(state.ceilingMicros!==0||state.maxInFlight!==ledger.capacity||state.halted||state.inFlight>=state.maxInFlight)return null;return ledger.claimProvider(id,now());},
    reconcile(command,receipt,{artifact=null}={}){
      const checked=authenticateSyntheticReceipt(command,receipt,keys),p=checked.command.payload,r=checked.receipt.payload;
      if(p.maxCostMicros!==0)throw Error('Only zero-cost scheduled commands are supported');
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
