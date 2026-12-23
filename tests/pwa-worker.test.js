// tests/pwa-worker.test.js
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFile} from "node:fs/promises";
import {createHash,webcrypto} from "node:crypto";
import {MessageChannel} from "node:worker_threads";

const source=await readFile(new URL("../src/pwa-worker.js",import.meta.url),"utf8");
const origin="https://game.test",build="0123456789abcdef01234567";
const shellName="frwf2-shell-"+build,dataName="frwf2-assets-"+build;
const bodies={
  "/index.html":"<h1>Original match desk</h1>","/offline.html":"<h1>Offline help</h1>",
  "/manifest.webmanifest":'{"id":"/"}',"/assets/main.js":"export const game=1;",
  "/icons/game.png":"icon bytes","/assets/lazy.js":"export const arena=1;",
  "/characters/chad.glb":"original high detail model","/audio/theme.mp3":"0123456789",
  "/exhibition.html":"<h1>Exhibition</h1>",
};
const shell=["/index.html","/offline.html","/manifest.webmanifest","/assets/main.js","/icons/game.png"];
const assets=Object.entries(bodies).map(([url,body])=>({url,bytes:Buffer.byteLength(body),
  integrity:"sha256-"+createHash("sha256").update(body).digest("base64")}));
const manifest={schema:1,build,assets,shell,documents:{"/":"/index.html","/index.html":"/index.html",
  "/exhibition.html":"/exhibition.html","/exhibition":"/exhibition.html","/offline.html":"/offline.html"},
  totalBytes:assets.reduce((sum,item)=>sum+item.bytes,0),
  shellBytes:assets.filter(item=>shell.includes(item.url)).reduce((sum,item)=>sum+item.bytes,0)};

function harness(options={}) {
  const handlers=new Map(),cacheMaps=new Map(),network=[],messages=[],clients=[];
  let skipCount=0,claimCount=0,networkHook=null,cacheReadError=false,cachePutError=false,cacheDeleteHook=null;
  const state={skipError:false,active:options.active??false,matchAllHook:null,now:null};
  function client(id="first",safe=true,url=origin+"/") {
    const result={id,url,type:"window",safe,reply:true,
      postMessage(message,ports=[]) {
        messages.push({client:id,...structuredClone(message)});
        if(message.type==="FRWF_PWA_IDLE_QUERY"&&result.reply)
          ports[0].postMessage({safe:typeof result.safe==="function"?result.safe(message):result.safe,token:message.token});
      }};
    clients.push(result);return result;
  }
  const first=client();
  const caches={
    async open(name) {
      if(cacheReadError)throw Error("CacheStorage is unavailable");
      if(!cacheMaps.has(name))cacheMaps.set(name,new Map());
      const values=cacheMaps.get(name);
      return {
        async match(key){return values.get(typeof key==="string"?key:key.url)?.clone();},
        async put(key,value){if(cachePutError)throw new DOMException("full","QuotaExceededError");values.set(typeof key==="string"?key:key.url,value.clone());},
        async delete(key){return values.delete(typeof key==="string"?key:key.url);},
      };
    },
    async keys(){return [...cacheMaps.keys()];},
    async delete(name){if(cacheDeleteHook)await cacheDeleteHook(name);return cacheMaps.delete(name);},
  };
  const self={__FRWF_PWA_MANIFEST__:structuredClone(manifest),location:new URL(origin+"/sw.js"),
    registration:{scope:origin+"/",get active(){return state.active?{}:null;}},
    clients:{async matchAll(){return state.matchAllHook?state.matchAllHook():clients;},async claim(){claimCount++;}},
    async skipWaiting(){skipCount++;if(state.skipError)throw Error("activation failed");},
    addEventListener(name,handler){handlers.set(name,handler)},
  };
  const fetch=async input=>{
    const request=input instanceof Request?input:new Request(input);
    network.push({url:request.url,method:request.method,range:request.headers.get("Range")});
    if(networkHook)return networkHook(request);
    const body=bodies[new URL(request.url).pathname];
    if(body===undefined)throw TypeError("offline");
    return new Response(body,{status:200,headers:{"Content-Type":request.url.endsWith(".html")?"text/html":"application/octet-stream"}});
  };
  vm.runInNewContext(source,{self,caches,fetch,crypto:webcrypto,URL,URLPattern:options.URLPattern,
    Request,Response,Headers,AbortController,DOMException,Uint8Array,MessageChannel,btoa,
    performance:{now:()=>state.now??performance.now()},
    setTimeout:(callback,ms)=>setTimeout(callback,Math.min(ms,80)),clearTimeout,console},{filename:"pwa-worker.js"});

  function beginMessage(type,{from=first,data={},port=true}={}) {
    const replies=[],waits=[];
    const responsePort={postMessage:message=>replies.push(structuredClone(message))};
    handlers.get("message")({data:{type,...data},source:from,ports:port?[responsePort]:[],waitUntil:promise=>waits.push(promise)});
    return {replies,promise:Promise.all(waits).then(()=>replies.at(-1))};
  }
  return {first,clients,client,cacheMaps,network,messages,state,caches,manifest,
    get skipCount(){return skipCount},get claimCount(){return claimCount},
    set networkHook(value){networkHook=value},set cacheReadError(value){cacheReadError=value},
    set cachePutError(value){cachePutError=value},set cacheDeleteHook(value){cacheDeleteHook=value},
    async install(addRoutes) {
      const waits=[];handlers.get("install")({addRoutes,waitUntil:promise=>waits.push(promise)});
      await Promise.all(waits);
    },
    async activateEvent(){const waits=[];handlers.get("activate")({waitUntil:promise=>waits.push(promise)});await Promise.all(waits);},
    beginMessage,async send(type,args){return beginMessage(type,args).promise;},
    async route(url,{navigation=false,method="GET",headers={}}={}) {
      const request=new Request(new URL(url,origin),{method,headers}),waits=[];let answer;
      if(navigation)Object.defineProperty(request,"mode",{value:"navigate"});
      handlers.get("fetch")({request,respondWith:promise=>{answer=Promise.resolve(promise)},waitUntil:promise=>waits.push(promise)});
      if(!answer)return {handled:false};
      const response=await answer;await Promise.all(waits);return {handled:true,response};
    },
  };
}

