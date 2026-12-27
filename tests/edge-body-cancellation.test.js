// tests/edge-body-cancellation.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {smallJSON,smallText} from '../edge/request.js';

const encoder=new TextEncoder();
function streamed(chunks,{headers={},cancel=()=>{},fail=false}={}) {
  let canceled=0;
  const body=new ReadableStream({
    pull(controller){
      if(chunks.length)controller.enqueue(encoder.encode(chunks.shift()));
      else if(fail)controller.error(Error('read failed'));
      else if(!canceled)controller.close();
    },
    cancel(){canceled++;return cancel();},
  },{highWaterMark:0});
  return {request:new Request('https://ring.example/api/rooms',{
    method:'POST',body,duplex:'half',headers:{'content-type':'application/json',...headers},
  }),canceled:()=>canceled};
}
async function beforeDeadline(promise,ms=250){
  let timer;
  try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('response waited for stream cancellation')),ms);})]);}
  finally{clearTimeout(timer);}
}

test('oversized upload responds 413 before a pending cancellation settles',async()=>{
  let release;
  const pending=new Promise(resolve=>{release=resolve;});
  const f=streamed(['x'.repeat(65),'unread'],{cancel:()=>pending});
  const result=smallJSON(f.request,64);
  try{
    const rejected=await beforeDeadline(result);
    assert.equal(rejected.error.status,413);
    assert.equal(rejected.error.headers.get('cache-control'),'no-store');
    assert.equal(f.canceled(),1);
    assert.equal(f.request.body.locked,false);
  }finally{release();await result;}
});

test('rejected underlying cancellation cannot change the known 413 into 400',async()=>{
  const f=streamed(['x'.repeat(65),'unread'],{cancel:()=>Promise.reject(Error('transport closed'))});
  const result=await smallText(f.request,64);
  assert.equal(result.error.status,413);
  assert.equal(f.canceled(),1);
  assert.equal(f.request.body.locked,false);
});

test('oversized honest and understated uploads retain the existing limits',async()=>{
  const honest=streamed(['x'],{headers:{'content-length':'65'}});
  assert.equal((await smallJSON(honest.request,64)).error.status,413);
  const understated=streamed(['x'.repeat(65),'unread'],{headers:{'content-length':'1'}});
  assert.equal((await smallJSON(understated.request,64)).error.status,413);
  assert.equal(understated.canceled(),1);
});

test('valid fragmented JSON preserves exact UTF-8 bytes and forwarding headers',async()=>{
  const raw='{"name":"é🌍"}';
  const f=streamed(['','{"name":"','é','🌍','"}',''],{headers:{'content-length':'1','x-ringfall-rules':'39'}});
  const result=await smallJSON(f.request,encoder.encode(raw).byteLength);
  assert.deepEqual(result.value,{name:'é🌍'});
  assert.equal(result.request.headers.get('content-length'),String(encoder.encode(raw).byteLength));
  assert.equal(result.request.headers.get('x-ringfall-rules'),'39');
  assert.equal(await result.request.text(),raw);
  assert.equal(f.canceled(),0);
  assert.equal(f.request.body.locked,false);
});

test('malformed bodies and transport read failures retain their existing errors',async()=>{
  for(const chunks of [['[]'],['{']])assert.equal((await smallJSON(streamed(chunks).request,64)).error.status,400);
  const f=streamed(['{'],{fail:true});
  assert.equal((await smallJSON(f.request,64)).error.status,400);
  assert.equal(f.request.body.locked,false);
  assert.equal((await smallJSON(streamed(['{}'],{headers:{'content-type':'text/plain'}}).request,64)).error.status,415);
});
