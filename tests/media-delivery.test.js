// tests/media-delivery.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {byteRange,mediaPath} from "../edge/media-policy.js";
import {deliverMedia,objectMatches} from "../edge/media-delivery.js";
import {r2Config} from "../tools/r2-media.mjs";
const path="/characters/hero.123456789abc.glb",url="https://frwf2.ja1.io"+path;
const hash="a".repeat(64),entry={sha256:hash,key:"media/v1/"+hash,size:5,type:"model/gltf-binary"};
const manifest={[path]:entry},calls=[];
const env={MEDIA:{head:async()=>({size:5}),get:async(key,opts)=>{calls.push([key,opts]);const r=opts?.range;return {size:5,body:new Uint8Array([1,2,3,4,5]).slice(r?.offset??0,r?r.offset+r.length:5)};}},ASSETS:{fetch:async()=>new Response("fallback")}};
test("strict single ranges and public paths",()=>{
 assert.deepEqual(byteRange("bytes=-2",5),{offset:3,length:2});assert.deepEqual(byteRange("bytes=2-99",5),{offset:2,length:3});
 for(const v of ["bytes=5-","bytes=3-1","bytes=0-1,3-4","bytes=-0"])assert.equal(byteRange(v,5),false);
 assert.ok(mediaPath(path));assert.ok(!mediaPath("/characters/../../private.123456789abc.glb"));
});
test("R2 full, partial, HEAD, conditional and fallback responses",async()=>{
 const read=(options,e=env)=>deliverMedia(new Request(url,options),e,null,manifest);
 let r=await read();assert.equal(r.status,200);assert.equal(r.headers.get("x-frwf-media"),"r2");assert.deepEqual([...new Uint8Array(await r.arrayBuffer())],[1,2,3,4,5]);
 r=await read({headers:{range:"bytes=1-2"}});assert.equal(r.status,206);assert.equal(r.headers.get("content-range"),"bytes 1-2/5");assert.deepEqual([...new Uint8Array(await r.arrayBuffer())],[2,3]);
 r=await read({method:"HEAD"});assert.equal(r.headers.get("content-length"),"5");assert.equal(await r.text(),"");
 r=await read({headers:{"if-none-match":'"sha256-'+hash+'"'}});assert.equal(r.status,304);
 r=await read({}, {...env,MEDIA:{get:async()=>null}});assert.equal(r.headers.get("x-frwf-media"),"static-fallback");
 r=await read({headers:{range:"bytes=0-1,3-4"}});assert.equal(r.headers.get("x-frwf-media"),"static-fallback");
 assert.equal(await deliverMedia(new Request("https://frwf2.ja1.io/api/show"),env,null,manifest),null);
});
test("R2 config is explicit and does not mutate standard configuration",()=>{
 const config='{"main": "edge/worker.js","assets":{"run_worker_first": ["/api/*"]}}';
 const prepared=JSON.parse(r2Config(config,"frwf2-media"));
 assert.equal(prepared.main,"edge/r2-worker.js");assert.equal(prepared.r2_buckets[0].binding,"MEDIA");
 assert.throws(()=>r2Config(config,""));assert.throws(()=>r2Config("{}", "frwf2-media"));
});

test("remote digest mismatch rejects even a same-size object",async()=>{
 const good=new Uint8Array(32).fill(0xaa).buffer,bad=new Uint8Array(32).fill(0xbb).buffer;
 assert.equal(objectMatches({size:5,checksums:{sha256:good}},entry),true);
 assert.equal(objectMatches({size:5,checksums:{sha256:bad}},entry),false);
 assert.equal(objectMatches({size:5},entry),true);
 const r=await deliverMedia(new Request(url),{...env,MEDIA:{get:async()=>({size:5,checksums:{sha256:bad},body:new Uint8Array(5)})}},null,manifest);
 assert.equal(r.headers.get("x-frwf-media"),"static-fallback");
});