test("installation caches exact core only and never auto-activates or claims active documents",async()=>{
  const h=harness();await h.install();await h.activateEvent();
  assert.equal(h.skipCount,0);assert.equal(h.claimCount,0);
  assert.deepEqual(h.network.map(item=>new URL(item.url).pathname),shell);
  const result=await h.send("FRWF_PWA_STATUS");
  assert(result.ok);assert(result.status.shellReady);assert(!result.status.ready);
  assert.equal(result.status.completed,shell.length);
  assert.equal(result.status.bytes,manifest.shellBytes);
});

test("known app navigations stay on the installed build even when the network deploy changes",async()=>{
  const h=harness();await h.install();h.networkHook=()=>new Response("<h1>New mismatched build</h1>");
  const calls=h.network.length;
  for(const url of ["/","/?quick=1","/index.html?room=invite"]) {
    const {response}=await h.route(url,{navigation:true});
    assert.equal(response.status,200);assert.equal(await response.text(),bodies["/index.html"]);
  }
  assert.equal(h.network.length,calls);
});

test("API traffic, combat writes, cross-origin requests and unknown scripts bypass the cache",async()=>{
  const h=harness();await h.install();const before=h.network.length;
  for(const [url,options] of [["/api",{}],["/api/rooms",{}],["/api/rooms",{method:"POST"}],
    ["/assets/main.js",{method:"POST"}],["https://other.test/assets/main.js",{}],["/not-a-bundle.js",{}],
    ["/socket",{headers:{Upgrade:"websocket"}}]])assert(!(await h.route(url,options)).handled,url);
  assert.equal(h.network.length,before);
});

test("offline unknown navigation gets dedicated help while missing assets never receive HTML",async()=>{
  const h=harness();await h.install();h.networkHook=()=>{throw TypeError("offline")};
  assert.equal(await (await h.route("/unpublished-route",{navigation:true})).response.text(),bodies["/offline.html"]);
  const missing=(await h.route("/assets/lazy.js")).response;
  assert.equal(missing.status,503);assert(missing.headers.get("Content-Type").startsWith("text/plain"));
  assert(!(await missing.text()).includes("<h1>"));
});

test("mandatory asset size/digest mismatch or partial content rejects installation without a false ready cache",async()=>{
  for(const kind of ["size","digest","partial"]) {
    const h=harness();h.networkHook=request=>{
      const original=bodies[new URL(request.url).pathname];
      return new Response(kind==="size"?"wrong":kind==="digest"?"x".repeat(original.length):original,{status:kind==="partial"?206:200});
    };
    await assert.rejects(h.install());
    const result=await h.send("FRWF_PWA_STATUS");
    assert(!result.status.shellReady);assert(!result.status.ready);assert.equal(h.skipCount,0);
  }
});

