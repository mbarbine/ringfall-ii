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
 const u=new URL(url);assert.equal(u.origin,'https://api.cloudflare.com');assert.equal(opts.method,'GET');assert.equal(opts.redirect,'manual');assert.equal(opts.headers.Authorization,'Bearer '+token);calls.push(u.pathname);peak=Math.max(peak,++active);try{await new Promise(resolve=>setImmediate(resolve));return fn(u.pathname,u.searchParams);}finally{active--;}};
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

const host='frwf2.ja1.io',worker='plathorm-frwf-2';
const page=(rows,info={count:rows.length,page:1,total_pages:1})=>Response.json({success:true,result:rows,result_info:info});
const zoneFallback=path=>path.endsWith('/zones/'+zone)?response(zoneResult):path.includes('/rulesets/phases/')?response({rules:[]}):response({id:path.split('/').at(-1),value:'on',editable:true});
const domain={hostname:host,zone_id:zone,zone_name:'ja1.io',service:worker,enabled:true,previews_enabled:false,cert_id:database};

test('reads only exact-host DNS and Worker domains within the verified zone; projects no origin or identifier',async()=>{
 const f=mock((path,query)=>{
  if(path.endsWith('/dns_records')){
   assert.equal(query.get('name.exact'),host);assert.equal(query.get('match'),'all');assert.equal(query.get('page'),'1');assert.equal(query.get('per_page'),'100');
   return page([{name:host,type:'A',proxied:true,ttl:1,content:'private-origin',id:child},{name:host,type:'AAAA',proxied:true,ttl:1,content:token}]);
  }
  if(path.endsWith('/workers/domains')){
   assert.equal(query.get('hostname'),host);assert.equal(query.get('zone_id'),zone);assert.equal(query.has('service'),false);
   return page([domain]);
  }
  return zoneFallback(path);
 });
 const r=await observePlatform({env:{...base,FRWF_CF_ZONE_ID:zone},fetchImpl:f.fetchImpl}),j=JSON.stringify(r);
 const dns=r.observations['zone.dns'],binding=r.observations['worker.domain'];
 assert.equal(dns.status,'observed');assert.deepEqual(dns.data.types,{A:1,AAAA:1});assert.equal(dns.data.proxied,2);assert.equal(dns.data.automaticTtl,2);
 assert.equal(binding.status,'observed');assert.equal(binding.data.expectedWorker,1);assert.equal(binding.data.enabledForExpectedWorker,1);assert.equal(binding.data.certificateIdPresent,1);
 for(const secret of [token,account,zone,child,database,'private-origin'])assert(!j.includes(secret));
});

test('unexpected host or zone rows fail closed without disclosing their data',async()=>{
 const f=mock(path=>path.endsWith('/dns_records')?page([{name:'other.private',type:'A',ttl:1,proxied:true,content:token}]):path.endsWith('/workers/domains')?page([{...domain,zone_id:child,service:'private-worker'}]):zoneFallback(path));
 const r=await observePlatform({env:{...base,FRWF_CF_ZONE_ID:zone},fetchImpl:f.fetchImpl});
 assert.equal(r.observations['zone.dns'].status,'unobserved');assert.equal(r.observations['worker.domain'].status,'unobserved');
 assert(!JSON.stringify(r).includes('other.private'));assert(!JSON.stringify(r).includes('private-worker'));
});

test('incomplete or absent list pagination cannot certify an empty DNS or domain inventory',async()=>{
 const f=mock(path=>path.endsWith('/dns_records')?page([],{count:0,page:1,total_pages:2}):path.endsWith('/workers/domains')?response([]):zoneFallback(path));
 const r=await observePlatform({env:{...base,FRWF_CF_ZONE_ID:zone},fetchImpl:f.fetchImpl});
 for(const k of ['zone.dns','worker.domain']){assert.equal(r.observations[k].status,'partial');assert.equal(r.observations[k].data.completePage,false);}
});

