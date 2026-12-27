// tests/edge-preview-capacity.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {observeNamespaceCapacity, assessPreviewCapacity} from '../tools/capture-cloudflare-capacity.mjs';
const env = {CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32), CLOUDFLARE_API_TOKEN: 'fixture-secret'};
const scope = createHash('sha256').update(env.CLOUDFLARE_ACCOUNT_ID).digest('hex');
const id = n => n.toString(16).padStart(32, '0');
const page = (p, rows, total = 3, pages = 2) => ({success:true, result:rows.map(n => ({id:id(n), name:'untrusted-name'})), result_info:{page:p,count:rows.length,per_page:2,total_count:total,total_pages:pages}});
const run = (responses, opts = {}) => {
  let n = 0;
  return observeNamespaceCapacity({env, pageSize:2, now:()=>1000, fetchImpl:async (url, options)=>{
    assert.equal(options.method,'GET'); assert.equal(options.redirect,'error');
    assert.equal(url.origin,'https://api.cloudflare.com');
    assert.equal(url.searchParams.get('page'),String(++n));
    return new Response(JSON.stringify(responses[n-1]),{status:200});
  }, ...opts});
};
const observed = (count=30) => ({status:'observed',scope,count,startedAt:900,finishedAt:1000});
const admit = (opts={}) => assessPreviewCapacity({inventory:observed(),limit:{verified:true,value:100,scope,observedAt:1000},newNamespaces:5,reserved:0,allocationVerified:true,reservationVerified:true,now:1001,...opts});
test('enumerates all pages and emits only aggregate evidence', async()=>{
  const r=await run([page(1,[1,2]),page(2,[3])]);
  assert.deepEqual(r,{status:'observed',scope,count:3,startedAt:1000,finishedAt:1000,pages:2,ownership:'unverified',atomic:false});
  assert(!JSON.stringify(r).includes('fixture-secret')); assert(!JSON.stringify(r).includes('untrusted-name'));
});
test('missing credentials perform no requests', async()=>{assert.equal((await run([], {env:{},fetchImpl:()=>assert.fail()})).reason,'missing-credentials');});
test('invalid credentials perform no requests', async()=>{assert.equal((await run([], {env:{...env,CLOUDFLARE_API_TOKEN:'a\nb'},fetchImpl:()=>assert.fail()})).reason,'invalid-credentials');});
test('empty account observed only with complete pagination', async()=>{assert.equal((await run([page(1,[],0,0)])).count,0);});
test('duplicate IDs fail closed', async()=>{assert.equal((await run([page(1,[1,2]),page(2,[2])])).reason,'invalid-or-duplicate-namespace');});
test('moving count fails closed', async()=>{assert.equal((await run([page(1,[1,2]),page(2,[3],4)])).reason,'inventory-changed');});
test('missing row fails closed', async()=>{assert.equal((await run([page(1,[1,2]),page(2,[])])).reason,'incomplete-inventory');});
test('page limit fails closed', async()=>{assert.equal((await run([page(1,[1,2])],{maxPages:1})).reason,'page-budget-exceeded');});
test('unauthorized response has no count or raw body', async()=>{const r=await run([],{fetchImpl:async()=>new Response('fixture-secret',{status:403})});assert.deepEqual(r,{status:'unverified',reason:'http-403',count:null});});
test('malformed response is not capacity evidence', async()=>{assert.equal((await run([],{fetchImpl:async()=>new Response('no')})).reason,'request-or-response-failed');});
test('oversized response rejected', async()=>{assert.equal((await run([],{fetchImpl:async()=>new Response('x'.repeat(1024*1024+1))})).reason,'response-too-large');});
test('below warning threshold eligible',()=>assert.equal(admit().decision,'eligible'));
test('warning threshold retains warning',()=>assert.equal(admit({inventory:observed(65)}).reason,'capacity-warning'));
test('new preview allocation is held at reserve threshold',()=>assert.equal(admit({inventory:observed(75)}).reason,'preview-capacity-reserve'));
test('hard limit cannot be exceeded',()=>assert.equal(admit({inventory:observed(98)}).reason,'insufficient-capacity'));
test('reserved concurrent capacity is included',()=>assert.equal(admit({inventory:observed(70),reserved:5}).reason,'preview-capacity-reserve'));
test('verified zero-allocation preview reuse is eligible within hard limit',()=>assert.equal(admit({inventory:observed(99),newNamespaces:0}).decision,'eligible'));
test('unknown allocation and unknown limit fail closed',()=>{assert.equal(admit({newNamespaces:null}).reason,'allocation-unverified');assert.equal(admit({limit:{value:500}}).reason,'limit-unverified');});
test('stale, future, partial or slow inventory cannot admit',()=>{for(const inventory of [observed(),{...observed(),finishedAt:1002},{status:'unverified',count:0},{...observed(),startedAt:0,finishedAt:1000}]) {const opts=inventory.finishedAt===1000&&inventory.startedAt===900?{now:200000}:inventory.startedAt===0?{maxScanMs:10}:{};assert.equal(admit({inventory,...opts}).decision,'hold');}});
test('inconsistent total pages cannot admit', async()=>{assert.equal((await run([page(1,[1,2],3,1)])).reason,'invalid-pagination');});
test('provider page size changing mid-scan cannot admit', async()=>{const second=page(2,[3]);second.result_info.per_page=1;assert.equal((await run([page(1,[1,2]),second])).reason,'inventory-changed');});
test('cross-account or stale limits are held',()=>{assert.equal(admit({limit:{verified:true,value:500,scope:'0'.repeat(64),observedAt:1000}}).reason,'limit-unverified');assert.equal(admit({now:2000,maxAgeMs:500,inventory:{...observed(),startedAt:1900,finishedAt:1999}}).reason,'limit-unverified');});
test('allocation and reservation require independently verified inputs',()=>{assert.equal(admit({allocationVerified:false}).reason,'allocation-unverified');assert.equal(admit({reservationVerified:false}).reason,'allocation-unverified');});