test("a full download reports progress and survives worker-style status reads without a marker",async()=>{
  const h=harness();await h.install();const task=h.beginMessage("FRWF_PWA_DOWNLOAD");
  const result=await task.promise;
  assert(result.ok);assert(result.status.ready);assert.equal(result.status.bytes,manifest.totalBytes);
  assert(task.replies.some(item=>item.type==="FRWF_PWA_PROGRESS"));
  assert.equal(result.status.completed,assets.length);
  const optional=h.cacheMaps.get(dataName);
  optional.delete(origin+"/characters/chad.glb");
  const evicted=await h.send("FRWF_PWA_STATUS");
  assert(!evicted.status.ready);assert.equal(evicted.status.completed,assets.length-1);
  const before=h.network.length;
  assert((await h.send("FRWF_PWA_DOWNLOAD")).status.ready);
  assert.deepEqual(h.network.slice(before).map(item=>new URL(item.url).pathname),["/characters/chad.glb"]);
});

test("cache entry identity metadata prevents unverified entries from earning offline readiness",async()=>{
  const h=harness();await h.install();await h.send("FRWF_PWA_DOWNLOAD");
  h.cacheMaps.get(dataName).set(origin+"/characters/chad.glb",new Response("unvalidated bytes"));
  const result=await h.send("FRWF_PWA_STATUS");
  assert(!result.status.ready);assert.equal(result.status.completed,assets.length-1);
});

test("a busy second window pauses offline download without changing cache or game resources",async()=>{
  const h=harness();await h.install();h.client("active-match",false);const before=h.network.length;
  const result=await h.send("FRWF_PWA_DOWNLOAD");
  assert(result.ok);assert.equal(result.reason,"busy");assert(!result.status.ready);
  assert.equal(h.network.length,before);
  assert(h.messages.some(message=>message.purpose==="download"&&message.lock===false));
});

test("beginning play between assets stops the next transfer while preserving completed work",async()=>{
  const h=harness();await h.install();let probes=0;
  h.first.safe=message=>message.purpose!=="download"||++probes<2;
  const result=await h.send("FRWF_PWA_DOWNLOAD");
  assert.equal(result.reason,"busy");assert.equal(result.status.completed,shell.length+1);
  assert.equal(h.network.length,shell.length+1);
});

test("explicit cancellation aborts the in-flight download and leaves readiness false",async()=>{
  const h=harness();await h.install();let began;
  const started=new Promise(resolve=>{began=resolve});
  h.networkHook=request=>new Promise((_resolve,reject)=>{
    began();request.signal.addEventListener("abort",()=>reject(new DOMException("canceled","AbortError")),{once:true});
  });
  const task=h.beginMessage("FRWF_PWA_DOWNLOAD");await started;
  await h.send("FRWF_PWA_CANCEL");const result=await task.promise;
  assert(result.ok);assert.equal(result.reason,"canceled");assert(!result.status.ready);assert(!result.status.downloading);
});

test("quota failure retains the complete shell and produces an honest resumable failure",async()=>{
  const h=harness();await h.install();h.cachePutError=true;
  const result=await h.send("FRWF_PWA_DOWNLOAD");
  assert(!result.ok);assert.match(result.error,/not enough device storage/);
  assert(result.status.shellReady);assert(!result.status.ready);assert(!result.status.downloading);
  h.cachePutError=false;assert((await h.send("FRWF_PWA_DOWNLOAD")).status.ready);
});

test("CacheStorage denial does not break a valid online document or asset",async()=>{
  const h=harness();h.cacheReadError=true;
  for(const [url,navigation] of [["/",true],["/assets/lazy.js",false]]) {
    const result=await h.route(url,{navigation});
    assert.equal(result.response.status,200);
  }
  const result=await h.send("FRWF_PWA_STATUS");
  assert(!result.ok);assert(!result.status.ready);
});

test("a quota failure during ordinary loading still returns the valid requested resource",async()=>{
  const h=harness();await h.install();h.cachePutError=true;
  const result=await h.route("/assets/lazy.js");
  assert.equal(result.response.status,200);assert.equal(await result.response.text(),bodies["/assets/lazy.js"]);
  assert.equal((await h.send("FRWF_PWA_STATUS")).status.completed,shell.length);
});