test('a misrouted or disabled expected hostname is distinguished from a missing observation',async()=>{
 const f=mock(path=>path.endsWith('/dns_records')?page([]):path.endsWith('/workers/domains')?page([{...domain,service:'private-worker'},{...domain,enabled:false}]):zoneFallback(path));
 const r=await observePlatform({env:{...base,FRWF_CF_ZONE_ID:zone},fetchImpl:f.fetchImpl}),v=r.observations['worker.domain'];
 assert.equal(v.status,'observed');assert.equal(v.data.records,2);assert.equal(v.data.expectedWorker,1);assert.equal(v.data.otherWorker,1);assert.equal(v.data.enabledForExpectedWorker,0);assert(!JSON.stringify(r).includes('private-worker'));
});

test('failed nested reads and malformed enabled execute references prevent complete rule coverage',async()=>{
 const f=mock(path=>{
  if(path.endsWith('/rulesets/'+child))return response({},403);
  if(path.endsWith('/rulesets/'+deep))return response({rules:[]});
  if(path.includes('/rulesets/phases/'))return response({rules:[{enabled:true,action:'execute',action_parameters:{id:child}},{enabled:true,action:'execute',action_parameters:{id:deep}},{enabled:true,action:'execute',action_parameters:{id:'malformed'}}]});
  return zoneFallback(path);
 });
 const r=await observePlatform({env:{...base,FRWF_CF_ZONE_ID:zone},fetchImpl:f.fetchImpl});
 const coverage=r.observations['zone.nestedCoverage'];assert.equal(coverage.status,'partial');assert.equal(coverage.data.attempted,2);assert.equal(coverage.data.read,1);assert.equal(coverage.data.unobserved,1);assert.equal(coverage.data.incompletePhases,13);
 assert.equal(r.observations['zone.phase.http_request_cache_settings'].data.unresolvedExecuteReferences,1);
});

// Unique coverage remains accurate when a bounded traversal encounters repeated references.
test('case variants of an execute reference and cycles consume only one read',async()=>{
 const f=mock(path=>path.includes('/rulesets/phases/')?response({rules:[{enabled:true,action:'execute',action_parameters:{id:child}},{enabled:true,action:'execute',action_parameters:{id:child.toUpperCase()}}]}):path.includes('/rulesets/')?response({rules:[{enabled:true,action:'execute',action_parameters:{id:child}}]}):zoneFallback(path));
 const r=await observePlatform({env:{...base,FRWF_CF_ZONE_ID:zone},fetchImpl:f.fetchImpl}),c=r.observations['zone.nestedCoverage'];
 assert.equal(c.status,'observed');assert.equal(c.data.attempted,1);assert.equal(c.data.read,1);assert.equal(c.data.omitted,0);
 assert.equal(r.observations['zone.phase.http_request_cache_settings'].data.executeReferences,1);
});
test('omitted reference counts do not double count IDs encountered across depth',async()=>{
 const ids=Array.from({length:13},(_,i)=>i.toString(16).padStart(32,'0'));
 const execute=id=>({enabled:true,action:'execute',action_parameters:{id}});
 const f=mock(path=>path.includes('/rulesets/phases/')?response({rules:ids.map(execute)}):path.includes('/rulesets/')?response({rules:[execute(ids[12]),execute(ids[12].toUpperCase()),execute(ids[0])]}):zoneFallback(path));
 const r=await observePlatform({env:{...base,FRWF_CF_ZONE_ID:zone},fetchImpl:f.fetchImpl}),c=r.observations['zone.nestedCoverage'];
 assert.equal(c.status,'partial');assert.equal(c.data.attempted,12);assert.equal(c.data.read,12);assert.equal(c.data.omitted,1);
 assert.equal(f.calls.filter(p=>p.includes('/rulesets/')&&!p.includes('/phases/')).length,12);
});
test('all inaccessible phases are unobserved; mixed phases remain partial',async()=>{
 for(const all of [true,false]){
  const f=mock(path=>path.includes('/rulesets/phases/')&&(all||path.includes('/http_request_cache_settings/'))?response({},403):zoneFallback(path));
  const r=await observePlatform({env:{...base,FRWF_CF_ZONE_ID:zone},fetchImpl:f.fetchImpl}),c=r.observations['zone.nestedCoverage'];
  assert.equal(c.status,all?'unobserved':'partial');assert.equal(c.data.incompletePhases,all?13:1);assert.equal(c.data.phaseUnobserved,all?13:1);
 }
});
