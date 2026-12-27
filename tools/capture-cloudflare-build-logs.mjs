// tools/capture-cloudflare-build-logs.mjs
import {createHash} from 'node:crypto';
import {observeBuildMetadata} from './capture-cloudflare-build-metadata.mjs';

const stages = new Set('preflight runtime lock install art archive acceptance build rooms assets inventory bundle log-setup upload log-write confirm cleanup'.split(' '));
const bad = reason => ({status:'unverified',reason});
const bounded = (n,min,max) => Number.isSafeInteger(n) && n>=min && n<=max;
function marker(line) {
  const match=/^FRWF_DEPLOY_(?:STAGE stage=([a-z-]+) status=(started|passed)|FAILURE stage=([a-z-]+) exit=([1-9][0-9]{0,2}))\r?\n?$/.exec(line);
  if(!match) return null;
  const stage=match[1]??match[3];
  if(!stages.has(stage))return null;
  const exitCode=match[4]===undefined?null:Number(match[4]);
  if(exitCode!==null&&exitCode>255)return null;
  return {stage,status:match[2]??'failed',exitCode};
}

// Read terminal failed-build logs with bounded cursor traversal. Never return raw log text,
// cursors, secrets or untrusted command output. Marker evidence is not a root-cause verdict.
export async function observeFailedBuildLogs(expected,{env=process.env,fetchImpl=fetch,now=Date.now,
  timeoutMs=10000,scanTimeoutMs=30000,maxPages=32,maxBytes=8*1024*1024,maxLines=50000}={}) {
  if(!bounded(timeoutMs,1,30000)||!bounded(scanTimeoutMs,1,60000)||!bounded(maxPages,1,100)||!bounded(maxBytes,1,16*1024*1024)||!bounded(maxLines,1,100000))return bad('invalid-bounds');
  const credentials={CLOUDFLARE_ACCOUNT_ID:env.CLOUDFLARE_ACCOUNT_ID,CLOUDFLARE_API_TOKEN:env.CLOUDFLARE_API_TOKEN};
  const started=performance.now();
  const remaining=()=>Math.floor(Math.min(timeoutMs,scanTimeoutMs-(performance.now()-started)));
  const metadata=async()=>remaining()<1?bad('scan-timeout'):observeBuildMetadata(expected,{env:credentials,fetchImpl,now,timeoutMs:remaining()});
  try {
    const before=await metadata();
    if(before.status!=='observed')return before;
    if(before.buildStatus!=='stopped'||before.buildOutcome!=='fail')return bad('not-terminal-failed-build');
    const hash=createHash('sha256'),seen=new Set(),markers=[];
    let cursor=null,bytes=0,lines=0,lastTime=-1,complete=false,pages=0,declaredTotal=null;
    for(;pages<maxPages;pages++) {
      const ms=remaining();if(ms<1)return bad('scan-timeout');
      const url=new URL(`https://api.cloudflare.com/client/v4/accounts/${credentials.CLOUDFLARE_ACCOUNT_ID}/builds/builds/${before.buildId}/logs`);
      if(cursor!==null)url.searchParams.set('cursor',cursor);
      const response=await fetchImpl(url,{method:'GET',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(ms),headers:{Authorization:`Bearer ${credentials.CLOUDFLARE_API_TOKEN}`,Accept:'application/json'}});
      if(!response.ok)return bad(Number.isInteger(response.status)&&response.status>=400&&response.status<=599?`http-${response.status}`:'http-error');
      const reader=response.body?.getReader();if(!reader)return bad('invalid-response');
      const chunks=[];
      try {
        while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>maxBytes){await reader.cancel();return bad('log-byte-budget-exceeded');}chunks.push(value);}
      }finally{reader.releaseLock();}
      const envelope=JSON.parse(Buffer.concat(chunks).toString('utf8')),result=envelope?.result;
      if(envelope?.success!==true||!Array.isArray(envelope.errors)||envelope.errors.length!==0||!Array.isArray(result?.lines))return bad('invalid-log-envelope');
      if(result.truncated!==false)return bad('log-completeness-unverified');
      const info=envelope.result_info;
      if(info?.count!==undefined&&info.count!==result.lines.length)return bad('log-count-mismatch');
      if(info?.total_count!==undefined){
        if(!bounded(info.total_count,0,maxLines)||(declaredTotal!==null&&declaredTotal!==info.total_count))return bad('log-count-mismatch');
        declaredTotal=info.total_count;
      }
      for(const tuple of result.lines) {
        if(!Array.isArray(tuple)||tuple.length!==2||!Number.isSafeInteger(tuple[0])||tuple[0]<0||tuple[0]<lastTime||typeof tuple[1]!=='string')return bad('invalid-log-line-or-order');
        lastTime=tuple[0];if(++lines>maxLines)return bad('log-line-budget-exceeded');
        hash.update(JSON.stringify(tuple)+'\n');
        const m=marker(tuple[1]);if(m){if(markers.length>=1000)return bad('marker-budget-exceeded');markers.push({line:lines,...m});}
      }
      const next=result.cursor;
      if(next===undefined||next===null||next===''){complete=true;pages++;break;}
      if(typeof next!=='string'||next.length>4096||/[\x00-\x1f\x7f]/.test(next)||seen.has(next)||result.lines.length===0)return bad('invalid-or-repeated-cursor');
      seen.add(next);cursor=next;
    }
    if(!complete)return bad('log-page-budget-exceeded');
    if(declaredTotal!==null&&lines!==declaredTotal)return bad('log-count-mismatch');
    const after=await metadata();
    if(after.status!=='observed'||before.scope!==after.scope||before.buildId!==after.buildId||before.commitSha!==after.commitSha||before.scriptId!==after.scriptId||before.branch!==after.branch||before.triggerSource!==after.triggerSource||after.buildStatus!=='stopped'||after.buildOutcome!=='fail')return bad('build-metadata-changed-or-unverified');
    if(remaining()<1)return bad('scan-timeout');
    const firstObservedFailure=markers.find(m=>m.status==='failed')??null;
    const lastObservedPass=markers.filter(m=>m.status==='passed'&&(!firstObservedFailure||m.line<firstObservedFailure.line)).at(-1)??null;
    return {status:'observed',scope:before.scope,buildId:before.buildId,commitSha:before.commitSha,observedAt:after.observedAt,pages,lines,bytes,normalizedLogSha256:hash.digest('hex'),markers,firstObservedFailure,lastObservedPass,rootCause:'unverified',rawLogsRetained:false};
  }catch{return bad('request-or-response-failed');}
}
