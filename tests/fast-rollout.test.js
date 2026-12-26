// tests/fast-rollout.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {verifyFastRollout,fastOrigin} from '../tools/fast-rollout.mjs';

const expected={workerVersion:'11111111-2222-4333-8444-555555555555',version:'0.5.1',rules:39,builtAt:'2026-12-26T20:00:00.000Z'};
const entries={
 '/':'<html><script type="module" src="/assets/game-abcdefgh.js"></script><link rel="modulepreload" href="/assets/shared-abcdefgh.js"></html>',
 '/exhibition.html':'<html><script type="module" src="/assets/exhibition-abcdefgh.js"></script><link rel="modulepreload" href="/assets/shared-abcdefgh.js"></html>'
};
const modules=['/assets/exhibition-abcdefgh.js','/assets/game-abcdefgh.js','/assets/shared-abcdefgh.js'];
function fixture(overrides={}){
 const calls=[];let reads=0;
 function reply(path){
  if(path==='/api/release'){
   const index=reads++;
   const cfg=index===0?overrides.initial:overrides.final;
   return {body:cfg?.body??JSON.stringify({...expected,...cfg?.metadata}),status:cfg?.status??200,
    headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...cfg?.headers}};
  }
  if(path==='/exhibition.html'&&overrides.redirect)return {body:'',status:302,headers:{location:overrides.redirect}};
  const key=path==='/exhibition'?'/exhibition.html':path;
  if(Object.hasOwn(entries,key))return {body:entries[key],status:200,headers:{'content-type':'text/html; charset=utf-8',...overrides.html?.[key]}};
  if(modules.includes(path))return {body:'export {};',status:200,headers:{'content-type':'application/javascript',...overrides.moduleHeaders?.[path]}};
  return {body:'Not found',status:404,headers:{'content-type':'text/plain'}};
 }
 const fetchImpl=async(url,options)=>{
  assert.equal(url.origin,fastOrigin);assert.equal(options.cache,'no-store');assert.equal(options.redirect,'manual');
  calls.push(url.pathname);const {body,status,headers}=reply(url.pathname);
  return new Response(body,{status,headers});
 };
 return {calls,reply,run:()=>verifyFastRollout({...expected,fetchImpl})};
}
test('stable fast receipt brackets documents and deduplicated modules',async()=>{
 const f=fixture(),r=await f.run();
 assert.deepEqual(r,{...expected,origin:fastOrigin,entries:Object.keys(entries),modules});
 assert.deepEqual(f.calls,['/api/release',...Object.keys(entries),...modules,'/api/release']);
});
test('initial stale Worker rejects before checking entry assets',async()=>{
 const f=fixture({initial:{metadata:{workerVersion:'old'}}});await assert.rejects(f.run(),/not the requested release/);
 assert.deepEqual(f.calls,['/api/release']);
});
for(const [label,metadata] of [['Worker',{workerVersion:'new'}],['package',{version:'0.6.0'}],['rules',{rules:40}],['build timestamp',{builtAt:'2026-12-26T20:00:01Z'}]])test(`rollover of ${label} during entry checks rejects`,async()=>{
 const f=fixture({final:{metadata}});await assert.rejects(f.run(),/changed during fast entry verification/);
 assert.equal(f.calls.at(-1),'/api/release');
});
test('a cacheable final release response cannot certify rollout',async()=>{
 const f=fixture({final:{headers:{'cache-control':'max-age=60'}}});await assert.rejects(f.run(),/not marked no-store/);
});
test('a failed final metadata request cannot certify rollout',async()=>{
 const f=fixture({final:{status:503}});await assert.rejects(f.run(),/\/api\/release HTTP 503/);
});
test('malformed final metadata cannot certify rollout',async()=>{
 const f=fixture({final:{body:'broken'}});await assert.rejects(f.run(),SyntaxError);
});
for(const page of Object.keys(entries))test(`valid HTML bytes served as text/plain for ${page} are rejected`,async()=>{
 const f=fixture({html:{[page]:{'content-type':'text/plain'}}});await assert.rejects(f.run(),/Unexpected content type/);
});
test('an HTML response with no declared content type is rejected',async()=>{
 const f=fixture({html:{'/':{'content-type':''}}});await assert.rejects(f.run(),/Unexpected content type/);
});
for(const phase of ['initial','final'])test(`${phase} release metadata must be JSON MIME`,async()=>{
 const f=fixture({[phase]:{headers:{'content-type':'text/plain'}}});await assert.rejects(f.run(),/Unexpected content type for \/api\/release/);
});
test('wrong script MIME still rejects',async()=>{
 const f=fixture({moduleHeaders:{[modules[0]]:{'content-type':'text/html'}}});await assert.rejects(f.run(),/Unexpected content type/);
});
test('known same-origin exhibition canonical redirect remains supported',async()=>{
 const f=fixture({redirect:'/exhibition'});const r=await f.run();assert.deepEqual(r.modules,modules);assert.ok(f.calls.includes('/exhibition'));
});
test('external exhibition redirect still rejects without following it',async()=>{
 const f=fixture({redirect:'https://example.invalid/exhibition'});await assert.rejects(f.run(),/Unexpected exhibition redirect/);
 assert.ok(!f.calls.includes('/exhibition'));
});
// Real Node HTTP with an isolated fixture; no external or production request.
test('real HTTP fetch detects changing metadata with still-readable old asset URLs',async t=>{
 const f=fixture({final:{metadata:{workerVersion:'new'}}});const seen=[];
 const server=createServer((req,res)=>{seen.push(req.url);const {body,status,headers}=f.reply(req.url);res.writeHead(status,headers);res.end(body);});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
 await assert.rejects(verifyFastRollout({...expected,origin:`http://127.0.0.1:${server.address().port}`}),/changed during fast entry verification/);
 assert.deepEqual(seen,['/api/release',...Object.keys(entries),...modules,'/api/release']);
});
