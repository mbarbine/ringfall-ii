// tests/cloudflare-platform-audit.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { observePlatform } from '../tools/cloudflare-platform-audit.mjs';
const account='a'.repeat(32),zone='b'.repeat(32),child='c'.repeat(32),deep='d'.repeat(32),token='fixture-private-token';
const database='11111111-2222-3333-4444-555555555555';
const base={CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_API_TOKEN:token};
const response=(result,status=200)=>Response.json({success:true,result},{status});
const zoneResult={id:zone,name:'ja1.io',account:{id:account},status:'active'};
function mock(fn){let active=0,peak=0;const calls=[];const fetchImpl=async(url,opts)=>{
 const u=new URL(url);assert.equal(u.origin,'https://api.cloudflare.com');assert.equal(opts.method,'GET');assert.equal(opts.redirect,'manual');assert.equal(opts.headers.Authorization,'Bearer '+token);calls.push(u.pathname);peak=Math.max(peak,++active);try{await new Promise(resolve=>setImmediate(resolve));return fn(u.pathname);}finally{active--;}};
 return {fetchImpl,calls,get peak(){return peak;}};
}
test('missing or malformed credentials never invoke the provider',async()=>{
 for(const env of [{},{...base,CLOUDFLARE_ACCOUNT_ID:'wrong'},{...base,CLOUDFLARE_API_TOKEN:'bad\nvalue'}]) {
  const result=await observePlatform({env,fetchImpl:()=>{throw Error('unexpected call');}});assert.equal(result.status,'not-run');
 }
});
test('zone mismatch stops all child zone reads, and optional targets are explicit',async()=>{
 const f=mock(path=>response({...zoneResult,name:'other.example'}));
 const r=await observePlatform({env:{...base,FRWF_CF_ZONE_ID:zone,FRWF_R2_BUCKET:'unrelated',FRWF_AI_GATEWAY_ID:'unrelated'},fetchImpl:f.fetchImpl});
 assert.deepEqual(f.calls,['/client/v4/zones/'+zone]);assert.equal(r.observations.zone.status,'unobserved');assert.equal(r.observations['zone.settings'].status,'not-run');assert.equal(r.observations.r2.status,'not-run');
});
test('verified zone reads settings and bounded nested rules without exporting raw expressions or secrets',async()=>{
 const f=mock(path=>{
  if(path.endsWith('/zones/'+zone))return response(zoneResult);
  if(path.endsWith('/rulesets/'+child))return response({rules:[{enabled:true,action:'execute',action_parameters:{id:deep}}]});
  if(path.endsWith('/rulesets/'+deep))return response({rules:[{enabled:true,action:'execute',action_parameters:{id:'e'.repeat(32)}}]});
  if(path.includes('/rulesets/phases/'))return response({rules:[{enabled:true,action:'execute',expression:'http.host eq "frwf2.ja1.io" and secret-'+token,action_parameters:{id:child,secret:token}}]});
  return response({id:path.split('/').at(-1),value:'on',editable:true,secret:token});
 });
 const r=await observePlatform({env:{...base,FRWF_CF_ZONE_ID:zone},fetchImpl:f.fetchImpl});const j=JSON.stringify(r);
 assert.equal(r.observations['zone.setting.http3'].data.value,'on');assert.equal(r.observations['zone.phase.http_request_cache_settings'].data.literalHostnameMentions,1);
 assert.equal(r.observations['zone.nestedCoverage'].data.read,2);assert.equal(r.observations['zone.nestedCoverage'].data.omitted,1);assert(f.peak<=5&&f.peak>1);
 for(const secret of [token,account,zone,child,deep,'http.host eq'])assert(!j.includes(secret));assert.equal(r.status,'partial');
});
test('named R2 D1 AI and workflow reads retain only allowlisted metadata; account media remains opt-in',async()=>{
 const f=mock(path=>{
  if(path.endsWith('/r2/buckets/frwf2-media'))return response({name:'frwf2-media',storage_class:'Standard',jurisdiction:'default',location:'enam',secret:token});
  if(path.endsWith('/domains/managed')||path.endsWith('/local-uploads'))return response({enabled:false,domain:'private.example'});
  if(/\/(lifecycle|lock|cors)$/.test(path))return response({rules:[{enabled:true,conditions:{prefix:'private-prefix'}}]});
  if(path.includes('/d1/database/'))return response({uuid:database,name:'frwf2-training',file_size:4096,num_tables:3,read_replication:{mode:'auto'}});
  if(path.includes('/ai-gateway/gateways/'))return response({id:'frwf2-ai',authentication:true,cache_ttl:300,collect_logs:false,otel:[{authorization:token}],spend_limits:{enabled:true,rules:[{secret:token}]}});
  if(path.includes('/workflows/'))return response({name:'frwf2-training',secret:token});
  throw Error('unexpected path');
 });
 const r=await observePlatform({env:{...base,FRWF_R2_BUCKET:'frwf2-media',FRWF_D1_DATABASE_ID:database,FRWF_AI_GATEWAY_ID:'frwf2-ai',FRWF_WORKFLOW_NAME:'frwf2-training'},fetchImpl:f.fetchImpl});const j=JSON.stringify(r);
 assert.equal(r.observations['r2.bucket'].data.storage_class,'Standard');assert.equal(r.observations['r2.publicAccess'].data.enabled,false);assert.equal(r.observations['d1.database'].data.tables,3);assert.equal(r.observations['ai.gateway'].data.spendPolicyRules,1);assert.equal(r.observations['ai.workflow'].data.configured,true);
 assert.equal(r.observations['account.media'].status,'not-run');for(const secret of [token,database,'private-prefix','private.example','otel'])assert(!j.includes(secret));
});
test('opt-in account media summaries are explicitly labeled account-wide',async()=>{
 const f=mock(path=>path.endsWith('/variants')?response({variants:{private:{},other:{}}}):response({videoCount:6,totalStorageMinutes:10,totalStorageMinutesLimit:100,creator:token}));
 const r=await observePlatform({env:{...base,FRWF_CF_ACCOUNT_MEDIA_SUMMARY:'1'},fetchImpl:f.fetchImpl});assert.deepEqual(r.observations['account.images'].data,{variants:2,accountWide:true});assert.equal(r.observations['account.stream'].data.videoCount,6);assert(!JSON.stringify(r).includes(token));
});
test('redirects, errors, oversize and unresponsive reads cannot become successful observations',async()=>{
 for(const reply of [()=>new Response(null,{status:302,headers:{location:'https://elsewhere.test'}}),()=>response({},403),()=>new Response('{}',{headers:{'content-type':'application/json','content-length':'1048577'}}),()=>new Promise(()=>{})]){
  const r=await observePlatform({env:{...base,FRWF_CF_ZONE_ID:zone},fetchImpl:reply,timeoutMs:20});assert.equal(r.observations.zone.status,'unobserved');assert.equal(r.observations['zone.settings'].status,'not-run');
 }
});
