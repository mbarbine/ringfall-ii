// tools/capture-cloudflare-build-metadata.mjs
// Read bounded, allowlisted Builds API evidence; never classify environment or serving by inference.
import {isAccountId as hex32,isCount as integer,isRecord as object,unverified as bad,accountScope,readCredentials,readProviderJson,successfulEnvelope} from './capture-cloudflare-transport.mjs';
const sha = x => typeof x === 'string' && /^[a-f0-9]{40}$/i.test(x);
const uuid = x => typeof x === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const triggers = ['push','pull_request','manual','api'];
const outcomes = ['success','fail','skipped','cancelled','terminated'];
const statuses = ['queued','initializing','running','stopped'];

async function read(path,project,{env=process.env,fetchImpl=fetch,now=Date.now,timeoutMs=10000,maxBytes=1024*1024}={}) {
  const credentials=readCredentials(env);
  if(credentials.status==='unverified')return credentials;
  if (!integer(timeoutMs) || timeoutMs<1 || timeoutMs>30000 || !integer(maxBytes) || maxBytes<1 || maxBytes>1024*1024) return bad('invalid-bounds');
  try {
    const startedAt=now();
    const response=await readProviderJson(path,{credentials,fetchImpl,timeoutMs,maxBytes});
    if(response.status==='unverified')return response;
    const {body}=response;
    if(!successfulEnvelope(body)||!object(body.result))return bad('invalid-provider-envelope');
    const projected=project(body.result);if(projected.status==='unverified')return projected;
    const observedAt=now();
    if(!integer(startedAt)||!integer(observedAt)||observedAt<startedAt||observedAt-startedAt>timeoutMs)return bad('invalid-or-stale-observation');
    return {status:'observed',scope:accountScope(credentials.account),observedAt,...projected};
  }catch{return bad('request-or-response-failed');}
}

// Match the build UUID, full source SHA, expected script tag and exact trigger context.
// An expected script tag must come from independently observed Worker metadata.
export async function observeBuildMetadata(expected, options={}) {
  if(!object(expected)||!uuid(expected.buildId)||!sha(expected.commitSha)||!hex32(expected.scriptId)||typeof expected.branch!=='string'||expected.branch.length<1||expected.branch.length>255||/[\x00-\x1f\x7f]/.test(expected.branch)||!triggers.includes(expected.triggerSource))return bad('invalid-expected-identity');
  return read(`/builds/builds/${expected.buildId}`,result=>{
    const meta=result.build_trigger_metadata,trigger=result.trigger;
    if(result.build_uuid!==expected.buildId||!object(meta)||meta.commit_hash!==expected.commitSha||meta.branch!==expected.branch||meta.build_trigger_source!==expected.triggerSource||!object(trigger)||trigger.external_script_id!==expected.scriptId)return bad('build-identity-mismatch');
    if(!statuses.includes(result.status))return bad('unknown-build-status');
    const outcome=result.build_outcome??null;
    if(result.status==='stopped'?!outcomes.includes(outcome):outcome!==null)return bad('inconsistent-build-outcome');
    // The Get build endpoint does not establish the active deployment or its version association.
    return {buildId:expected.buildId,commitSha:expected.commitSha,scriptId:expected.scriptId,branch:expected.branch,triggerSource:expected.triggerSource,buildStatus:result.status,buildOutcome:outcome,environment:'unverified',versionId:null,serving:'unverified'};
  },options);
}

export async function observeBuildMinuteLimit(options={}) {
  return read('/builds/account/limits',result=>{
    const reached=result.has_reached_build_minutes_limit;
    // Null/absent does not prove a free or paid plan, nor unlimited capacity.
    if(typeof reached!=='boolean')return bad('minute-availability-unverified');
    const refresh=result.build_minutes_refresh_on;
    if(refresh!=null&&(typeof refresh!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(refresh)||!Number.isFinite(Date.parse(refresh))))return bad('invalid-refresh-time');
    return {limitReached:reached,refreshAt:refresh==null?null:new Date(refresh).toISOString(),remainingMinutes:null};
  },options);
}
