// tests/media-cache-budget.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { maxWholeMediaCacheBytes, mayCacheWholeMedia } from '../edge/media-cache-budget.js';
import { deliverMedia } from '../edge/media-delivery.js';
test('whole-response cache budget never clones oversized or partial streams',()=>{
  assert(mayCacheWholeMedia(maxWholeMediaCacheBytes,'GET',null,false));
  for(const size of [0,-1,NaN,Infinity,maxWholeMediaCacheBytes+1,64*1024*1024])assert(!mayCacheWholeMedia(size,'GET',null,false));
  assert(!mayCacheWholeMedia(100,'HEAD',null,false));
  assert(!mayCacheWholeMedia(100,'GET','bytes=0-9',false));
  assert(!mayCacheWholeMedia(100,'GET',null,true));
});


test('delivery preserves full and ranged bytes without cloning a large R2 stream',async()=>{
  const size=maxWholeMediaCacheBytes+1, bytes=new Uint8Array(size).fill(9),sha256='a'.repeat(64);
  const path='/audio/clip.aaaaaaaaaaaa.mp4',entry={sha256,key:'media/v1/'+sha256,size,type:'video/mp4'};
  const calls={get:0,head:0,match:0,put:0,wait:0},jobs=[];
  const env={MEDIA:{get:async(_key,opts)=>{
    calls.get++; const offset=opts?.range?.offset??0,length=opts?.range?.length??size;
    return {size,body:new Blob([bytes.subarray(offset,offset+length)]).stream()};
  },head:async()=>{calls.head++;return {size};}},ASSETS:{fetch:async()=>new Response('fallback',{status:404})}};
  const cache={match:async()=>{calls.match++;return undefined;},put:async(_key,response)=>{calls.put++;await response.arrayBuffer();}};
  const ctx={waitUntil:job=>{calls.wait++;jobs.push(job);}};
  const get=options=>deliverMedia(new Request('https://example.test'+path,options),env,ctx,{[path]:entry},cache);
  const full=await get(); assert.equal(full.status,200); assert.equal(Number(full.headers.get('content-length')),size);
  assert.deepEqual(new Uint8Array(await full.arrayBuffer()),bytes);
  const partial=await get({headers:{Range:'bytes=10-19'}}); assert.equal(partial.status,206);
  assert.equal(partial.headers.get('content-range'),'bytes 10-19/'+size); assert.deepEqual(new Uint8Array(await partial.arrayBuffer()),bytes.subarray(10,20));
  const head=await get({method:'HEAD'});assert.equal(head.status,200);assert.equal(await head.text(),'');
  await Promise.all(jobs); assert.deepEqual(calls,{get:2,head:1,match:0,put:0,wait:0});
});