test("cached full audio supports valid range requests and rejects invalid ranges",async()=>{
  const h=harness();await h.install();await h.send("FRWF_PWA_DOWNLOAD");
  h.networkHook=()=>{throw Error("offline")};
  for(const [range,text,contentRange] of [["bytes=2-5","2345","bytes 2-5/10"],["bytes=-3","789","bytes 7-9/10"],["bytes=7-","789","bytes 7-9/10"]]) {
    const response=(await h.route("/audio/theme.mp3",{headers:{Range:range}})).response;
    assert.equal(response.status,206);assert.equal(await response.text(),text);assert.equal(response.headers.get("Content-Range"),contentRange);
  }
  for(const range of ["bytes=99-","bytes=4-2","bytes=-0","bytes=0-1,4-5"])
    assert.equal((await h.route("/audio/theme.mp3",{headers:{Range:range}})).response.status,416);
});

test("update activation fails closed for busy, absent or newly opened windows",async()=>{
  for(const kind of ["busy","silent","new-window"]) {
    const h=harness();await h.install();
    if(kind==="busy")h.client("match",false);
    if(kind==="silent")h.client("legacy",true).reply=false;
    if(kind==="new-window") {
      let reads=0;h.state.matchAllHook=()=>++reads===1?h.clients:[...h.clients,{id:"new",url:origin+"/"}];
    }
    const result=await h.send("FRWF_PWA_ACTIVATE");
    assert(!result.ok,kind);assert.equal(h.skipCount,0,kind);
    assert(h.messages.some(message=>message.type==="FRWF_PWA_UPDATE_RELEASE"),kind);
    assert(!h.messages.some(message=>message.type==="FRWF_PWA_UPDATE_COMMIT"),kind);
  }
});

test("a unanimous idle transaction commits an explicit update without deleting any old cache",async()=>{
  const h=harness();await h.install();h.client("other-desk");
  await h.caches.open("frwf2-assets-aaaaaaaaaaaaaaaaaaaaaaaa");await h.caches.open("other-app-cache");
  const result=await h.send("FRWF_PWA_ACTIVATE");
  assert(result.ok);assert.equal(h.skipCount,1);assert.equal(h.claimCount,0);
  assert.equal(h.messages.filter(message=>message.type==="FRWF_PWA_UPDATE_COMMIT").length,2);
  assert(h.cacheMaps.has("frwf2-assets-aaaaaaaaaaaaaaaaaaaaaaaa"));assert(h.cacheMaps.has("other-app-cache"));
});

test("failed skipWaiting releases client leases without committing a stranded reload state",async()=>{
  const h=harness();await h.install();h.state.skipError=true;
  const result=await h.send("FRWF_PWA_ACTIVATE");
  assert(!result.ok);assert.equal(h.skipCount,1);
  assert(h.messages.some(message=>message.type==="FRWF_PWA_UPDATE_RELEASE"));
  assert(!h.messages.some(message=>message.type==="FRWF_PWA_UPDATE_COMMIT"));
});

test("an active old-worker download is represented by a busy client and blocks waiting activation",async()=>{
  const waiting=harness();await waiting.install();
  waiting.first.safe=message=>message.purpose!=="activate";
  const result=await waiting.send("FRWF_PWA_ACTIVATE");
  assert(!result.ok);assert.equal(waiting.skipCount,0);
});

test("explicit removal clears optional game generations only after all windows consent",async()=>{
  const h=harness();await h.install();await h.send("FRWF_PWA_DOWNLOAD");
  for(const name of ["frwf2-assets-aaaaaaaaaaaaaaaaaaaaaaaa","frwf2-shell-aaaaaaaaaaaaaaaaaaaaaaaa","other-app-cache"])
    await h.caches.open(name);
  const result=await h.send("FRWF_PWA_CLEAR");
  assert(result.ok);assert(result.status.shellReady);assert(!result.status.ready);
  assert(!h.cacheMaps.has("frwf2-assets-aaaaaaaaaaaaaaaaaaaaaaaa"));
  assert(h.cacheMaps.has("frwf2-shell-aaaaaaaaaaaaaaaaaaaaaaaa"));assert(h.cacheMaps.has("other-app-cache"));
  assert.equal(result.status.completed,shell.length);
});

