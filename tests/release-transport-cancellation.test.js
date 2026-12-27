// tests/release-transport-cancellation.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {qualifyRollout} from '../tools/release-evidence.mjs';
import {verifyFastRollout} from '../tools/fast-rollout.mjs';

const origin='https://fixture.invalid';
const expected={workerVersion:'11111111-2222-4333-8444-555555555555',version:'0.5.3',rules:39,builtAt:'2026-12-27T05:00:00.000Z'};
const asset='/assets/index-abcdefgh.js',source='export {};',html=`<script type="module" src="${asset}"></script>`;
const manifest={pages:{'/':[asset],'/exhibition.html':[asset]},assets:new Map([[asset,{bytes:Buffer.byteLength(source),sha256:createHash('sha256').update(source).digest('hex')} ]])};
const enc=new TextEncoder();
function response(body,type,status=200,headers={}){
  return new Response(body,{status,headers:{'content-type':type,...headers}});
}
function run(verify,override){
  const fetchImpl=async url=>override(url.pathname)??(url.pathname==='/api/release'
    ?response(JSON.stringify(expected),'application/json',200,{'cache-control':'no-store'})
    :url.pathname===asset?response(source,'application/javascript'):response(html,'text/html'));
  return verify({site:origin,origin,...expected,manifest,fetchImpl});
}
// A tee branch's cancel promise does not settle until its independent sibling
// is canceled or reaches EOF. The verifier must not wait on that sibling.
function pendingBody(t,body,type,status=200,headers={}){
  let canceled=0;
  const stream=new ReadableStream({start(controller){controller.enqueue(enc.encode(body));},cancel(){canceled++;}});
  const [branch,sibling]=stream.tee();
  t.after(async()=>{await Promise.allSettled([branch.locked?Promise.resolve():branch.cancel(),sibling.cancel()]);assert.equal(canceled,1);});
  return response(branch,type,status,headers);
}
async function rejectsPromptly(promise,pattern){
  let timer;
  try{
    await assert.rejects(Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Verifier waited for independent stream cancellation')),250);})]),pattern);
  }finally{clearTimeout(timer);}
}
for(const [name,verify] of [['fast',verifyFastRollout],['full',qualifyRollout]]){
  test(`${name}: HTTP failure does not wait on another stream consumer`,async t=>{
    const bad=pendingBody(t,'error','text/plain',503);
    await rejectsPromptly(run(verify,path=>path==='/api/release'?bad:null),/HTTP 503/);
  });
  test(`${name}: invalid redirect rejects without waiting on another consumer`,async t=>{
    const bad=pendingBody(t,'redirect','text/html',302,{location:'https://elsewhere.invalid/'});
    await rejectsPromptly(run(verify,path=>path==='/exhibition.html'?bad:null),/Unexpected exhibition redirect/);
  });
  test(`${name}: invalid module MIME rejects without waiting on another consumer`,async t=>{
    const bad=pendingBody(t,'wrong','text/plain');
    await rejectsPromptly(run(verify,path=>path===asset?bad:null),/Unexpected content type/);
  });
  test(`${name}: oversized module rejects without waiting on another consumer`,async t=>{
    const bad=pendingBody(t,'x'.repeat(1024),'application/javascript');
    await rejectsPromptly(run(verify,path=>path===asset?bad:null),/Asset size mismatch/);
    assert.equal(bad.body.locked,false);
  });
  test(`${name}: an unexpected response URL releases its unused body`,async()=>{
    let canceled=0;
    const body=new ReadableStream({start(c){c.enqueue(enc.encode(source));},cancel(){canceled++;}});
    const bad=response(body,'application/javascript');
    Object.defineProperty(bad,'url',{value:'https://elsewhere.invalid'+asset});
    await assert.rejects(run(verify,path=>path===asset?bad:null),/Unexpected release URL/);
    assert.equal(canceled,1);
  });
}
