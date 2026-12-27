// tests/release-metadata-boundary.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {qualifyRollout} from '../tools/release-evidence.mjs';
import {verifyFastRollout} from '../tools/fast-rollout.mjs';

const origin='https://fixture.invalid';
const expected={workerVersion:'11111111-2222-4333-8444-555555555555',version:'0.5.3',rules:39,builtAt:'2026-12-27T05:00:00.000Z'};
const path='/assets/index-abcdefgh.js',moduleBody='export {};',html='<script type="module" src="'+path+'"></script>';
const fingerprint=body=>({bytes:Buffer.byteLength(body),sha256:createHash('sha256').update(body).digest('hex')});
const manifest={pages:{'/':[path],'/exhibition.html':[path]},assets:new Map([[path,fingerprint(moduleBody)]])};
function fixture(verify,metadata){
 let reads=0;const calls=[];
 const fetchImpl=async url=>{
  calls.push(url.pathname);assert.equal(url.origin,origin);
  if(url.pathname==='/api/release')return metadata(++reads);
  if(url.pathname===path)return new Response(moduleBody,{headers:{'content-type':'application/javascript'}});
  return new Response(html,{headers:{'content-type':'text/html'}});
 };
 return {calls,run:()=>verify({site:origin,origin,...expected,manifest,fetchImpl})};
}
const response=(cache='no-store',type='application/json',data=expected)=>new Response(JSON.stringify(data),{headers:{'cache-control':cache,'content-type':type}});
for(const [name,verify] of [['full',qualifyRollout],['fast',verifyFastRollout]]){
 test(name+' accepts a genuine no-store directive with quoted extension commas',async()=>{
  const f=fixture(verify,()=>response('private, x-example="one, two", NO-STORE','application/json; charset=utf-8'));
  const r=await f.run();assert.equal(r.workerVersion,expected.workerVersion);assert.equal(f.calls.filter(x=>x==='/api/release').length,2);
 });
 for(const header of ['x-example="one, no-store, two"','no-store=invalid','no-store, x-example="unterminated'])test(name+' rejects malformed or quoted no-store: '+header,async()=>{
  const f=fixture(verify,()=>response(header));await assert.rejects(f.run(),/not marked no-store/);assert.deepEqual(f.calls,['/api/release']);
 });
 for(const phase of [1,2])test(name+' requires JSON media type on metadata read '+phase,async()=>{
  const f=fixture(verify,n=>response('no-store',n===phase?'text/plain':'application/json'));
  await assert.rejects(f.run(),/Unexpected content type for \/api\/release/);
 });
 test(name+' rejects valid but oversized metadata on both initial and final reads',async()=>{
  for(const phase of [1,2]){
   const f=fixture(verify,n=>response('no-store','application/json',n===phase?{...expected,padding:'x'.repeat(65536)}:expected));
   await assert.rejects(f.run(),/Release metadata exceeds byte limit/);
  }
 });
 test(name+' cancels an oversized streaming body without consuming the rest',async()=>{
  let canceled=0,pulls=0;
  const bytes=new TextEncoder().encode(JSON.stringify({...expected,padding:'x'.repeat(100000)}));
  const stream=new ReadableStream({pull(controller){const start=pulls++*4096;if(start>=bytes.length){controller.close();return;}controller.enqueue(bytes.subarray(start,start+4096));},cancel(){canceled++;}});
  const f=fixture(verify,()=>new Response(stream,{headers:{'cache-control':'no-store','content-type':'application/json'}}));
  await assert.rejects(f.run(),/Release metadata exceeds byte limit/);
  assert.equal(canceled,1);assert(pulls<Math.ceil(bytes.length/4096));assert.deepEqual(f.calls,['/api/release']);
 });
 test(name+' rejects invalid JSON without starting asset requests',async()=>{
  const f=fixture(verify,()=>new Response('{',{headers:{'cache-control':'no-store','content-type':'application/json'}}));
  await assert.rejects(f.run(),SyntaxError);assert.deepEqual(f.calls,['/api/release']);
 });
}