test("removal snapshots existing optional generations before asking for client leases",async()=>{
  const h=harness();await h.install();await h.send("FRWF_PWA_DOWNLOAD");
  const previous="frwf2-assets-aaaaaaaaaaaaaaaaaaaaaaaa",later="frwf2-assets-bbbbbbbbbbbbbbbbbbbbbbbb";
  await h.caches.open(previous);
  h.caches.keys=async()=>{
    assert(!h.messages.some(message=>message.purpose==="clear"),"enumeration must not spend the client lease");
    return [...h.cacheMaps.keys()];
  };
  h.first.safe=message=>{
    if(message.purpose==="clear")h.cacheMaps.set(later,new Map());
    return true;
  };
  const result=await h.send("FRWF_PWA_CLEAR");
  assert(result.ok);assert(!h.cacheMaps.has(previous));
  assert(h.cacheMaps.has(later),"a generation created after consent began was not a deletion candidate");
});

test("a delayed deletion settles before completion and stops further scheduling at the lease budget",async()=>{
  const h=harness();await h.install();await h.send("FRWF_PWA_DOWNLOAD");
  const previous="frwf2-assets-aaaaaaaaaaaaaaaaaaaaaaaa",older="frwf2-assets-bbbbbbbbbbbbbbbbbbbbbbbb";
  await h.caches.open(previous);await h.caches.open(older);
  h.state.now=0;
  h.first.safe=message=>{
    if(message.purpose==="clear")h.state.now=1000;
    return true;
  };
  let entered,release;
  const started=new Promise(resolve=>{entered=resolve}),pending=new Promise(resolve=>{release=resolve});
  const deleted=[];
  h.cacheDeleteHook=async name=>{
    deleted.push(name);
    if(deleted.length===1){entered();await pending;}
  };
  const task=h.beginMessage("FRWF_PWA_CLEAR",{data:{requestId:"bounded-clear"}});
  await started;
  assert(!h.messages.some(message=>message.type==="FRWF_PWA_CLEAR_FINISHED"));
  assert(!h.messages.some(message=>message.type==="FRWF_PWA_UPDATE_RELEASE"));
  h.state.now=7500;release();
  const result=await task.promise;
  assert(!result.ok);assert.match(result.error,/removal paused/);
  assert.deepEqual(deleted,[dataName],"the vote and pending deletion share one 7.5-second scheduling budget");
  assert(h.cacheMaps.has(previous));assert(h.cacheMaps.has(older));
  const query=h.messages.find(message=>message.purpose==="clear");
  assert(h.messages.some(message=>message.type==="FRWF_PWA_UPDATE_RELEASE"&&message.token===query.token));
  assert.deepEqual(h.messages.filter(message=>message.type==="FRWF_PWA_CLEAR_FINISHED"),
    [{client:"first",type:"FRWF_PWA_CLEAR_FINISHED",requestId:"bounded-clear"}]);
});

test("identified removal results complete before status reads, including failures before a lease",async()=>{
  for(const stage of ["success","enumerate","version","busy","delete"]) {
    const h=harness();await h.install();await h.send("FRWF_PWA_DOWNLOAD");
    const requestId="clear-"+stage,data={requestId};
    if(stage==="enumerate")h.caches.keys=async()=>{throw Error("Cache enumeration failed");};
    if(stage==="version")data.build="a-different-build";
    if(stage==="busy")h.first.safe=false;
    if(stage==="delete")h.cacheDeleteHook=async()=>{throw Error("Cache deletion failed");};
    const open=h.caches.open;
    const scans=[];
    h.caches.open=async name=>{
      scans.push(h.messages.some(message=>message.type==="FRWF_PWA_CLEAR_FINISHED"&&message.requestId===requestId));
      return open(name);
    };
    const result=await h.send("FRWF_PWA_CLEAR",{data});
    assert.equal(result.ok,stage==="success",stage);assert(scans.length>0,stage);
    assert(scans.every(Boolean),"completion must precede status enumeration after "+stage);
    assert.deepEqual(h.messages.filter(message=>message.type==="FRWF_PWA_CLEAR_FINISHED"),
      [{client:"first",type:"FRWF_PWA_CLEAR_FINISHED",requestId}],stage);
    const query=h.messages.find(message=>message.purpose==="clear");
    if(query)assert(h.messages.some(message=>message.type==="FRWF_PWA_UPDATE_RELEASE"&&message.token===query.token),stage);
  }
});

