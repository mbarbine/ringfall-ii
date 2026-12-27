// tests/edge-build-logs.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {observeFailedBuildLogs} from '../tools/capture-cloudflare-build-logs.mjs';
const env={CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),CLOUDFLARE_API_TOKEN:'fixture-secret'};
const expected={buildId:'7f17e134-12a0-4388-a29d-5937d40659da',commitSha:'bc20085270720141dce1fb068d3beff16ee2f92b',scriptId:'b'.repeat(32),branch:'main',triggerSource:'push'};
const failed={build_uuid:expected.buildId,status:'stopped',build_outcome:'fail',build_trigger_metadata:{commit_hash:expected.commitSha,branch:expected.branch,build_trigger_source:expected.triggerSource},trigger:{external_script_id:expected.scriptId}};
const page=(lines,cursor)=>({lines,cursor,truncated:false});
const response=result=>new Response(JSON.stringify({success:true,errors:[],result}));
function run(pages,extra={},after=failed,before=failed){
  const requests=[];let i=0;
  const fetchImpl=async(url,opts)=>{
    const u=new URL(url);requests.push({path:u.pathname,cursor:u.searchParams.get('cursor')});assert.equal(u.origin,'https://api.cloudflare.com');assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');assert.equal(opts.credentials,'omit');
    if(!u.pathname.endsWith('/logs'))return response(requests.length===1?before:after);
    const p=pages[i++];return p instanceof Response?p:response(p);
  };
  return {requests,result:observeFailedBuildLogs(expected,{env,now:()=>1000,fetchImpl,...extra})};
}
test('complete ordered pages preserve exact normalized digest and safe failure markers',async()=>{
  const a=[[1,'FRWF_DEPLOY_STAGE stage=build status=passed'],[2,'fixture-secret']];
  const b=[[3,'FRWF_DEPLOY_FAILURE stage=upload exit=23'],[4,'FRWF_DEPLOY_FAILURE stage=cleanup exit=1']];
  const {requests,result}=run([page(a,'next+opaque'),page(b)]),r=await result;
  assert.equal(r.status,'observed');assert.equal(r.pages,2);assert.equal(r.lines,4);assert.deepEqual(r.firstObservedFailure,{line:3,stage:'upload',status:'failed',exitCode:23});assert.equal(r.lastObservedPass.stage,'build');assert.equal(r.rootCause,'unverified');assert.equal(r.rawLogsRetained,false);
  assert.equal(r.normalizedLogSha256,createHash('sha256').update([...a,...b].map(x=>JSON.stringify(x)+'\n').join('')).digest('hex'));
  assert.equal(requests.length,4);assert.equal(requests[2].cursor,'next+opaque');assert(!JSON.stringify(r).includes('fixture-secret'));assert(!JSON.stringify(r).includes('next+opaque'));
});
test('missing credentials never request logs',async()=>{const {requests,result}=run([],{env:{}});assert.equal((await result).reason,'missing-credentials');assert.equal(requests.length,0);});
test('successful or pending builds do not enter failed-log scan',async()=>{for(const before of [{...failed,build_outcome:'success'},{...failed,status:'running',build_outcome:null}]){const {requests,result}=run([],{},failed,before);assert.equal((await result).reason,'not-terminal-failed-build');assert.equal(requests.length,1);}});
test('truncated or unspecified completeness never yields failure receipt',async()=>{for(const p of [{lines:[],truncated:true},{lines:[]}])assert.equal((await run([p]).result).reason,'log-completeness-unverified');});
test('cursor loops, unsafe cursors and empty continuation fail closed',async()=>{for(const pages of [[page([[1,'x']],'same'),page([[2,'y']],'same')],[page([[1,'x']],'bad\n')],[page([],'next')]])assert.equal((await run(pages).result).reason,'invalid-or-repeated-cursor');});
test('incomplete page budget cannot masquerade as complete logs',async()=>assert.equal((await run([page([[1,'x']],'next')],{maxPages:1}).result).reason,'log-page-budget-exceeded'));
test('line and byte limits are cumulative',async()=>{assert.equal((await run([page([[1,'a']],'next'),page([[2,'b']])],{maxLines:1}).result).reason,'log-line-budget-exceeded');assert.equal((await run([page([[1,'x'.repeat(100)]])],{maxBytes:40}).result).reason,'log-byte-budget-exceeded');});
test('invalid tuple or decreasing timestamps cannot establish first failure',async()=>{for(const lines of [[[1,2]],[[2,'a'],[1,'b']],[[1,'x','y']]])assert.equal((await run([page(lines)]).result).reason,'invalid-log-line-or-order');});
test('arbitrary messages and non-allowlisted markers do not become failure evidence',async()=>{const r=await run([page([[1,'private error 10067'],[2,'FRWF_DEPLOY_FAILURE stage=secret exit=1'],[3,'prefix FRWF_DEPLOY_FAILURE stage=upload exit=1'],[4,'FRWF_DEPLOY_FAILURE stage=upload exit=999']])]).result;assert.equal(r.status,'observed');assert.equal(r.firstObservedFailure,null);assert.deepEqual(r.markers,[]);});
test('metadata changed after scan invalidates the receipt',async()=>assert.equal((await run([page([[1,'x']])],{}, {...failed,build_outcome:'success'}).result).reason,'build-metadata-changed-or-unverified'));
test('HTTP error and contradictory envelope redact all raw provider text',async()=>{const r=await run([new Response('fixture-secret',{status:403})]).result;assert.deepEqual(r,{status:'unverified',reason:'http-403'});const q=await run([new Response(JSON.stringify({success:true,errors:[{message:'fixture-secret'}],result:page([])}))]).result;assert.deepEqual(q,{status:'unverified',reason:'invalid-log-envelope'});});
test('declared total log count cannot conceal missing rows',async()=>{const p=new Response(JSON.stringify({success:true,errors:[],result:page([[1,'x']]),result_info:{total_count:3,count:1}}));assert.equal((await run([p]).result).reason,'log-count-mismatch');});
test('changed declared total invalidates multi-page observation',async()=>{const withTotal=(result,total)=>new Response(JSON.stringify({success:true,errors:[],result,result_info:{total_count:total}}));const p=[withTotal(page([[1,'x']],'next'),2),withTotal(page([[2,'y']]),3)];assert.equal((await run(p).result).reason,'log-count-mismatch');});