test("removal identifiers are optional and bounded before any cache mutation",async()=>{
  const h=harness();await h.install();await h.send("FRWF_PWA_DOWNLOAD");
  for(const requestId of [null,42,{},"","x".repeat(161)]) {
    const result=await h.send("FRWF_PWA_CLEAR",{data:{requestId}});
    assert(!result.ok);assert.match(result.error,/identifier is invalid/);assert(result.status.ready);
  }
  assert(!h.messages.some(message=>message.purpose==="clear"||message.type==="FRWF_PWA_CLEAR_FINISHED"));
  const requestId="x".repeat(160);
  assert((await h.send("FRWF_PWA_CLEAR",{data:{requestId}})).ok);
  assert.deepEqual(h.messages.filter(message=>message.type==="FRWF_PWA_CLEAR_FINISHED"),
    [{client:"first",type:"FRWF_PWA_CLEAR_FINISHED",requestId}]);
  h.messages.length=0;
  assert((await h.send("FRWF_PWA_CLEAR")).ok);
  assert(!h.messages.some(message=>message.type==="FRWF_PWA_CLEAR_FINISHED"));
});

test("a closed completion recipient does not turn successful removal into a failed port reply",async()=>{
  const h=harness();await h.install();await h.send("FRWF_PWA_DOWNLOAD");
  const post=h.first.postMessage;
  let attempted=0;
  h.first.postMessage=(message,...args)=>{
    if(message.type==="FRWF_PWA_CLEAR_FINISHED"){attempted++;throw Error("Window closed");}
    return post(message,...args);
  };
  const result=await h.send("FRWF_PWA_CLEAR",{data:{requestId:"closed-window"}});
  assert(result.ok);assert.equal(attempted,1);assert(result.status.shellReady);assert(!result.status.ready);
});

test("new downloads cannot race the deletion transaction",async()=>{
  const h=harness();await h.install();await h.send("FRWF_PWA_DOWNLOAD");
  let entered,release;const deleting=new Promise(resolve=>{entered=resolve});
  h.cacheDeleteHook=()=>new Promise(resolve=>{release=resolve;entered()});
  const clear=h.beginMessage("FRWF_PWA_CLEAR");await deleting;
  const concurrent=await h.send("FRWF_PWA_DOWNLOAD");
  assert(!concurrent.ok);assert.match(concurrent.error,/current update or storage operation/);
  release();assert((await clear.promise).ok);
});

test("unsafe update preparation does not fetch a new shell during active gameplay",async()=>{
  const h=harness({active:true});h.first.safe=false;
  await assert.rejects(h.install(),/Finish play/);assert.equal(h.network.length,0);
});

test("starting play during first installation aborts remaining shell transfer",async()=>{
  const h=harness();let began;
  const started=new Promise(resolve=>{began=resolve});
  h.networkHook=request=>new Promise((_resolve,reject)=>{
    began();request.signal.addEventListener("abort",()=>reject(new DOMException("canceled","AbortError")),{once:true});
  });
  const installing=h.install();const rejection=assert.rejects(installing,{name:"AbortError"});
  await started;await h.send("FRWF_PWA_CANCEL");await rejection;
  assert.equal(h.network.length,1);assert(!(await h.send("FRWF_PWA_STATUS")).status.shellReady);
});

test("an active match blocks explicit removal of every offline generation",async()=>{
  const h=harness();await h.install();await h.send("FRWF_PWA_DOWNLOAD");
  h.client("playing",false);
  const before=[...h.cacheMaps.get(dataName).keys()];
  const result=await h.send("FRWF_PWA_CLEAR");
  assert(!result.ok);assert.deepEqual([...h.cacheMaps.get(dataName).keys()],before);
  assert(result.status.ready);
});

test("optional static API routing can fail without breaking normal installation or network bypass",async()=>{
  class Pattern {constructor(input){this.input=input}}
  const h=harness({URLPattern:Pattern});let rules;
  await h.install(value=>{rules=value;return Promise.reject(Error("not supported"))});
  assert.equal(rules.length,2);assert.equal(rules[0].source,"network");
  assert.equal(rules[1].condition.urlPattern.input.pathname,"/api/*");
  assert(!(await h.route("/api/rooms")).handled);
  assert((await h.send("FRWF_PWA_STATUS")).status.shellReady);
});

test("foreign or missing window identity cannot trigger downloads, clearing or activation",async()=>{
  const h=harness();await h.install();const before=h.network.length;
  for(const from of [null,{id:"foreign",url:"https://other.test/"},{url:origin+"/"}])
    for(const type of ["FRWF_PWA_DOWNLOAD","FRWF_PWA_CLEAR","FRWF_PWA_ACTIVATE"])
      assert.equal(await h.send(type,{from}),undefined);
  assert.equal(h.skipCount,0);assert.equal(h.network.length,before);
});
