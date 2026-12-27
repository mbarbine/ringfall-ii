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
  "/exhibition.html":"<h1>Exhibition</h1>","/assets/optional.css":"body{color:red}",
};
const shell=["/index.html","/offline.html","/manifest.webmanifest","/assets/main.js","/icons/game.png"];
const assets=Object.entries(bodies).map(([url,body])=>({url,bytes:Buffer.byteLength(body),
  integrity:"sha256-"+createHash("sha256").update(body).digest("base64")}));
const manifest={schema:1,build,assets,shell,documents:{"/":"/index.html","/index.html":"/index.html",
  "/exhibition.html":"/exhibition.html","/exhibition":"/exhibition.html","/offline.html":"/offline.html"},
  totalBytes:assets.reduce((sum,item)=>sum+item.bytes,0),
  shellBytes:assets.filter(item=>shell.includes(item.url)).reduce((sum,item)=>sum+item.bytes,0)};

// CacheStorage persists bytes and returns independent response bodies. Keeping
// live nested Response.clone streams in a Map is not equivalent to browser
// cache storage and can produce disturbed-body failures in Node's Fetch.
class StoredResponse extends Response {
  constructor(bytes,init){super(bytes.slice(0),init);this.storedBytes=bytes.slice(0);this.storedInit={status:this.status,statusText:this.statusText,headers:new Headers(this.headers)};}
  clone(){return new Response(this.storedBytes.slice(0),this.storedInit);}
}
function harness(options={}) {
  const buildManifest=options.manifest??manifest,buildBodies=options.bodies??bodies;
  const handlers=new Map(),cacheMaps=options.cacheMaps??new Map(),network=[],messages=[],clients=[];
  let skipCount=0,claimCount=0,networkHook=null,cacheReadError=false,cachePutError=false,cacheDeleteHook=null,cacheOpenHook=null,cacheMatchHook=null,clientGetHook=null;
  const state={skipError:false,skipWaitHook:null,active:options.active??false,matchAllHook:null,now:null};
  function client(id="first",safe=true,url=origin+"/") {
    const result={id,url,type:"window",safe,reply:true,completion:true,barrier:null,replyBarrier:true,
      postMessage(message,ports=[]) {
        messages.push({client:id,...structuredClone(message)});
        if(message.type==="FRWF_PWA_IDLE_QUERY"&&result.reply)
          ports[0].postMessage({safe:typeof result.safe==="function"?result.safe(message):result.safe,token:message.token,
            ...(message.completionRequired&&result.completion?{completion:true}:{})});
        if(message.type==="FRWF_PWA_BARRIER_QUERY"&&result.replyBarrier)
          ports[0].postMessage({token:message.token,blocked:!!result.barrier,operation:result.barrier===true?null:result.barrier});
      }};
    clients.push(result);return result;
  }
  const first=client();
  const caches={
    async open(name) {
      if(cacheReadError)throw Error("CacheStorage is unavailable");
      if(cacheOpenHook)await cacheOpenHook(name);
      if(!cacheMaps.has(name))cacheMaps.set(name,new Map());
      const values=cacheMaps.get(name);
      return {
        async match(key){
          const url=typeof key==="string"?key:key.url,response=values.get(url)?.clone();
          if(cacheMatchHook)await cacheMatchHook(name,url,response);
          return response;
        },
        async put(key,value){if(cachePutError)throw new DOMException("full","QuotaExceededError");
          const bytes=await value.arrayBuffer();
          values.set(typeof key==="string"?key:key.url,new StoredResponse(bytes,{status:value.status,statusText:value.statusText,headers:value.headers}));
        },
        async delete(key){return values.delete(typeof key==="string"?key:key.url);},
        async keys(){return [...values.keys()].map(key=>new Request(key));},
      };
    },
    async keys(){return [...cacheMaps.keys()];},
    async delete(name){if(cacheDeleteHook)await cacheDeleteHook(name);return cacheMaps.delete(name);},
  };
  const self={__FRWF_PWA_MANIFEST__:structuredClone(buildManifest),location:new URL(origin+"/sw.js"),
    registration:{scope:origin+"/",get active(){return state.active?{}:null;}},
    clients:{async matchAll(){return state.matchAllHook?state.matchAllHook():clients;},async get(id){const client=clients.find(c=>c.id===id);if(clientGetHook)await clientGetHook(id);return client;},async claim(){claimCount++;}},
    async skipWaiting(){skipCount++;if(state.skipWaitHook)await state.skipWaitHook();if(state.skipError)throw Error("activation failed");},
    addEventListener(name,handler){handlers.set(name,handler)},
  };
  const fetch=async input=>{
    const request=input instanceof Request?input:new Request(input);
    network.push({url:request.url,method:request.method,range:request.headers.get("Range")});
    if(networkHook)return networkHook(request);
    const body=buildBodies[new URL(request.url).pathname];
    if(body===undefined)throw TypeError("offline");
    const pathname=new URL(request.url).pathname;
    const type=pathname.endsWith(".html")?"text/html":pathname.endsWith(".js")?"text/javascript":
      pathname.endsWith(".css")?"text/css":"application/octet-stream";
    return new Response(body,{status:200,headers:{"Content-Type":type}});
  };
  vm.runInNewContext(source,{self,caches,fetch,crypto:webcrypto,URL,URLPattern:options.URLPattern,
    Request,Response,Headers,AbortController,DOMException,Uint8Array,MessageChannel,btoa,
    performance:{now:()=>state.now??performance.now()},
    setTimeout,clearTimeout,console},{filename:"pwa-worker.js"});

  function beginMessage(type,{from=first,data={},port=true}={}) {
    const replies=[],waits=[];
    const responsePort={postMessage:message=>replies.push(structuredClone(message))};
    handlers.get("message")({data:{type,...data},source:from,ports:port?[responsePort]:[],waitUntil:promise=>waits.push(promise)});
    return {replies,promise:Promise.all(waits).then(()=>replies.at(-1))};
  }
  return {first,clients,client,cacheMaps,network,messages,state,caches,manifest:buildManifest,
    get skipCount(){return skipCount},get claimCount(){return claimCount},
    set networkHook(value){networkHook=value},set cacheReadError(value){cacheReadError=value},
    set cachePutError(value){cachePutError=value},set cacheDeleteHook(value){cacheDeleteHook=value},
    set cacheOpenHook(value){cacheOpenHook=value},set cacheMatchHook(value){cacheMatchHook=value},set clientGetHook(value){clientGetHook=value},
    async install(addRoutes) {
      const waits=[];handlers.get("install")({addRoutes,waitUntil:promise=>waits.push(promise)});
      await Promise.all(waits);
    },
    async activateEvent(){const waits=[];handlers.get("activate")({waitUntil:promise=>waits.push(promise)});await Promise.all(waits);},
    beginMessage,async send(type,args){return beginMessage(type,args).promise;},
    async route(url,{navigation=false,method="GET",headers={},from,resultingClientId=from?.id,redirects=0}={}) {
      const request=new Request(new URL(url,origin),{method,headers}),waits=[];let answer;
      if(navigation)Object.defineProperty(request,"mode",{value:"navigate"});
      handlers.get("fetch")({request,clientId:navigation?"":from?.id??"",resultingClientId:navigation?resultingClientId??"":"",respondWith:promise=>{answer=Promise.resolve(promise)},waitUntil:promise=>waits.push(promise)});
      if(!answer)return {handled:false};
      const response=await answer;await Promise.all(waits);
      if(navigation&&response.status===302){assert(redirects<3,"navigation redirected too often");return this.route(response.headers.get("Location"),{navigation,method,headers,from,resultingClientId,redirects:redirects+1});}
      if(navigation&&from)from.url=request.url;
      return {handled:true,response,url:request.url,redirects};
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

test("late admission acquires its barrier before exact clear or activation completion, including completion before acknowledgement",async()=>{
  for(const purpose of ["clear","activate"])for(const timing of ["before-ack","after-ack"]) {
    const h=harness();await h.install();await h.send("FRWF_PWA_DOWNLOAD");
    let entered,finish;const started=new Promise(resolve=>{entered=resolve});
    const hold=()=>new Promise(resolve=>{finish=resolve;entered();});
    if(purpose==="clear")h.cacheDeleteHook=hold;else h.state.skipWaitHook=hold;
    const task=h.beginMessage(purpose==="clear"?"FRWF_PWA_CLEAR":"FRWF_PWA_ACTIVATE");await started;
    const original=h.messages.find(message=>message.purpose===purpose);
    h.first.barrier={purpose,token:original.token,execution:original.execution};
    const late=h.client("late");late.reply=false;let acknowledge;
    const post=late.postMessage;
    late.postMessage=(message,ports)=>{post(message,ports);if(message.type==="FRWF_PWA_IDLE_QUERY")
      acknowledge=()=>ports[0].postMessage({safe:true,token:message.token,completion:true});};
    const joining=h.beginMessage("FRWF_PWA_STATUS",{from:late,data:{admission:true,modules:[origin+"/assets/main.js"]}});
    assert(acknowledge);assert.equal(joining.replies.length,0);
    if(timing==="before-ack"){finish();await new Promise(resolve=>setImmediate(resolve));}
    acknowledge();const admitted=await joining.promise;assert(admitted.admission.ready);assert(admitted.admission.compatible);
    if(timing==="after-ack")finish();await task.promise;
    const terminal=purpose==="clear"?"FRWF_PWA_UPDATE_RELEASE":"FRWF_PWA_UPDATE_COMMIT";
    assert(h.messages.some(message=>message.client==="late"&&message.type===terminal&&message.token===original.token&&message.execution===original.execution),purpose+" "+timing);
  }
});

test("a late participant is released when joining changes the original idle vote",async()=>{
  const h=harness();await h.install();let deny,entered;
  const began=new Promise(resolve=>{entered=resolve});const post=h.first.postMessage;h.first.reply=false;
  h.first.postMessage=(message,ports)=>{post(message,ports);if(message.type==="FRWF_PWA_IDLE_QUERY"){
    deny=()=>ports[0].postMessage({safe:false,token:message.token,completion:true});entered();
  }};
  const clearing=h.beginMessage("FRWF_PWA_CLEAR");await began;
  const late=h.client("late");
  const admitted=await h.send("FRWF_PWA_STATUS",{from:late,data:{admission:true,modules:[origin+"/assets/main.js"]}});
  assert(admitted.admission.ready);deny();assert.equal((await clearing.promise).ok,false);
  assert(h.messages.some(message=>message.client==="late"&&message.type==="FRWF_PWA_UPDATE_RELEASE"));
});

test("restarted-worker admission waits for surviving maintenance barriers while ordinary busy peers remain admissible",async()=>{
  for(const purpose of ["clear","activate"]) {
    const h=harness();await h.install();const late=h.client("late");
    h.first.safe=false;h.first.barrier={purpose,token:"retired-operation",execution:"retired-execution"};
    let result=await h.send("FRWF_PWA_STATUS",{from:late,data:{admission:true,modules:[origin+"/assets/main.js"]}});
    assert.equal(result.admission.ready,false,purpose);
    assert.equal(h.skipCount,0,"checking must not retry activation");
    h.first.barrier=null;
    result=await h.send("FRWF_PWA_STATUS",{from:late,data:{admission:true,modules:[origin+"/assets/main.js"]}});
    assert(result.admission.ready,"a busy match without maintenance does not block a separate window");
    h.first.replyBarrier=false;
    assert.equal((await h.send("FRWF_PWA_STATUS",{from:late,data:{admission:true,modules:[origin+"/assets/main.js"]}})).admission.ready,false);
  }
});

test("admitted participants retain failed recovery barriers across retries and receive eventual verified completion",async()=>{
  for(const purpose of ["clear","activate"]) {
    const h=harness();await h.install();await h.send("FRWF_PWA_DOWNLOAD");let entered,finish;
    const started=new Promise(resolve=>{entered=resolve});
    const hold=()=>new Promise((resolve,reject)=>{finish=purpose==="clear"?()=>reject(Error("Delayed removal failed")):resolve;entered();});
    if(purpose==="clear")h.cacheDeleteHook=hold;else {h.state.skipWaitHook=hold;h.state.skipError=true;}
    const identity={purpose,token:"retired-token",execution:"retired-execution"};
    const retry=h.send("FRWF_PWA_RECOVER",{data:identity});await started;
    const late=h.client("late");
    const joined=await h.send("FRWF_PWA_STATUS",{from:late,data:{admission:true,modules:[origin+"/assets/main.js"]}});
    assert(joined.admission.ready);finish();assert.equal((await retry).ok,false);
    h.first.safe=false;
    assert.equal((await h.send("FRWF_PWA_RECOVER",{data:{...identity,execution:joined.execution}})).ok,false);
    assert(!h.messages.some(message=>message.client==="late"&&message.type==="FRWF_PWA_UPDATE_RELEASE"),purpose);
    assert.equal((await h.send("FRWF_PWA_DOWNLOAD")).ok,false);
    h.first.safe=true;h.cacheDeleteHook=null;h.state.skipWaitHook=null;h.state.skipError=false;
    const success=await h.send("FRWF_PWA_RECOVER",{data:{...identity,execution:joined.execution}});
    assert(success.ok,purpose);assert.equal(success.operation.state,purpose==="clear"?"interrupted":"committed");
    assert(h.messages.some(message=>message.client==="late"&&message.type===(purpose==="clear"?"FRWF_PWA_UPDATE_RELEASE":"FRWF_PWA_UPDATE_COMMIT")),purpose);
  }
});

test("optional removal inventory includes nonempty previous builds without inflating current readiness",async()=>{
  const h=harness();await h.install();
  const oldName="frwf2-assets-aaaaaaaaaaaaaaaaaaaaaaaa";
  await h.caches.open(oldName);
  await (await h.caches.open("unrelated-cache")).put(origin+"/other",new Response("unrelated"));
  let result=await h.send("FRWF_PWA_STATUS");
  assert.equal(result.status.removable,false,"empty optional caches and unrelated caches do not offer removal");
  await (await h.caches.open(oldName)).put(origin+"/old-model.glb",new Response("old pack"));
  result=await h.send("FRWF_PWA_STATUS");
  assert.equal(result.status.removable,true);
  assert.equal(result.status.completed,shell.length);assert.equal(result.status.bytes,manifest.shellBytes);
  assert.equal(result.status.ready,false);
  result=await h.send("FRWF_PWA_CLEAR");assert.equal(result.status.removable,false);
  assert(h.cacheMaps.has("unrelated-cache"));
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

test("an inventory read begun before removal cannot restore stale offline readiness",async()=>{
  for(const failAfterDeletion of [false,true]) {
    const h=harness();await h.install();await h.send("FRWF_PWA_DOWNLOAD");
    let entered,release,held=false;
    const started=new Promise(resolve=>{entered=resolve;});
    const pending=new Promise(resolve=>{release=resolve;});
    const open=h.caches.open;
    h.caches.open=async name=>{
      const cache=await open(name),match=cache.match;
      cache.match=async key=>{
        const response=await match(key);
        if(!held&&key===origin+"/characters/chad.glb") {
          held=true;entered();await pending;
        }
        return response;
      };
      return cache;
    };
    if(failAfterDeletion) {
      const remove=h.caches.delete;
      h.caches.delete=async name=>{await remove(name);throw Error("Storage failed after deleting the cache");};
    }
    const earlier=h.send("FRWF_PWA_STATUS");await started;
    await new Promise(resolve=>setImmediate(resolve));
    const cleared=await h.send("FRWF_PWA_CLEAR",{data:{requestId:"clear-during-status"}});
    assert.equal(cleared.ok,!failAfterDeletion);
    assert.equal(cleared.status.ready,false);
    release();
    const late=await earlier;
    assert(late.ok);assert.equal(late.status.ready,false);
    assert.equal(late.status.completed,shell.length);
    assert.equal(late.status.bytes,manifest.shellBytes);
    assert(late.status.shellReady);assert.equal(late.status.removable,false);
  }
});

test("inventory checks remain responsive and incomplete while a cache deletion is pending",async()=>{
  const h=harness();await h.install();await h.send("FRWF_PWA_DOWNLOAD");
  let entered,release;
  const started=new Promise(resolve=>{entered=resolve;});
  h.cacheDeleteHook=()=>new Promise(resolve=>{release=resolve;entered();});
  const clearing=h.beginMessage("FRWF_PWA_CLEAR");await started;
  const during=await h.send("FRWF_PWA_STATUS");
  assert(during.ok);assert.equal(during.status.ready,false);
  assert.equal(during.status.completed,assets.length,"existing bytes are still present until deletion settles");
  assert(!h.messages.some(message=>message.type==="FRWF_PWA_UPDATE_RELEASE"));
  release();assert((await clearing.promise).ok);
});

test("continually changing removal inventory has bounded retries and never reports ready",async()=>{
  const h=harness();await h.install();await h.send("FRWF_PWA_DOWNLOAD");
  let blocking=true,notifyRead;
  const heldReads=[];
  const nextRead=()=>new Promise(resolve=>{
    if(heldReads.length)resolve(heldReads.shift());else notifyRead=resolve;
  });
  const open=h.caches.open;
  h.caches.open=async name=>{
    const cache=await open(name),match=cache.match;
    cache.match=async key=>{
      const response=await match(key);
      if(blocking&&key===origin+"/characters/chad.glb") {
        let release;const pending=new Promise(resolve=>{release=resolve;});
        const read={release};
        if(notifyRead){const notify=notifyRead;notifyRead=null;notify(read);}else heldReads.push(read);
        await pending;
      }
      return response;
    };
    return cache;
  };
  const checking=h.send("FRWF_PWA_STATUS");let result,removals=0;
  for(;removals<12;removals++) {
    const next=await Promise.race([nextRead(),checking.then(value=>({result:value}))]);
    if(next.result){result=next.result;break;}
    blocking=false;
    assert((await h.send("FRWF_PWA_CLEAR")).ok);
    blocking=true;next.release();
  }
  assert(result,"status must settle under continued removal rather than retry indefinitely");
  assert(removals>1,"the first stale inventory must be rescanned");
  assert.equal(result.ok,false);assert.equal(result.status.ready,false);
  assert.match(result.error,/storage changed.*check.*status again/i);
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

test("identified cancellation waits for the owning transfer and cannot cancel a later or another client's job",async()=>{
  const h=harness();await h.install();const other=h.client("other");
  const execution=(await h.send("FRWF_PWA_STATUS")).execution;
  async function begin(requestId) {
    let entered,finish;const started=new Promise(resolve=>{entered=resolve});let aborted=false;
    h.networkHook=request=>new Promise((_resolve,reject)=>{
      request.signal.addEventListener("abort",()=>{aborted=true;finish=()=>reject(new DOMException("canceled","AbortError"));},{once:true});
      entered();
    });
    const task=h.beginMessage("FRWF_PWA_DOWNLOAD",{data:{requestId}});await started;
    return {task,get aborted(){return aborted;},finish:()=>finish()};
  }
  const first=await begin("first-download");
  for(const options of [{from:other,data:{requestId:"first-download",execution}},
    {data:{requestId:"unknown",execution}},{data:{requestId:null}},{data:{requestId:"first-download",execution:"retired-execution"}}]) {
    await h.send("FRWF_PWA_CANCEL",options);assert.equal(first.aborted,false);
  }
  let settled=false;
  const cancellation=h.send("FRWF_PWA_CANCEL",{data:{requestId:"first-download",execution}}).then(value=>{settled=true;return value;});
  assert(first.aborted);await new Promise(resolve=>setImmediate(resolve));assert.equal(settled,false);
  assert(!h.messages.some(message=>message.type==="FRWF_PWA_DOWNLOAD_FINISHED"));
  first.finish();const canceled=await cancellation;await first.task.promise;
  assert.equal(canceled.operation.state,"finished");assert.equal(canceled.operation.requestId,"first-download");
  assert.equal(canceled.status.downloading,false);
  const next=await begin("next-download");
  const stale=await h.send("FRWF_PWA_CANCEL",{data:{requestId:"first-download",execution}});
  assert.equal(stale.operation.state,"finished");assert.equal(next.aborted,false);assert(stale.status.downloading);
  const stop=h.send("FRWF_PWA_CANCEL",{data:{requestId:"next-download",execution}});
  assert(next.aborted);next.finish();await stop;await next.task.promise;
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

test("a delayed skipWaiting remains pending until its exact activation finishes",async()=>{
  const h=harness();await h.install();let entered,release;
  const started=new Promise(resolve=>{entered=resolve});
  h.state.skipWaitHook=()=>new Promise(resolve=>{release=resolve;entered();});
  const task=h.beginMessage("FRWF_PWA_ACTIVATE");await started;
  const query=h.messages.find(message=>message.purpose==="activate");
  assert(query.completionRequired);assert.equal(h.skipCount,1);
  const identity={purpose:"activate",token:query.token,execution:query.execution};
  assert.equal((await h.send("FRWF_PWA_RECOVER",{data:identity})).operation.state,"pending");
  assert.equal((await h.send("FRWF_PWA_RECOVER",{data:{...identity,token:"unrelated"}})).operation.state,"unknown");
  assert(!h.messages.some(message=>message.type==="FRWF_PWA_UPDATE_RELEASE"||message.type==="FRWF_PWA_UPDATE_COMMIT"));
  release();assert((await task.promise).ok);
  const finished=await h.send("FRWF_PWA_RECOVER",{data:identity});
  assert.equal(finished.operation.state,"committed");assert.equal(h.skipCount,1);
  assert(h.messages.some(message=>message.type==="FRWF_PWA_UPDATE_COMMIT"&&message.token===query.token&&message.execution===query.execution));
});

test("activation requires completion-capable clients, and restart recovery must finish a new activation boundary",async()=>{
  const previous=harness();await previous.install();
  const previousExecution=(await previous.send("FRWF_PWA_STATUS")).execution;
  const h=harness({cacheMaps:previous.cacheMaps});h.first.completion=false;
  const legacy=await h.send("FRWF_PWA_ACTIVATE");
  assert(!legacy.ok);assert.match(legacy.error,/close every FRWF2 window, then reopen/);assert.equal(h.skipCount,0);
  const identity={purpose:"activate",token:"retired-activation",execution:previousExecution};
  for(let attempt=0;attempt<2;attempt++) {
    assert.equal((await h.send("FRWF_PWA_RECOVER",{data:identity})).ok,false);
    assert.equal(h.skipCount,0,"an unsuccessful retry cannot certify the retired activation");
  }
  h.first.completion=true;
  let entered,release,settled=false;const started=new Promise(resolve=>{entered=resolve});
  h.state.skipWaitHook=()=>new Promise(resolve=>{release=resolve;entered();});
  const recovery=h.send("FRWF_PWA_RECOVER",{data:identity}).then(value=>{settled=true;return value;});
  await started;assert.equal(settled,false);assert.equal(h.skipCount,1);
  assert.equal(h.messages.filter(message=>message.purpose==="activate").at(-1).token,identity.token);
  release();const result=await recovery;
  assert(result.ok);assert.equal(result.operation.state,"committed");assert.notEqual(result.execution,previousExecution);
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
  let enumerations=0;
  h.caches.keys=async()=>{
    if(enumerations++===0)assert(!h.messages.some(message=>message.purpose==="clear"),"enumeration must not spend the client lease");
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
    [{client:"first",type:"FRWF_PWA_CLEAR_FINISHED",requestId:"bounded-clear",execution:result.execution,clientId:"first"}]);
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
      [{client:"first",type:"FRWF_PWA_CLEAR_FINISHED",requestId,execution:result.execution,clientId:"first"}],stage);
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
  const result=await h.send("FRWF_PWA_CLEAR",{data:{requestId}});assert(result.ok);
  assert.deepEqual(h.messages.filter(message=>message.type==="FRWF_PWA_CLEAR_FINISHED"),
    [{client:"first",type:"FRWF_PWA_CLEAR_FINISHED",requestId,execution:result.execution,clientId:"first"}]);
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

test("clear recovery identifies a pending or completed transaction without allowing conflicting work",async()=>{
  const h=harness();await h.install();await h.send("FRWF_PWA_DOWNLOAD");const other=h.client("other");
  let entered,release;const started=new Promise(resolve=>{entered=resolve});
  h.cacheDeleteHook=()=>new Promise(resolve=>{release=resolve;entered();});
  const clear=h.beginMessage("FRWF_PWA_CLEAR",{data:{requestId:"owned-clear"}});await started;
  const query=h.messages.find(message=>message.purpose==="clear");
  const identity={purpose:"clear",requestId:"owned-clear",token:query.token,execution:query.execution};
  const pending=await h.send("FRWF_PWA_RECOVER",{data:identity});assert.equal(pending.operation.state,"pending");
  for(const data of [{...identity,token:"different"},{...identity,requestId:"different"}])
    assert.equal((await h.send("FRWF_PWA_RECOVER",{data})).operation.state,"unknown");
  assert.equal((await h.send("FRWF_PWA_RECOVER",{from:other,data:identity})).operation.state,"unknown");
  for(const type of ["FRWF_PWA_DOWNLOAD","FRWF_PWA_CLEAR","FRWF_PWA_ACTIVATE"])
    assert.equal((await h.send(type)).ok,false,type);
  assert(!h.messages.some(message=>message.type==="FRWF_PWA_UPDATE_RELEASE"));
  release();assert((await clear.promise).ok);
  assert.equal((await h.send("FRWF_PWA_RECOVER",{data:identity})).operation.state,"finished");
  assert.equal((await h.send("FRWF_PWA_RECOVER",{data:{...identity,token:"different"}})).operation.state,"unknown");
  const peer=await h.send("FRWF_PWA_RECOVER",{from:other,data:{purpose:"clear",token:query.token,execution:query.execution}});
  assert.equal(peer.operation.state,"finished");assert.equal(peer.status.removable,false);
});

test("restart recovery reconsents, awaits removal and verifies the surviving shell before reporting interruption",async()=>{
  const previous=harness();await previous.install();await previous.send("FRWF_PWA_DOWNLOAD");
  const previousExecution=(await previous.send("FRWF_PWA_STATUS")).execution;
  const h=harness({cacheMaps:previous.cacheMaps});
  let entered,release;const started=new Promise(resolve=>{entered=resolve});
  h.cacheDeleteHook=()=>new Promise(resolve=>{release=resolve;entered();});
  let settled=false;
  const task=h.send("FRWF_PWA_RECOVER",{data:{purpose:"clear",requestId:"lost-clear",token:"held-clear-token",execution:previousExecution}})
    .then(value=>{settled=true;return value;});
  await started;
  assert.equal(settled,false,"a different execution identity alone cannot complete recovery");
  const query=h.messages.find(message=>message.purpose==="clear");
  assert.equal(query.token,"held-clear-token");assert.equal(query.completionRequired,true);
  assert.notEqual(query.execution,previousExecution);
  assert.equal((await h.send("FRWF_PWA_DOWNLOAD")).ok,false);
  release();const result=await task;
  assert(result.ok);assert.equal(result.operation.state,"interrupted");assert.equal(result.operation.token,"held-clear-token");
  assert.equal(result.status.removable,false);assert.equal(result.status.completed,shell.length);
  assert(result.status.shellReady);assert(!result.status.ready);
});

test("clear refuses older clients that cannot retain a completion barrier",async()=>{
  const h=harness();await h.install();await h.send("FRWF_PWA_DOWNLOAD");
  h.first.completion=false;let deletes=0;h.cacheDeleteHook=async()=>{deletes++;};
  const result=await h.send("FRWF_PWA_CLEAR");
  assert(!result.ok);assert.match(result.error,/close every FRWF2 window, then reopen/);
  assert.equal(deletes,0);assert(result.status.ready);
  assert(h.messages.some(message=>message.type==="FRWF_PWA_UPDATE_RELEASE"));
});

test("failed restart removal retries never count as the retired operation's completion",async()=>{
  const previous=harness();await previous.install();await previous.send("FRWF_PWA_DOWNLOAD");
  const previousExecution=(await previous.send("FRWF_PWA_STATUS")).execution;
  const h=harness({cacheMaps:previous.cacheMaps});h.first.safe=false;
  const identity={purpose:"clear",token:"retired-removal",execution:previousExecution};
  for(let attempt=0;attempt<2;attempt++) {
    const result=await h.send("FRWF_PWA_RECOVER",{data:identity});
    assert(!result.ok);assert(result.status.ready);
  }
  h.first.safe=true;
  const recovered=await h.send("FRWF_PWA_RECOVER",{data:identity});
  assert(recovered.ok);assert.equal(recovered.operation.state,"interrupted");assert(!recovered.status.removable);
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

test("unsafe update preparation installs without fetching a new shell during active gameplay",async()=>{
  const h=harness({active:true});h.first.safe=false;
  // The update must still install: rejecting it here stranded devices whose
  // windows could not consent on hashed module files the deployment had
  // already replaced. Preparation is skipped, nothing is fetched, and the
  // shell is honestly not ready until first use under the new worker.
  await h.install();assert.equal(h.network.length,0);
  assert(!(await h.send("FRWF_PWA_STATUS")).status.shellReady);
});

test("an update installs even when a window never answers the idle query",async()=>{
  const h=harness({active:true});h.first.reply=false;
  // A document running a build that predates the idle protocol can never
  // vote. Timing out must skip preparation, not discard the worker.
  await h.install();assert.equal(h.network.length,0);assert.equal(h.skipCount,0);
  assert(!(await h.send("FRWF_PWA_STATUS")).status.shellReady);
});

test("starting play during first installation stops remaining shell transfer without discarding the update",async()=>{
  const h=harness();let began;
  const started=new Promise(resolve=>{began=resolve});
  h.networkHook=request=>new Promise((_resolve,reject)=>{
    began();request.signal.addEventListener("abort",()=>reject(new DOMException("canceled","AbortError")),{once:true});
  });
  const installing=h.install();
  await started;await h.send("FRWF_PWA_CANCEL");await installing;
  assert.equal(h.network.length,1);assert(!(await h.send("FRWF_PWA_STATUS")).status.shellReady);
});

test("a worker installed without preparation serves the desk and lazy modules from verified network bytes",async()=>{
  const h=harness({active:true});h.first.safe=false;
  await h.install();await h.activateEvent();
  const desk=await h.route("/",{navigation:true});
  assert.equal(desk.response.status,200);
  assert.equal(await desk.response.text(),bodies["/index.html"]);
  const lazy=await h.route("/assets/lazy.js");
  assert.equal(lazy.response.status,200);
  assert.equal(await lazy.response.text(),bodies["/assets/lazy.js"]);
});

test("activation retires previous build caches and keeps this build's and foreign caches",async()=>{
  const h=harness();await h.install();
  await h.caches.open("frwf2-shell-aaaaaaaaaaaaaaaaaaaaaaaa");
  await h.caches.open("frwf2-assets-aaaaaaaaaaaaaaaaaaaaaaaa");
  await h.caches.open("other-app-cache");
  await h.activateEvent();
  assert(!h.cacheMaps.has("frwf2-shell-aaaaaaaaaaaaaaaaaaaaaaaa"));
  assert(!h.cacheMaps.has("frwf2-assets-aaaaaaaaaaaaaaaaaaaaaaaa"));
  assert(h.cacheMaps.has(shellName));assert(h.cacheMaps.has("other-app-cache"));
  assert.equal(h.skipCount,0);assert.equal(h.claimCount,0);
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

test("a previous cached desk cannot fetch an uncached old lazy module after deployment replacement",async()=>{
  const h=harness();await h.install();await h.activateEvent();
  h.networkHook=async request=>new Response("New deployment has removed the old chunk",{status:404});
  const desk=await h.route("/",{navigation:true});
  assert.equal(desk.response.status,200);
  assert.equal(await desk.response.text(),bodies["/index.html"]);
  const oldChunk=await h.route("/assets/lazy.js");
  assert.equal(oldChunk.response.status,503);
  assert.match(await oldChunk.response.text(),/check for a game update/i);
  assert.equal(h.skipCount,0);
  assert.equal(h.claimCount,0);
});

test("verified bytes with an incorrect executable MIME cannot persist across a network correction",async()=>{
  for(const [url,wrong,correct] of [
    ["/assets/lazy.js","text/html","text/javascript"],
    ["/assets/lazy.js","application/octet-stream","application/javascript; charset=utf-8"],
    ["/assets/optional.css","text/plain","text/css; charset=utf-8"],
  ]) {
    const h=harness();await h.install();
    h.networkHook=()=>new Response(bodies[url],{headers:{"Content-Type":wrong}});
    const bad=(await h.route(url)).response;
    assert.equal(bad.status,503);assert.equal(bad.headers.get("Content-Type"),"text/plain; charset=utf-8");
    assert(!h.cacheMaps.get(dataName)?.has(origin+url));
    assert.equal((await h.send("FRWF_PWA_STATUS")).status.completed,shell.length);
    const before=h.network.length;
    h.networkHook=()=>new Response(bodies[url],{headers:{"Content-Type":correct}});
    const good=(await h.route(url)).response;
    assert.equal(good.status,200);assert.equal(good.headers.get("Content-Type"),correct);
    assert.equal(await good.text(),bodies[url]);assert.equal(h.network.length,before+1);
    assert.equal((await h.send("FRWF_PWA_STATUS")).status.completed,shell.length+1);
    assert.equal(await (await h.route(url)).response.text(),bodies[url]);
    assert.equal(h.network.length,before+1);
  }
});

test("previous digest-marked executable response with wrong MIME does not earn readiness",async()=>{
  const h=harness();await h.install();
  const url="/assets/lazy.js",entry=assets.find(a=>a.url===url);
  await (await h.caches.open(dataName)).put(origin+url,new Response(bodies[url],{
    headers:{"Content-Type":"text/html","X-FRWF-PWA-Integrity":entry.integrity,"X-FRWF-PWA-Size":String(entry.bytes)}
  }));
  assert.equal((await h.send("FRWF_PWA_STATUS")).status.completed,shell.length);
  const before=h.network.length,corrected=(await h.route(url)).response;
  assert.equal(corrected.status,200);assert.equal(corrected.headers.get("Content-Type"),"text/javascript");
  assert.equal(await corrected.text(),bodies[url]);assert.equal(h.network.length,before+1);
  assert.equal((await h.send("FRWF_PWA_STATUS")).status.completed,shell.length+1);
});

test("invalid mandatory module MIME rejects installation",async()=>{
  const h=harness();
  h.networkHook=request=>new Response(bodies[new URL(request.url).pathname],{headers:{"Content-Type":"text/plain"}});
  await assert.rejects(h.install(),/incompatible content type/);
  const snapshot=await h.send("FRWF_PWA_STATUS");
  assert(!snapshot.status.shellReady);assert(!snapshot.status.ready);
  assert(!h.cacheMaps.get(shellName)?.has(origin+"/assets/main.js"));
});

test("invalid optional module MIME cannot complete offline download",async()=>{
  const h=harness();await h.install();
  h.networkHook=request=>new Response(bodies[new URL(request.url).pathname],{headers:{"Content-Type":"text/html"}});
  const failed=await h.send("FRWF_PWA_DOWNLOAD");
  assert(!failed.ok);assert(!failed.status.ready);
  assert(!h.cacheMaps.get(dataName)?.has(origin+"/assets/lazy.js"));
  h.networkHook=null;
  const resumed=await h.send("FRWF_PWA_DOWNLOAD");
  assert(resumed.ok);assert(resumed.status.ready);assert.equal(resumed.status.completed,assets.length);
});

/* The old pack must remain playable until the successor can replace it offline. */
function generationFixture(label) {
  const id=label.repeat(24),main="/assets/main-"+id+".js",lazy="/assets/lazy-"+id+".js";
  const files={...bodies,"/index.html":'<script type="module" src="'+main+'"></script>',
    [main]:'export const generation="'+label+'";',[lazy]:'export const arena="'+label+'";',
    "/characters/chad.glb":"original high detail model for generation "+label};
  delete files["/assets/main.js"];delete files["/assets/lazy.js"];
  const required=shell.map(url=>url==="/assets/main.js"?main:url);
  const inventory=Object.entries(files).map(([url,body])=>({url,bytes:Buffer.byteLength(body),
    integrity:"sha256-"+createHash("sha256").update(body).digest("base64")}));
  return {main,lazy,bodies:files,manifest:{...manifest,build:id,assets:inventory,shell:required,
    totalBytes:inventory.reduce((sum,item)=>sum+item.bytes,0),
    shellBytes:inventory.filter(item=>required.includes(item.url)).reduce((sum,item)=>sum+item.bytes,0)}};
}

for(const preparation of ["deferred","shell-only"])for(const activation of ["natural","explicit"]) {
  test("a previously downloaded game survives "+preparation+" successor and "+activation+" offline activation",async()=>{
    const old=generationFixture("a"),next=generationFixture("b");
    const previous=harness({manifest:old.manifest,bodies:old.bodies});
    await previous.install();
    assert.equal((await previous.send("FRWF_PWA_DOWNLOAD")).status.ready,true);
    assert.equal((await previous.route(old.lazy)).response.status,200);
    const current=harness({active:true,cacheMaps:previous.cacheMaps,manifest:next.manifest,bodies:next.bodies});
    current.first.safe=preparation!=="deferred";
    await current.install();
    const prepared=(await current.send("FRWF_PWA_STATUS")).status;
    assert.equal(prepared.shellReady,preparation==="shell-only");
    assert.equal(prepared.ready,false);
    if(activation==="explicit") {
      current.first.safe=true;
      assert.equal((await current.send("FRWF_PWA_ACTIVATE")).ok,true);
      assert.equal(current.skipCount,1);
    } else current.clients.splice(0);
    current.networkHook=()=>{throw TypeError("offline");};
    await current.activateEvent();
    const newcomer=activation==="natural"?current.client("reopened"):current.first;
    const page=await current.route("/",{navigation:true,from:newcomer});
    const html=await page.response.text();
    const selected=html.includes(old.main)?old:html.includes(next.main)?next:null;
    const entry=selected?await current.route(selected.main,{from:newcomer}):null;
    const chunk=selected?await current.route(selected.lazy,{from:newcomer}):null;
    const admission=selected?await current.send("FRWF_PWA_STATUS",{
      from:newcomer,data:{admission:true,modules:[origin+selected.main]}}):null;
    assert.deepEqual({document:page.response.status,entry:entry?.response?.status??null,
      lazy:chunk?.response?.status??null,compatible:admission?.admission?.compatible??false},
    {document:200,entry:200,lazy:200,compatible:true});
    assert.equal(await entry.response.text(),selected.bodies[selected.main]);
    assert.equal(await chunk.response.text(),selected.bodies[selected.lazy]);
    // A stable public path is not a content-addressed module. Its bytes must
    // come from the selected document's generation, not the active worker's.
    const model=await current.route("/characters/chad.glb",{from:newcomer});
    assert.equal(model.response.status,200);
    assert.equal(await model.response.text(),selected.bodies["/characters/chad.glb"]);
  });
}

test("a complete successor serves its own modules and changed stable-path assets offline",async()=>{
  const old=generationFixture("a"),next=generationFixture("b");
  const previous=harness({manifest:old.manifest,bodies:old.bodies});
  await previous.install();
  assert.equal((await previous.send("FRWF_PWA_DOWNLOAD")).status.ready,true);
  const current=harness({active:true,cacheMaps:previous.cacheMaps,manifest:next.manifest,bodies:next.bodies});
  await current.install();
  assert.equal((await current.send("FRWF_PWA_DOWNLOAD")).status.ready,true);
  current.clients.splice(0);
  current.networkHook=()=>{throw TypeError("offline");};
  await current.activateEvent();
  const page=await current.route("/",{navigation:true});
  assert.equal(page.response.status,200);
  assert.equal(await page.response.text(),next.bodies["/index.html"]);
  for(const url of [next.main,next.lazy,"/characters/chad.glb"]) {
    const {response}=await current.route(url);
    assert.equal(response.status,200,url);
    assert.equal(await response.text(),next.bodies[url],url);
  }
  const newcomer=current.client("reopened");
  const admission=await current.send("FRWF_PWA_STATUS",{
    from:newcomer,data:{admission:true,modules:[origin+next.main]}});
  assert.equal(admission.admission.compatible,true);
  assert.equal((await current.send("FRWF_PWA_STATUS",{from:newcomer})).status.ready,true);
});

test("shell-only activation preserves the previous partial pack for explicit removal",async()=>{
  const old=generationFixture("a"),next=generationFixture("b");
  const previous=harness({manifest:old.manifest,bodies:old.bodies});
  await previous.install();
  // Reproduce the existing browser removal fixture with verified optional
  // bytes, not a complete offline download or a manually fabricated cache.
  const optional=old.manifest.assets.find(entry=>!old.manifest.shell.includes(entry.url));
  assert(optional);
  assert.equal((await previous.route(optional.url)).response.status,200);
  const before=(await previous.send("FRWF_PWA_STATUS")).status;
  assert.equal(before.removable,true);
  assert.equal(before.ready,false);
  await (await previous.caches.open("unrelated-cache")).put(origin+"/sentinel",new Response("preserved"));
  const current=harness({active:true,cacheMaps:previous.cacheMaps,manifest:next.manifest,bodies:next.bodies});
  await current.install();
  const prepared=(await current.send("FRWF_PWA_STATUS")).status;
  assert.equal(prepared.shellReady,true);
  assert.equal(prepared.ready,false);
  assert.equal(prepared.removable,true);
  assert.equal((await current.send("FRWF_PWA_ACTIVATE")).ok,true);
  await current.activateEvent();
  const activated=(await current.send("FRWF_PWA_STATUS")).status;
  assert.equal(activated.shellReady,true);
  assert.equal(activated.ready,false);
  assert.equal(activated.bytes,next.manifest.shellBytes);
  assert.equal(activated.removable,true,"the previous optional pack remains removable until explicitly cleared");
  const cleared=await current.send("FRWF_PWA_CLEAR");
  assert.equal(cleared.ok,true);
  assert.equal(cleared.status.removable,false);
  assert.equal(cleared.status.shellReady,true);
  assert.equal(await (await (await current.caches.open("unrelated-cache")).match(origin+"/sentinel")).text(),"preserved");
  const desk=await current.route("/",{navigation:true});
  assert.equal(desk.response.status,200);
  assert.equal(await desk.response.text(),next.bodies["/index.html"]);
});

// Activation cannot interpret a stored older pack as current-build readiness.
// Preserve the original bytes and keep explicit removal available.
for(const preparation of ["deferred","shell-only"]) {
  test("incomplete successor preserves older pack bytes and shell during "+preparation+" activation",async()=>{
    const old=generationFixture("a"),next=generationFixture("b");
    const previous=harness({manifest:old.manifest,bodies:old.bodies});
    await previous.install();
    assert.equal((await previous.send("FRWF_PWA_DOWNLOAD")).status.ready,true);
    const oldShell="frwf2-shell-"+old.manifest.build,oldPack="frwf2-assets-"+old.manifest.build;
    const current=harness({active:true,cacheMaps:previous.cacheMaps,manifest:next.manifest,bodies:next.bodies});
    current.first.safe=preparation!=="deferred";
    await current.install();
    const before=current.network.length;
    await current.activateEvent();
    assert.equal(current.network.length,before,"retention does not fetch extra bytes");
    assert.equal(await current.cacheMaps.get(oldShell)?.get(origin+"/index.html")?.clone().text(),old.bodies["/index.html"]);
    assert.equal(await current.cacheMaps.get(oldPack)?.get(origin+old.lazy)?.clone().text(),old.bodies[old.lazy]);
    assert.equal(await current.cacheMaps.get(oldPack)?.get(origin+"/characters/chad.glb")?.clone().text(),old.bodies["/characters/chad.glb"]);
    const status=(await current.send("FRWF_PWA_STATUS")).status;
    assert.equal(status.ready,false);assert.equal(status.removable,true);
    assert.equal(status.completed,preparation==="deferred"?0:next.manifest.shell.length);
  });
}

test("complete successor retires nonempty older packs and matching shells without touching foreign caches",async()=>{
  const old=generationFixture("a"),next=generationFixture("b");
  const previous=harness({manifest:old.manifest,bodies:old.bodies});
  await previous.install();assert.equal((await previous.send("FRWF_PWA_DOWNLOAD")).status.ready,true);
  const current=harness({active:true,cacheMaps:previous.cacheMaps,manifest:next.manifest,bodies:next.bodies});
  await current.install();assert.equal((await current.send("FRWF_PWA_DOWNLOAD")).status.ready,true);
  await (await current.caches.open("unrelated-cache")).put(origin+"/sentinel",new Response("keep"));
  await current.activateEvent();
  assert(!current.cacheMaps.has("frwf2-shell-"+old.manifest.build));
  assert(!current.cacheMaps.has("frwf2-assets-"+old.manifest.build));
  assert.equal(await (await (await current.caches.open("unrelated-cache")).match(origin+"/sentinel")).text(),"keep");
  assert.equal((await current.send("FRWF_PWA_STATUS")).status.ready,true);
});

test("evicted or wrong-MIME successor entries do not authorize old-pack retirement",async()=>{
  for(const defect of ["eviction","mime"]) {
    const old=generationFixture("a"),next=generationFixture("b");
    const previous=harness({manifest:old.manifest,bodies:old.bodies});
    await previous.install();await previous.send("FRWF_PWA_DOWNLOAD");
    const current=harness({active:true,cacheMaps:previous.cacheMaps,manifest:next.manifest,bodies:next.bodies});
    await current.install();assert.equal((await current.send("FRWF_PWA_DOWNLOAD")).status.ready,true);
    const name="frwf2-assets-"+next.manifest.build;
    if(defect==="eviction")current.cacheMaps.get(name).delete(origin+next.lazy);
    else {
      const response=current.cacheMaps.get(name).get(origin+next.lazy).clone(),headers=new Headers(response.headers);
      headers.set("Content-Type","text/html");
      current.cacheMaps.get(name).set(origin+next.lazy,new Response(await response.arrayBuffer(),{headers}));
    }
    await current.activateEvent();
    assert(current.cacheMaps.has("frwf2-assets-"+old.manifest.build),defect);
    assert(current.cacheMaps.has("frwf2-shell-"+old.manifest.build),defect);
    assert.equal((await current.send("FRWF_PWA_STATUS")).status.ready,false,defect);
  }
});

test("activation still reclaims empty obsolete caches and leaves unrelated storage",async()=>{
  const h=harness();await h.install();
  const oldShell="frwf2-shell-aaaaaaaaaaaaaaaaaaaaaaaa",oldPack="frwf2-assets-aaaaaaaaaaaaaaaaaaaaaaaa";
  await h.caches.open(oldShell);await h.caches.open(oldPack);await h.caches.open("other-app-cache");
  await h.activateEvent();
  assert(!h.cacheMaps.has(oldShell));assert(!h.cacheMaps.has(oldPack));
  assert(h.cacheMaps.has(shellName));assert(h.cacheMaps.has("other-app-cache"));
  assert.equal(h.skipCount,0);assert.equal(h.claimCount,0);
});

test("unavailable storage during activation cannot authorize cleanup or strand online activation",async()=>{
  const old=generationFixture("a"),next=generationFixture("b");
  const previous=harness({manifest:old.manifest,bodies:old.bodies});
  await previous.install();await previous.send("FRWF_PWA_DOWNLOAD");
  const current=harness({active:true,cacheMaps:previous.cacheMaps,manifest:next.manifest,bodies:next.bodies});
  await current.install();current.cacheReadError=true;
  await current.activateEvent();
  assert(current.cacheMaps.has("frwf2-assets-"+old.manifest.build));
  assert(current.cacheMaps.has("frwf2-shell-"+old.manifest.build));
  current.cacheReadError=false;
  const {response}=await current.route("/",{navigation:true});
  assert.equal(response.status,200);assert.equal(await response.text(),next.bodies["/index.html"]);
});

// Recovery uses the current generation's inventory, not the older document's
// identity. A worker-only update can legitimately have identical game assets.
function identicalSuccessor(previous) {
  return {...previous,manifest:{...previous.manifest,build:"b".repeat(24)}};
}
async function retainedRecoveryFixture({identical=false,prepare=false}={}) {
  const old=generationFixture("a"),next=identical?identicalSuccessor(old):generationFixture("b");
  const previous=harness({manifest:old.manifest,bodies:old.bodies});
  await previous.install();
  assert.equal((await previous.send("FRWF_PWA_DOWNLOAD")).status.ready,true);
  const current=harness({active:true,cacheMaps:previous.cacheMaps,manifest:next.manifest,bodies:next.bodies});
  current.first.safe=prepare;
  await current.install();await current.activateEvent();
  current.networkHook=()=>{throw TypeError("offline");};
  return {old,next,previous,current};
}

test("a deferred worker-only update can reconstruct its identical current inventory from retained bytes offline",async()=>{
  const {old,next,current}=await retainedRecoveryFixture({identical:true});
  assert.equal((await current.send("FRWF_PWA_STATUS")).status.ready,false);
  const page=await current.route("/",{navigation:true});
  assert.equal(page.response.status,200);assert.equal(await page.response.text(),next.bodies["/index.html"]);
  for(const entry of next.manifest.assets) {
    const {response}=await current.route(entry.url);
    assert.equal(response.status,200,entry.url);assert.equal(await response.text(),next.bodies[entry.url]);
  }
  const admission=await current.send("FRWF_PWA_STATUS",{data:{admission:true,modules:[origin+next.main]}});
  assert.equal(admission.admission.compatible,true);
  assert.equal((await current.send("FRWF_PWA_STATUS")).status.ready,true);
  assert(current.cacheMaps.has("frwf2-assets-"+old.manifest.build));
});

test("retained identical CSS is reusable but changed model and missing successor module never mix generations",async()=>{
  const {old,next,current}=await retainedRecoveryFixture({prepare:true});
  const css=await current.route("/assets/optional.css");
  assert.equal(css.response.status,200);assert.equal(await css.response.text(),next.bodies["/assets/optional.css"]);
  assert.notEqual(old.bodies["/characters/chad.glb"],next.bodies["/characters/chad.glb"]);
  for(const url of ["/characters/chad.glb",next.lazy]) {
    assert.equal((await current.route(url)).response.status,503,url);
    assert(!current.cacheMaps.get("frwf2-assets-"+next.manifest.build)?.has(origin+url));
  }
  assert.equal((await current.send("FRWF_PWA_STATUS")).status.ready,false);
});

test("retained assets with wrong MIME, forged digest metadata or partial bytes cannot enter the current cache",async()=>{
  for(const defect of ["mime","body","size"]) {
    const {old,next,current}=await retainedRecoveryFixture({identical:true});
    const url=next.lazy,pack=current.cacheMaps.get("frwf2-assets-"+old.manifest.build),response=pack.get(origin+url);
    const headers=new Headers(response.headers),body=old.bodies[url];
    if(defect==="mime")headers.set("Content-Type","text/html");
    pack.set(origin+url,new Response(defect==="body"?"x"+body.slice(1):defect==="size"?body.slice(1):body,{headers}));
    assert.equal((await current.route(url)).response.status,503,defect);
    assert(!current.cacheMaps.get("frwf2-assets-"+next.manifest.build)?.has(origin+url),defect);
  }
});

test("foreign caches are not recovery sources even when their bytes and metadata match",async()=>{
  const {old,next,current}=await retainedRecoveryFixture({identical:true});
  const url=next.lazy,pack=current.cacheMaps.get("frwf2-assets-"+old.manifest.build);
  await (await current.caches.open("unrelated-cache")).put(origin+url,pack.get(origin+url));
  pack.delete(origin+url);
  assert.equal((await current.route(url)).response.status,503);
  assert(!current.cacheMaps.get("frwf2-assets-"+next.manifest.build)?.has(origin+url));
  assert.equal(await (await (await current.caches.open("unrelated-cache")).match(origin+url)).text(),next.bodies[url]);
});

test("healthy network is preferred without enumerating older caches",async()=>{
  const {next,current}=await retainedRecoveryFixture({identical:true});
  current.networkHook=null;
  const keys=current.caches.keys;let enumerations=0;
  current.caches.keys=async()=>{enumerations++;return keys();};
  const {response}=await current.route(next.lazy);
  assert.equal(response.status,200);assert.equal(await response.text(),next.bodies[next.lazy]);
  assert.equal(enumerations,0);
});

test("retained exact audio supports ranges while the current cache stores the complete body",async()=>{
  const {next,current}=await retainedRecoveryFixture({identical:true});
  const {response}=await current.route("/audio/theme.mp3",{headers:{Range:"bytes=2-5"}});
  assert.equal(response.status,206);assert.equal(response.headers.get("Content-Range"),"bytes 2-5/10");
  assert.equal(await response.text(),"2345");
  const stored=current.cacheMaps.get("frwf2-assets-"+next.manifest.build).get(origin+"/audio/theme.mp3");
  assert.equal(stored.status,200);assert.equal(await stored.clone().text(),next.bodies["/audio/theme.mp3"]);
});

test("failed retention storage inspection preserves the original asset-unavailable response",async()=>{
  const {next,current}=await retainedRecoveryFixture({identical:true});
  current.caches.keys=async()=>{throw Error("storage unavailable");};
  const {response}=await current.route(next.lazy);
  assert.equal(response.status,503);assert.match(await response.text(),/check for a game update/i);
});

test("cold network audio ranges retain the verified complete asset before consuming the response body",async()=>{
  const h=harness();await h.install();
  const {response}=await h.route("/audio/theme.mp3",{headers:{Range:"bytes=2-5"}});
  assert.equal(response.status,206);assert.equal(await response.text(),"2345");
  const stored=h.cacheMaps.get(dataName).get(origin+"/audio/theme.mp3");
  assert(stored,"the full verified response must survive range consumption");
  assert.equal(stored.status,200);assert.equal(await stored.clone().text(),bodies["/audio/theme.mp3"]);
});


// Existing test harness, exact worker source and real Node WebCrypto. These
// controlled interleavings are separate from physical browser qualification.
function clearRaceGate() {
  let release;const promise=new Promise(resolve=>{release=resolve;});
  return {promise,release};
}
const lazyResponse=()=>new Response(bodies["/assets/lazy.js"],{headers:{"Content-Type":"text/javascript"}});
test("a pre-clear network fetch can serve its response without restoring removed optional bytes",async()=>{
  const h=harness();await h.install();await h.caches.open("unrelated-cache");
  const gate=clearRaceGate(),started=clearRaceGate();
  h.networkHook=async request=>{
    assert.equal(new URL(request.url).pathname,"/assets/lazy.js");
    started.release();await gate.promise;return lazyResponse();
  };
  const pending=h.route("/assets/lazy.js");await started.promise;
  let cleared;
  try{cleared=await h.send("FRWF_PWA_CLEAR");}finally{gate.release();}
  const {response}=await pending;
  assert.equal(cleared.ok,true);
  assert.equal(response.status,200);assert.equal(await response.text(),bodies["/assets/lazy.js"]);
  assert.equal(h.cacheMaps.get(dataName)?.size??0,0);
  assert.equal((await h.send("FRWF_PWA_STATUS")).status.removable,false);
  assert(h.cacheMaps.has("unrelated-cache"));assert.equal(h.cacheMaps.get(shellName).size,shell.length);
  h.networkHook=null;
  assert.equal((await h.send("FRWF_PWA_DOWNLOAD")).status.ready,true);
});

test("captured identical retained bytes cannot recreate a pack after explicit removal",async()=>{
  const {old,next,current}=await retainedRecoveryFixture({identical:true});
  // The window becomes idle after activation; removal still requires its vote.
  current.first.safe=true;
  const prior="frwf2-assets-"+old.manifest.build,now="frwf2-assets-"+next.manifest.build;
  const gate=clearRaceGate(),started=clearRaceGate();
  current.cacheMatchHook=async(name,url,response)=>{
    if(name===prior&&url===origin+next.lazy&&response){started.release();await gate.promise;}
  };
  const pending=current.route(next.lazy);await started.promise;
  let cleared;
  try{cleared=await current.send("FRWF_PWA_CLEAR");}finally{gate.release();}
  const {response}=await pending;
  assert.equal(cleared.ok,true);assert.equal(response.status,200);
  assert.equal(await response.text(),next.bodies[next.lazy]);
  assert(!current.cacheMaps.has(prior));assert.equal(current.cacheMaps.get(now)?.size??0,0);
  assert.equal((await current.send("FRWF_PWA_STATUS")).status.removable,false);
});

test("an issued slow optional cache write cannot be acknowledged as successfully cleared",async()=>{
  const h=harness();await h.install();await h.caches.open("unrelated-cache");
  const gate=clearRaceGate(),started=clearRaceGate();let opens=0;
  h.cacheOpenHook=async name=>{
    if(name===dataName&&++opens===2){started.release();await gate.promise;}
  };
  const pending=h.route("/assets/lazy.js");await started.promise;
  let cleared;
  try{cleared=await h.send("FRWF_PWA_CLEAR");}finally{gate.release();}
  assert.equal((await pending).response.status,200);
  assert.equal(cleared.ok,false);assert.match(cleared.error,/storage was busy/i);
  h.cacheOpenHook=null;
  assert.equal((await h.send("FRWF_PWA_CLEAR")).ok,true);
  assert.equal(h.cacheMaps.get(dataName)?.size??0,0);
  assert(h.cacheMaps.has("unrelated-cache"));assert.equal(h.cacheMaps.get(shellName).size,shell.length);
});

test("an asset request started during removal cannot write after that transaction completes",async()=>{
  const h=harness();await h.install();await h.route("/assets/optional.css");
  const deletion=clearRaceGate(),deleting=clearRaceGate(),network=clearRaceGate(),fetching=clearRaceGate();
  h.cacheDeleteHook=async name=>{if(name===dataName){deleting.release();await deletion.promise;}};
  const clear=h.send("FRWF_PWA_CLEAR");await deleting.promise;
  h.networkHook=async()=>{fetching.release();await network.promise;return lazyResponse();};
  const pending=h.route("/assets/lazy.js");await fetching.promise;
  deletion.release();let cleared;
  try{cleared=await clear;}finally{network.release();}
  assert.equal(cleared.ok,true);assert.equal((await pending).response.status,200);
  assert.equal(h.cacheMaps.get(dataName)?.size??0,0);
  assert.equal((await h.send("FRWF_PWA_STATUS")).status.removable,false);
});

test("missing cached navigation help stays usable without storage or network",async()=>{
  for(const denied of [false,true]){
    const h=harness();h.cacheReadError=denied;h.networkHook=()=>{throw TypeError("offline");};
    const {response}=await h.route("/",{navigation:true}),html=await response.text();
    assert.equal(response.status,503);assert.match(response.headers.get("Content-Type"),/^text\/html/);
    assert.equal(response.headers.get("Cache-Control"),"no-store");
    assert.match(html,/Game could not load/);assert.match(html,/Try again/);assert.match(html,/saved progress/);
    assert(!html.includes("FRWF2 is offline."));
  }
});

test("reachable incompatible document reports version mismatch without serving mixed HTML",async()=>{
  for(const prepared of [false,true]){
    const h=harness();if(prepared){await h.install();h.cacheMaps.get(shellName).delete(origin+"/index.html");}
    h.networkHook=()=>new Response("<h1>Changed build</h1>",{headers:{"Content-Type":"text/html"}});
    const {response}=await h.route("/",{navigation:true}),html=await response.text();
    assert.equal(response.status,503);assert.match(response.headers.get("Content-Type"),/^text\/html/);
    assert.match(html,/Game update required/);assert(!html.includes("Changed build"));
    assert(!h.cacheMaps.get(shellName)?.has(origin+"/index.html"));
    assert.equal(h.skipCount,0);assert.equal(h.claimCount,0);
  }
});

// Distinct documents must retain their own asset identity, including after a
// worker restart. These fixtures exercise service-worker client identity and
// redirect following, not a claim of physical browser compatibility.
const retainedParam="__frwf_offline_build",registryName="frwf2-generation-registry-v1";
async function pinnedGenerationFixture() {
  const {old,next,current}=await retainedRecoveryFixture({prepare:true});
  current.first.safe=true;
  const offline=current.client("offline-window");
  const page=await current.route("/?room=preserved",{navigation:true,from:offline});
  assert.equal(page.response.status,200);assert.equal(await page.response.text(),old.bodies["/index.html"]);
  assert.equal(new URL(offline.url).searchParams.get(retainedParam),old.manifest.build);
  assert.equal(new URL(offline.url).searchParams.get("room"),"preserved");
  return {old,next,current,offline};
}
test("retained and current windows never share changed stable-path assets",async()=>{
  const {old,next,current,offline}=await pinnedGenerationFixture();
  current.networkHook=null;
  const online=current.client("online-window");
  const desk=await current.route("/",{navigation:true,from:online});
  assert.equal(desk.response.status,200);assert.equal(await desk.response.text(),next.bodies["/index.html"]);
  assert.equal(new URL(online.url).searchParams.has(retainedParam),false);
  for(const [client,generation] of [[offline,old],[online,next]])for(const path of [generation.main,generation.lazy,"/characters/chad.glb"]){
    const {response}=await current.route(path,{from:client});
    assert.equal(response.status,200,path);assert.equal(await response.text(),generation.bodies[path]);
  }
  assert.equal((await current.route(next.lazy,{from:offline})).response.status,503);
  for(const [client,generation] of [[offline,old],[online,next]]){
    const reply=await current.send("FRWF_PWA_STATUS",{from:client,data:{admission:true,modules:[origin+generation.main]}});
    assert.equal(reply.admission.compatible,true);
  }
});
test("a restarted worker recovers retained ownership from the document URL",async()=>{
  const {old,next,current,offline}=await pinnedGenerationFixture();
  const restarted=harness({active:true,cacheMaps:current.cacheMaps,manifest:next.manifest,bodies:next.bodies});
  const restored=restarted.client(offline.id,true,offline.url);
  restarted.networkHook=null;
  for(const path of [old.main,old.lazy,"/characters/chad.glb"]){
    const {response}=await restarted.route(path,{from:restored});
    assert.equal(response.status,200,path);assert.equal(await response.text(),old.bodies[path]);
  }
  assert.equal(restarted.network.length,0);
  assert.equal((await restarted.send("FRWF_PWA_STATUS",{from:restored,data:{admission:true,modules:[origin+old.main]}})).admission.compatible,true);
});
test("a corrupt retained asset cannot be substituted with the current generation",async()=>{
  const {old,next,current,offline}=await pinnedGenerationFixture();
  current.networkHook=null;
  const pack=current.cacheMaps.get("frwf2-assets-"+old.manifest.build),path="/characters/chad.glb";
  const headers=new Headers(pack.get(origin+path).headers),body=old.bodies[path];
  pack.set(origin+path,new Response("x"+body.slice(1),{headers}));
  const before=current.network.length;
  const {response}=await current.route(path,{from:offline});
  assert.equal(response.status,503);assert.equal(current.network.length,before);
  assert(!current.cacheMaps.get("frwf2-assets-"+next.manifest.build)?.has(origin+path));
});
test("explicit removal makes a retained page incompatible without mixing old and new bytes",async()=>{
  const {old,next,current,offline}=await pinnedGenerationFixture();
  const cleared=await current.send("FRWF_PWA_CLEAR");assert.equal(cleared.ok,true);
  current.networkHook=null;
  assert.equal((await current.route("/characters/chad.glb",{from:offline})).response.status,503);
  assert.equal((await current.send("FRWF_PWA_STATUS",{from:offline,data:{admission:true,modules:[origin+old.main]}})).admission.compatible,false);
  const page=await current.route(offline.url,{navigation:true,from:offline});
  assert.equal(page.response.status,200);assert.equal(await page.response.text(),next.bodies["/index.html"]);
  assert.equal(new URL(offline.url).searchParams.has(retainedParam),false);
});
test("a pre-registry retained cache is never guessed into a distinct build",async()=>{
  const {old,next,current}=await retainedRecoveryFixture();
  current.cacheMaps.delete(registryName);
  const client=current.client("legacy-cache");
  const {response}=await current.route("/",{navigation:true,from:client});
  assert.equal(response.status,503);assert.equal(new URL(client.url).searchParams.has(retainedParam),false);
  assert(current.cacheMaps.has("frwf2-assets-"+old.manifest.build));
  assert.equal((await current.send("FRWF_PWA_STATUS",{from:client})).status.ready,false);
});
test("missing resulting client identity cannot select an older document",async()=>{
  const {current}=await retainedRecoveryFixture();
  const client=current.client("no-result-id");
  const page=await current.route("/",{navigation:true,from:client,resultingClientId:""});
  assert.equal(page.response.status,503);assert.equal(new URL(client.url).searchParams.has(retainedParam),false);
});
test("registry storage failure retains verified files but does not report preparation success",async()=>{
  const h=harness();await h.install();
  h.cacheOpenHook=async name=>{if(name===registryName)throw Error("registry unavailable");};
  const failed=await h.send("FRWF_PWA_DOWNLOAD");
  assert.equal(failed.ok,false);assert.match(failed.error,/registry unavailable/);
  assert.equal((await h.send("FRWF_PWA_STATUS")).status.ready,true);
  h.cacheOpenHook=null;
  const resumed=await h.send("FRWF_PWA_DOWNLOAD");
  assert.equal(resumed.ok,true);assert.equal(resumed.status.ready,true);
  assert.equal(h.cacheMaps.get(registryName).size,1);
});

// A successor must not be permanently stranded behind its old active worker
// when CacheStorage alone prevents preparation. Network integrity stays strict.
for(const defect of ["read","write"]) {
  test("storage-denied successor installs and serves verified current modules ("+defect+")",async()=>{
    const old=generationFixture("a"),next=generationFixture("b");
    const previous=harness({manifest:old.manifest,bodies:old.bodies});
    await previous.install();assert.equal((await previous.send("FRWF_PWA_DOWNLOAD")).status.ready,true);
    const oldShell="frwf2-shell-"+old.manifest.build,oldPack="frwf2-assets-"+old.manifest.build;
    const current=harness({active:true,cacheMaps:previous.cacheMaps,manifest:next.manifest,bodies:next.bodies});
    if(defect==="read")current.cacheReadError=true;else current.cachePutError=true;
    await current.install();
    // Preparation still verifies the requested current network document.
    assert(current.network.some(r=>r.url===origin+next.manifest.shell[0]));
    assert.equal(current.skipCount,0);assert.equal(current.claimCount,0);
    await current.activateEvent();
    const page=await current.route("/",{navigation:true});
    assert.equal(page.response.status,200);assert.equal(await page.response.text(),next.bodies["/index.html"]);
    for(const url of [next.main,next.lazy,"/characters/chad.glb"]) {
      const {response}=await current.route(url);
      assert.equal(response.status,200,url);assert.equal(await response.text(),next.bodies[url],url);
    }
    assert.equal((await current.send("FRWF_PWA_STATUS",{data:{admission:true,modules:[origin+next.main]}})).admission.compatible,true);
    assert.equal(await current.cacheMaps.get(oldShell)?.get(origin+"/index.html")?.clone().text(),old.bodies["/index.html"]);
    assert.equal(await current.cacheMaps.get(oldPack)?.get(origin+old.lazy)?.clone().text(),old.bodies[old.lazy]);
    current.cacheReadError=false;current.cachePutError=false;
    const incomplete=(await current.send("FRWF_PWA_STATUS")).status;
    assert.equal(incomplete.ready,false);assert.equal(incomplete.completed,0);
    const resumed=await current.send("FRWF_PWA_DOWNLOAD");assert.equal(resumed.ok,true);assert.equal(resumed.status.ready,true);
  });
  test("storage-denied successor still rejects incompatible network bytes ("+defect+")",async()=>{
    const next=generationFixture("b"),current=harness({active:true,manifest:next.manifest,bodies:next.bodies});
    if(defect==="read")current.cacheReadError=true;else current.cachePutError=true;
    current.networkHook=()=>new Response("wrong generation",{headers:{"Content-Type":"text/html"}});
    await assert.rejects(current.install(),/deployed game changed while downloading/i);
    assert.equal(current.skipCount,0);assert.equal(current.claimCount,0);
  });
  test("first installation still rejects unavailable preparation storage ("+defect+")",async()=>{
    const current=harness();
    if(defect==="read")current.cacheReadError=true;else current.cachePutError=true;
    await assert.rejects(current.install(),defect==="read"?/CacheStorage is unavailable/:/full/);
    assert.equal(current.skipCount,0);assert.equal(current.claimCount,0);
  });
}

// Preserve both the removal snapshot and completion contracts when an
// opportunistic write was already issued before the removal request.
test("optional writes drain before the removal snapshot and client lease",async()=>{
  const h=harness();await h.install();await h.caches.open("unrelated-cache");
  const gate=clearRaceGate(),started=clearRaceGate();let opens=0;
  h.cacheOpenHook=async name=>{
    if(name===dataName&&++opens===2){started.release();await gate.promise;}
  };
  const pending=h.route("/assets/lazy.js");await started.promise;
  const later="frwf2-assets-bbbbbbbbbbbbbbbbbbbbbbbb";
  let enumerations=0;
  const keys=h.caches.keys;
  h.caches.keys=async()=>{
    if(enumerations++===0){
      assert(h.cacheMaps.get(dataName)?.has(origin+"/assets/lazy.js"),"issued write must settle before the snapshot");
      assert(!h.messages.some(message=>message.purpose==="clear"),"preparation must not spend the client lease");
    }
    return keys();
  };
  h.first.safe=message=>{
    if(message.purpose==="clear")h.cacheMaps.set(later,new Map());
    return true;
  };
  const clear=h.beginMessage("FRWF_PWA_CLEAR",{data:{requestId:"drain-before-vote"}});
  try{
    assert(!h.messages.some(message=>message.purpose==="clear"));
    assert.equal(enumerations,0);
  }finally{gate.release();}
  const [result,{response}]=await Promise.all([clear.promise,pending]);
  assert(result.ok);assert.equal(response.status,200);
  assert.equal(await response.text(),bodies["/assets/lazy.js"]);
  assert.equal(h.cacheMaps.get(dataName)?.size??0,0);
  assert(h.cacheMaps.has(later));assert(h.cacheMaps.has("unrelated-cache"));
  assert.equal(h.cacheMaps.get(shellName).size,shell.length);
  assert.equal(h.messages.filter(message=>message.type==="FRWF_PWA_CLEAR_FINISHED"&&message.requestId==="drain-before-vote").length,1);
});

const damagedDocumentMarker="__frwf_offline_build";
async function damagedDocumentFixture({prepare=true}={}){
  const {old,next,current}=await retainedRecoveryFixture({prepare});
  current.first.safe=true;
  const client=current.client("retained-window");
  const initial=await current.route("/?quick=1",{navigation:true,from:client});
  assert.equal(initial.response.status,200);
  assert.equal(await initial.response.text(),old.bodies["/index.html"]);
  assert.equal(new URL(client.url).searchParams.get(damagedDocumentMarker),old.manifest.build);
  const oldUrl=client.url;
  const cache=current.cacheMaps.get("frwf2-shell-"+old.manifest.build);
  const original=cache.get(origin+"/index.html");
  const corrupt="x"+old.bodies["/index.html"].slice(1);
  const bytes=new TextEncoder().encode(corrupt);
  cache.set(origin+"/index.html",new StoredResponse(bytes.buffer,{status:200,headers:original.headers}));
  return {old,next,current,client,oldUrl,corrupt};
}
test("corrupt retained document reload recovers online without deleting pack or mixing modules",async()=>{
  const {old,next,current,client,oldUrl}=await damagedDocumentFixture();
  current.networkHook=null;
  const page=await current.route(oldUrl,{navigation:true,from:client});
  assert.equal(page.response.status,200);
  assert.equal(await page.response.text(),next.bodies["/index.html"]);
  assert.equal(new URL(page.url).searchParams.has(damagedDocumentMarker),false);
  assert.equal(new URL(page.url).searchParams.get("quick"),"1");
  assert.equal(page.redirects,1);
  for(const path of [next.main,next.lazy,"/characters/chad.glb"]){
    const {response}=await current.route(path,{from:client});
    assert.equal(response.status,200);assert.equal(await response.text(),next.bodies[path]);
  }
  assert(current.cacheMaps.has("frwf2-assets-"+old.manifest.build));
});
test("an offline corrupt retained document does not redirect a fresh visitor into a broken build",async()=>{
  const {old,current}=await damagedDocumentFixture();
  const fresh=current.client("fresh-window");
  const page=await current.route("/?quick=1",{navigation:true,from:fresh});
  assert.equal(page.response.status,200); // current verified shell was prepared; it remains the safe document
  assert.equal(new URL(page.url).searchParams.has(damagedDocumentMarker),false);
  assert.equal(page.redirects,0);
  assert(current.cacheMaps.has("frwf2-assets-"+old.manifest.build));
});
test("offline reload of corrupt retained document strips marker without a redirect loop",async()=>{
  const {old,next,current,client,oldUrl}=await damagedDocumentFixture();
  const page=await current.route(oldUrl,{navigation:true,from:client});
  assert.equal(page.response.status,200);
  assert.equal(await page.response.text(),next.bodies["/index.html"]);
  assert.equal(new URL(page.url).searchParams.has(damagedDocumentMarker),false);
  assert.equal(page.redirects,1);
  assert(current.cacheMaps.has("frwf2-assets-"+old.manifest.build));
});
test("a damaged retained document with no verified replacement fails closed without a marker loop",async()=>{
  const {old,current,client,oldUrl,corrupt}=await damagedDocumentFixture({prepare:false});
  const page=await current.route(oldUrl,{navigation:true,from:client});
  assert.equal(page.response.status,503);
  assert.notEqual(await page.response.text(),corrupt);
  assert.equal(new URL(page.url).searchParams.has(damagedDocumentMarker),false);
  assert.equal(page.redirects,1);
  assert(current.cacheMaps.has("frwf2-assets-"+old.manifest.build));
});
test("an unverified replacement response cannot recover a damaged retained document",async()=>{
  const {current,client,oldUrl,corrupt}=await damagedDocumentFixture({prepare:false});
  current.networkHook=()=>new Response("wrong release",{headers:{"Content-Type":"text/html"}});
  const page=await current.route(oldUrl,{navigation:true,from:client});
  assert.equal(page.response.status,503);
  assert.notEqual(await page.response.text(),corrupt);
  assert.equal(new URL(page.url).searchParams.has(damagedDocumentMarker),false);
  assert.equal(page.redirects,1);
});
test("healthy retained document continues to serve its own verified module and model",async()=>{
  const {old,next,current}=await retainedRecoveryFixture({prepare:false});
  const client=current.client("healthy-window");current.first.safe=true;
  const page=await current.route("/?quick=1",{navigation:true,from:client});
  assert.equal(page.response.status,200);
  assert.equal(await page.response.text(),old.bodies["/index.html"]);
  assert.equal(new URL(page.url).searchParams.get(damagedDocumentMarker),old.manifest.build);
  assert.equal(page.redirects,1);
  for(const path of [old.main,old.lazy,"/characters/chad.glb"]){
    const {response}=await current.route(path,{from:client});
    assert.equal(response.status,200);assert.equal(await response.text(),old.bodies[path]);
  }
  assert.equal((await current.route(next.lazy,{from:client})).response.status,503);
});

// Cache metadata can survive corrupted document bytes. Validate the actual
// document before declaring a current generation usable, including offline help.
function damageCachedDocument(h,g,path){
  const cache=h.cacheMaps.get((g.manifest.shell.includes(path)?"frwf2-shell-":"frwf2-assets-")+g.manifest.build);
  const original=cache.get(origin+path),body=g.bodies[path];
  const corrupt=(body[0]==="x"?"y":"x")+body.slice(1);
  cache.set(origin+path,new StoredResponse(new TextEncoder().encode(corrupt).buffer,{status:200,headers:original.headers}));
  return corrupt;
}
async function currentDocumentFixture(){
  const g=generationFixture("b"),h=harness({manifest:g.manifest,bodies:g.bodies});
  await h.install();return {g,h};
}
test("current corrupt cached document is replaced by its verified online bytes",async()=>{
  const {g,h}=await currentDocumentFixture();
  const corrupt=damageCachedDocument(h,g,"/index.html");
  const page=await h.route("/?quick=1",{navigation:true,from:h.first});
  assert.equal(page.response.status,200);
  assert.notEqual(await page.response.clone().text(),corrupt);
  assert.equal(await page.response.text(),g.bodies["/index.html"]);
  assert.equal(await h.cacheMaps.get("frwf2-shell-"+g.manifest.build).get(origin+"/index.html").text(),g.bodies["/index.html"]);
  for(const path of [g.main,g.lazy,"/characters/chad.glb"]){
    const {response}=await h.route(path,{from:h.first});
    assert.equal(response.status,200);assert.equal(await response.text(),g.bodies[path]);
  }
});
test("current corrupt document never serves its damaged bytes when offline",async()=>{
  const {g,h}=await currentDocumentFixture();
  const corrupt=damageCachedDocument(h,g,"/index.html");
  h.networkHook=()=>{throw TypeError("offline");};
  const page=await h.route("/?quick=1",{navigation:true,from:h.first});
  assert.notEqual(await page.response.clone().text(),corrupt);
  assert.equal(await page.response.text(),g.bodies["/offline.html"]);
});
test("corrupt offline help cannot replace the self-contained recovery document",async()=>{
  const {g,h}=await currentDocumentFixture();
  damageCachedDocument(h,g,"/index.html");
  const corrupt=damageCachedDocument(h,g,"/offline.html");
  h.networkHook=()=>{throw TypeError("offline");};
  const page=await h.route("/",{navigation:true,from:h.first});
  assert.equal(page.response.status,503);
  assert.match(page.response.headers.get("Content-Type"),/^text\/html/);
  const body=await page.response.text();assert.notEqual(body,corrupt);assert.match(body,/Match desk/);
});
test("header-complete current pack with damaged document does not strand a healthy retained pack",async()=>{
  const {old,next,current}=await retainedRecoveryFixture({prepare:true});
  current.networkHook=null;current.first.safe=true;
  assert.equal((await current.send("FRWF_PWA_DOWNLOAD")).status.ready,true);
  damageCachedDocument(current,next,"/index.html");
  current.networkHook=()=>{throw TypeError("offline");};
  const client=current.client("current-damaged");
  const page=await current.route("/?quick=1",{navigation:true,from:client});
  assert.equal(page.response.status,200);assert.equal(await page.response.text(),old.bodies["/index.html"]);
  assert.equal(new URL(page.url).searchParams.get(damagedDocumentMarker),old.manifest.build);
  for(const path of [old.main,old.lazy,"/characters/chad.glb"]){
    const {response}=await current.route(path,{from:client});
    assert.equal(response.status,200);assert.equal(await response.text(),old.bodies[path]);
  }
});
test("partially online successor serves verified desk but fails closed on absent distinct lazy chunk",async()=>{
  const {old,next,current}=await retainedRecoveryFixture({prepare:true});
  assert.notEqual(old.main,next.main);assert.notEqual(old.lazy,next.lazy);
  assert.notEqual(old.bodies["/characters/chad.glb"],next.bodies["/characters/chad.glb"]);
  current.networkHook=null;
  const client=current.client("partial-online");
  const page=await current.route("/?quick=1",{navigation:true,from:client});
  assert.equal(page.response.status,200);assert.equal(await page.response.text(),next.bodies["/index.html"]);
  assert.equal(new URL(page.url).searchParams.has(damagedDocumentMarker),false);
  current.networkHook=()=>new Response("not available",{status:503});
  const failure=await current.route(next.lazy,{from:client});
  assert.equal(failure.response.status,503);
  assert.notEqual(await failure.response.text(),old.bodies[old.lazy]);
  const model=await current.route("/characters/chad.glb",{from:client});assert.equal(model.response.status,503);
  current.networkHook=null;
  for(const path of [next.lazy,"/characters/chad.glb"]){
    const {response}=await current.route(path,{from:client});assert.equal(response.status,200);assert.equal(await response.text(),next.bodies[path]);
  }
  assert(current.cacheMaps.has("frwf2-assets-"+old.manifest.build));
});
test("current pack readiness excludes corrupted HTML and explicit download repairs it",async()=>{
  const {g,h}=await currentDocumentFixture();
  assert.equal((await h.send("FRWF_PWA_DOWNLOAD")).status.ready,true);
  damageCachedDocument(h,g,"/exhibition.html");
  const status=await h.send("FRWF_PWA_STATUS");
  assert.equal(status.status.ready,false);
  assert.equal(status.status.completed,g.manifest.assets.length-1);
  assert.equal((await h.send("FRWF_PWA_DOWNLOAD")).status.ready,true);
  const page=await h.route("/exhibition",{navigation:true,from:h.first});
  assert.equal(page.response.status,200);assert.equal(await page.response.text(),g.bodies["/exhibition.html"]);
});
test("healthy current offline document and cold chunk remain usable with no network",async()=>{
  const {g,h}=await currentDocumentFixture();
  assert.equal((await h.send("FRWF_PWA_DOWNLOAD")).status.ready,true);
  h.networkHook=()=>{throw TypeError("offline");};
  const n=h.network.length;
  const page=await h.route("/?quick=1",{navigation:true,from:h.first});
  assert.equal(page.response.status,200);assert.equal(await page.response.text(),g.bodies["/index.html"]);
  for(const path of [g.main,g.lazy,"/characters/chad.glb"]){
    const {response}=await h.route(path,{from:h.first});assert.equal(response.status,200);assert.equal(await response.text(),g.bodies[path]);
  }
  assert.equal(h.network.length,n);
});

// HTML is a document, not a downloadable attachment: exact bytes alone cannot
// make an invalid navigation Content-Type or Content-Disposition playable.
function changeDocumentHeaders(h,g,path,headers){
  const cache=h.cacheMaps.get((g.manifest.shell.includes(path)?"frwf2-shell-":"frwf2-assets-")+g.manifest.build);
  const original=cache.get(origin+path),updated=new Headers(original.headers);
  for(const [key,value] of Object.entries(headers))updated.set(key,value);
  cache.set(origin+path,new StoredResponse(original.storedBytes,{status:200,headers:updated}));
}
for(const [label,headers] of [
  ["plain text",{"Content-Type":"text/plain; charset=utf-8"}],
  ["binary",{"Content-Type":"application/octet-stream"}],
  ["attachment",{"Content-Type":"text/html; charset=utf-8","Content-Disposition":"attachment; filename=game.html"}],
  ["unknown disposition",{"Content-Type":"text/html","Content-Disposition":"download; filename=game.html"}],
])test(`exact online HTML bytes with ${label} cannot be returned or cached as a match desk`,async()=>{
  const {g,h}=await currentDocumentFixture();
  const cache=h.cacheMaps.get("frwf2-shell-"+g.manifest.build);
  cache.delete(origin+"/index.html");
  h.networkHook=()=>new Response(g.bodies["/index.html"],{headers});
  const bad=await h.route("/?quick=1",{navigation:true,from:h.first});
  assert.equal(bad.response.status,503);assert.match(bad.response.headers.get("Content-Type"),/^text\/html/);
  assert.equal(bad.response.headers.has("Content-Disposition"),false);
  assert.equal(cache.has(origin+"/index.html"),false);
  h.networkHook=null;
  const good=await h.route("/?quick=1",{navigation:true,from:h.first});
  assert.equal(good.response.status,200);assert.match(good.response.headers.get("Content-Type"),/^text\/html/);
  assert.equal(await good.response.text(),g.bodies["/index.html"]);
});
test("digest-marked cached HTML attachment does not earn readiness and is repaired by download",async()=>{
  const {g,h}=await currentDocumentFixture();
  assert.equal((await h.send("FRWF_PWA_DOWNLOAD")).status.ready,true);
  changeDocumentHeaders(h,g,"/index.html",{"Content-Disposition":"Attachment; filename=game.html"});
  const status=await h.send("FRWF_PWA_STATUS");
  assert.equal(status.status.ready,false);
  assert.equal(status.status.completed,g.manifest.assets.length-1);
  const result=await h.send("FRWF_PWA_DOWNLOAD");assert.equal(result.status.ready,true);
  h.networkHook=()=>{throw TypeError("offline");};
  const page=await h.route("/",{navigation:true,from:h.first});
  assert.equal(page.response.status,200);assert.equal(page.response.headers.has("Content-Disposition"),false);
  assert.equal(await page.response.text(),g.bodies["/index.html"]);
});
test("retained document with exact bytes but download MIME is not selected ahead of verified current shell",async()=>{
  const {old,next,current}=await retainedRecoveryFixture({prepare:true});
  changeDocumentHeaders(current,old,"/index.html",{"Content-Type":"text/plain"});
  const client=current.client("bad-retained-mime");
  const page=await current.route("/?quick=1",{navigation:true,from:client});
  assert.equal(page.response.status,200);assert.equal(await page.response.text(),next.bodies["/index.html"]);
  assert.match(page.response.headers.get("Content-Type"),/^text\/html/);
  assert.equal(new URL(page.url).searchParams.has(damagedDocumentMarker),false);
  assert.equal(page.redirects,0);
  assert(current.cacheMaps.has("frwf2-assets-"+old.manifest.build));
});
test("cached recovery attachment is replaced by a usable self-contained recovery page",async()=>{
  const {g,h}=await currentDocumentFixture();
  h.cacheMaps.get("frwf2-shell-"+g.manifest.build).delete(origin+"/index.html");
  changeDocumentHeaders(h,g,"/offline.html",{"Content-Disposition":"attachment; filename=offline.html"});
  h.networkHook=()=>{throw TypeError("offline");};
  const page=await h.route("/",{navigation:true,from:h.first});
  assert.equal(page.response.status,503);assert.match(page.response.headers.get("Content-Type"),/^text\/html/);
  assert.equal(page.response.headers.has("Content-Disposition"),false);
  assert.match(await page.response.text(),/Match desk/);
});
test("valid mixed-case HTML MIME and explicit inline disposition retain the exact document",async()=>{
  const {g,h}=await currentDocumentFixture();
  h.cacheMaps.get("frwf2-shell-"+g.manifest.build).delete(origin+"/index.html");
  h.networkHook=()=>new Response(g.bodies["/index.html"],{headers:{"Content-Type":"Text/HTML; Charset=UTF-8","Content-Disposition":"INLINE; filename=game.html"}});
  const good=await h.route("/?quick=1",{navigation:true,from:h.first});
  assert.equal(good.response.status,200);assert.equal(await good.response.text(),g.bodies["/index.html"]);
  h.networkHook=()=>{throw TypeError("offline");};
  const cachedPage=await h.route("/?quick=1",{navigation:true,from:h.first});
  assert.equal(cachedPage.response.status,200);assert.equal(await cachedPage.response.text(),g.bodies["/index.html"]);
});

// Final inventory registration belongs to the same download transaction as
// its verified asset writes. A later operation must not overtake completion.
function holdGenerationRegistration(h) {
  let enter,release,opens=0;
  const entered=new Promise(resolve=>{enter=resolve;});
  const gate=new Promise(resolve=>{release=resolve;});
  h.cacheOpenHook=async name=>{
    if(name==="frwf2-generation-registry-v1" && ++opens===1){enter();await gate;}
  };
  return {entered,release,get opens(){return opens;}};
}

// No timer establishes the transaction order: the held registry write and
// observed message/vote order are the evidence. A short event-loop yield only
// gives a competing request a chance to proceed before the write is released.
test("download finalization cannot be overtaken by optional removal",async()=>{
  const h=harness();await h.install();
  await (await h.caches.open("unrelated-cache")).put(origin+"/sentinel",new Response("preserved"));
  const hold=holdGenerationRegistration(h);
  const download=h.beginMessage("FRWF_PWA_DOWNLOAD",{data:{requestId:"register-before-clear"}});
  await hold.entered;
  const during=await h.send("FRWF_PWA_STATUS");
  const clear=h.beginMessage("FRWF_PWA_CLEAR",{data:{requestId:"clear-after-registration"}});
  let voteBeforeRelease;
  try{
    await new Promise(resolve=>setImmediate(resolve));
    voteBeforeRelease=h.messages.some(message=>message.purpose==="clear");
  }finally{hold.release();}
  const [finished,cleared]=await Promise.all([download.promise,clear.promise]);
  const messages=h.messages;
  const downloadFinished=messages.findIndex(message=>message.type==="FRWF_PWA_DOWNLOAD_FINISHED"&&message.requestId==="register-before-clear");
  const clearVote=messages.findIndex(message=>message.type==="FRWF_PWA_IDLE_QUERY"&&message.purpose==="clear");
  assert(during.status.downloading,"final registration remains part of the active download");
  assert.equal(voteBeforeRelease,false,"clear cannot acquire a client lease during unfinished registration");
  assert(downloadFinished>=0 && clearVote>downloadFinished,"download must finish before the removal vote");
  assert.equal(finished.reason,"cleared");
  assert.equal(finished.status.downloading,false);
  assert.equal(finished.status.ready,false,"download must not promise readiness during pending removal");
  assert(cleared.ok);assert(!cleared.status.ready);assert(!cleared.status.removable);
  assert.equal(h.cacheMaps.get(dataName)?.size??0,0);
  assert.equal(h.cacheMaps.get(shellName).size,shell.length);
  assert.equal(await (await (await h.caches.open("unrelated-cache")).match(origin+"/sentinel")).text(),"preserved");
  h.cacheOpenHook=null;
  assert((await h.send("FRWF_PWA_DOWNLOAD")).status.ready,"a subsequent deliberate preparation can restore the pack");
});

test("concurrent download joins the existing finalization and activation cannot overtake it",async()=>{
  const h=harness();await h.install();const other=h.client("other-finalization");
  const hold=holdGenerationRegistration(h);
  const first=h.beginMessage("FRWF_PWA_DOWNLOAD",{data:{requestId:"first-finalization"}});
  await hold.entered;
  const second=h.beginMessage("FRWF_PWA_DOWNLOAD",{from:other,data:{requestId:"second-finalization"}});
  let activation;
  try{activation=await h.send("FRWF_PWA_ACTIVATE");}
  finally{hold.release();}
  const [one,two]=await Promise.all([first.promise,second.promise]);
  assert.equal(activation.ok,false);assert.equal(h.skipCount,0);
  assert.equal(hold.opens,1,"both subscribers share one inventory registration");
  for(const [result,id] of [[one,"first-finalization"],[two,"second-finalization"]]){
    assert(result.ok);assert.equal(result.requestId,id);assert(result.status.ready);assert(!result.status.downloading);
  }
  const completions=h.messages.filter(message=>message.type==="FRWF_PWA_DOWNLOAD_FINISHED");
  assert.deepEqual(completions.map(message=>message.requestId).sort(),["first-finalization","second-finalization"]);
  assert((await h.send("FRWF_PWA_ACTIVATE")).ok);
  assert.equal(h.skipCount,1);
});

test("a failed final inventory read cannot report successful download completion",async()=>{
  const h=harness();await h.install();let reads=0;
  h.cacheMatchHook=async (_name,url)=>{
    if(url===origin+"/index.html"&&++reads===3)throw Error("final inventory unavailable");
  };
  const result=await h.send("FRWF_PWA_DOWNLOAD",{data:{requestId:"final-inventory-unavailable"}});
  assert.equal(result.ok,false);assert.match(result.error,/final inventory unavailable/);
  assert.equal(result.status.ready,false);assert.equal(result.status.downloading,false);
  assert.equal(result.status.state,"error");
  assert.equal(h.cacheMaps.get(dataName).size,assets.length-shell.length,"verified files are preserved");
  assert.equal(h.messages.filter(message=>message.type==="FRWF_PWA_DOWNLOAD_FINISHED"&&message.requestId==="final-inventory-unavailable").length,1);
  h.cacheMatchHook=null;
  const recovered=await h.send("FRWF_PWA_DOWNLOAD");
  assert(recovered.ok);assert(recovered.status.ready);assert(!recovered.status.downloading);
});

test("activation refuses a download whose only outstanding work is registry finalization",async()=>{
  const h=harness();await h.install();const hold=holdGenerationRegistration(h);
  const download=h.beginMessage("FRWF_PWA_DOWNLOAD",{data:{requestId:"activate-during-registration"}});
  await hold.entered;
  let activation;
  try{activation=await h.send("FRWF_PWA_ACTIVATE");}
  finally{hold.release();}
  const finished=await download.promise;
  assert.equal(activation.ok,false);assert.equal(h.skipCount,0);
  assert(finished.ok);assert(finished.status.ready);assert(!finished.status.downloading);
  assert((await h.send("FRWF_PWA_ACTIVATE")).ok);
  assert.equal(h.skipCount,1);
});

// The current generation may have all its bytes but no durable inventory
// after a registry write failure. It must not evict the only trusted offline
// generation at activation; a subsequent incomplete update needs that pack.
test('registry failure in a complete successor does not evict the only trusted offline generation',async()=>{
  const old=generationFixture('a'),next=generationFixture('b'),third=generationFixture('c');
  const previous=harness({manifest:old.manifest,bodies:old.bodies});
  await previous.install();
  assert((await previous.send('FRWF_PWA_DOWNLOAD')).status.ready);
  const current=harness({active:true,cacheMaps:previous.cacheMaps,manifest:next.manifest,bodies:next.bodies});
  await current.install();
  current.cacheOpenHook=async name=>{if(name==='frwf2-generation-registry-v1')throw Error('registry unavailable');};
  const failed=await current.send('FRWF_PWA_DOWNLOAD');
  assert.equal(failed.ok,false);assert.match(failed.error,/registry unavailable/);
  assert((await current.send('FRWF_PWA_STATUS')).status.ready,'current bytes remain available');
  current.cacheOpenHook=null;
  current.clients.splice(0);await current.activateEvent();
  const latest=harness({active:true,cacheMaps:current.cacheMaps,manifest:third.manifest,bodies:third.bodies});
  latest.first.safe=false;await latest.install();
  latest.clients.splice(0);latest.networkHook=()=>{throw TypeError('offline');};
  await latest.activateEvent();
  const newcomer=latest.client('offline-after-registry-failure');
  const page=await latest.route('/',{navigation:true,from:newcomer});
  assert.equal(page.response.status,200,'the previously trusted A pack must remain usable');
  assert.equal(await page.response.text(),old.bodies['/index.html']);
  for(const url of [old.main,old.lazy,'/characters/chad.glb']){
    const asset=await latest.route(url,{from:newcomer});
    assert.equal(asset.response.status,200,url);assert.equal(await asset.response.text(),old.bodies[url],url);
  }
});

// Model a real update/rollback sequence: B becomes active before preparation,
// then C activates, then B is reinstalled with its earlier complete bytes.
for(const registryMode of ['missing','corrupt','valid'])test(`rollback activation only replaces older trusted storage with ${registryMode==='valid'?'registered':'durably unregistered'} current bytes (${registryMode})`,async()=>{
  const a=generationFixture('a'),b=generationFixture('b'),c=generationFixture('c');
  const old=harness({manifest:a.manifest,bodies:a.bodies});await old.install();await old.activateEvent();
  assert((await old.send('FRWF_PWA_DOWNLOAD')).status.ready);
  const mid=harness({active:true,cacheMaps:old.cacheMaps,manifest:b.manifest,bodies:b.bodies});await mid.install();await mid.activateEvent();
  const registry='frwf2-generation-registry-v1',oldPack='frwf2-assets-'+a.manifest.build;
  if(registryMode==='missing')mid.cacheOpenHook=async name=>{if(name===registry)throw Error('registry unavailable');};
  const download=await mid.send('FRWF_PWA_DOWNLOAD');assert.equal(download.ok,registryMode!=='missing');
  mid.cacheOpenHook=null;
  if(registryMode==='corrupt'){
    const key=origin+'/.frwf2-internal/generation/'+b.manifest.build;
    const cache=await mid.caches.open(registry),response=await cache.match(key);
    assert(response);await cache.put(key,new Response('damaged record',{headers:response.headers}));
  }
  assert((await mid.send('FRWF_PWA_STATUS')).status.ready);
  const incomplete=harness({active:true,cacheMaps:mid.cacheMaps,manifest:c.manifest,bodies:c.bodies});incomplete.first.safe=false;await incomplete.install();await incomplete.activateEvent();
  const rollback=harness({active:true,cacheMaps:incomplete.cacheMaps,manifest:b.manifest,bodies:b.bodies});await rollback.install();await rollback.activateEvent();
  assert.equal(rollback.cacheMaps.has(oldPack),registryMode!=='valid','only a durable matching inventory permits eviction');
  const successor=harness({active:true,cacheMaps:rollback.cacheMaps,manifest:c.manifest,bodies:c.bodies});successor.first.safe=false;await successor.install();successor.clients.splice(0);successor.networkHook=()=>{throw TypeError('offline');};await successor.activateEvent();
  const client=successor.client('after-rollback'),expected=registryMode==='valid'?b:a;
  const page=await successor.route('/',{navigation:true,from:client});
  assert.equal(page.response.status,200);assert.equal(await page.response.text(),expected.bodies['/index.html']);
  for(const url of [expected.main,expected.lazy,'/characters/chad.glb']){
    const {response}=await successor.route(url,{from:client});assert.equal(response.status,200,url);assert.equal(await response.text(),expected.bodies[url],url);
  }
});

// Optional writes must use the fetch event's admission epoch even when an
// asynchronous navigation probe or client lookup precedes ordinary fetching.
async function assertClearedResponse(h,pending,clear,url,body){
  const [result,{response}]=await Promise.all([clear,pending]);
  assert.equal(result.ok,true);
  assert.equal(response.status,200);assert.equal(await response.text(),body);
  assert.equal(h.cacheMaps.get('frwf2-assets-'+h.manifest.build)?.size??0,0,
    'an admitted pre-removal request cannot restore optional bytes');
  assert.equal((await h.send('FRWF_PWA_STATUS')).status.removable,false);
  assert(h.cacheMaps.has('unrelated-cache'));
  assert.equal(h.cacheMaps.get('frwf2-shell-'+h.manifest.build).size,h.manifest.shell.length);
  h.networkHook=null;
  assert.equal((await h.send('FRWF_PWA_DOWNLOAD')).status.ready,true);
  assert(h.cacheMaps.get('frwf2-assets-'+h.manifest.build).has(origin+url));
}
for(const boundary of ['online-probe','registry-read'])test('navigation admission: removal during '+boundary+' cannot restore the optional document',async()=>{
  const {old,next,current}=await retainedRecoveryFixture({prepare:true});
  await current.caches.open('unrelated-cache');
  const gate=clearRaceGate(),entered=clearRaceGate(),url='/exhibition.html';
  assert(!next.manifest.shell.includes(url));
  current.networkHook=async request=>{
    assert.equal(new URL(request.url).pathname,url);
    if(boundary==='online-probe'){entered.release();await gate.promise;}
    return new Response(next.bodies[url],{headers:{'Content-Type':'text/html'}});
  };
  if(boundary==='registry-read')current.cacheMatchHook=async(name,path,response)=>{
    if(name===registryName&&path===origin+'/.frwf2-internal/generation/'+old.manifest.build&&response){entered.release();await gate.promise;}
  };
  const pending=current.route('/exhibition',{navigation:true,from:current.first});
  await entered.promise;
  let cleared;try{cleared=await current.send('FRWF_PWA_CLEAR');}finally{gate.release();}
  await assertClearedResponse(current,pending,Promise.resolve(cleared),url,next.bodies[url]);
});

test('navigation admission: a delayed empty retained lookup cannot restore an optional document',async()=>{
  const h=harness();await h.install();await h.route('/assets/optional.css');await h.caches.open('unrelated-cache');
  const gate=clearRaceGate(),entered=clearRaceGate(),keys=h.caches.keys;let first=true;
  h.caches.keys=async()=>{if(first){first=false;entered.release();await gate.promise;}return keys();};
  const pending=h.route('/exhibition',{navigation:true,from:h.first});await entered.promise;
  let cleared;try{cleared=await h.send('FRWF_PWA_CLEAR');}finally{gate.release();}
  await assertClearedResponse(h,pending,Promise.resolve(cleared),'/exhibition.html',bodies['/exhibition.html']);
});

for(const [url,timing] of [['/assets/lazy.js','before'],['/assets/optional.css','before'],['/audio/theme.mp3','before'],['/characters/chad.glb','during']])test('asset admission: client identity lookup '+timing+' removal preserves the request epoch for '+url,async()=>{
  const h=harness();await h.install();await h.caches.open('unrelated-cache');
  const gate=clearRaceGate(),entered=clearRaceGate(),deletion=clearRaceGate(),deleting=clearRaceGate();
  h.clientGetHook=async id=>{assert.equal(id,h.first.id);entered.release();await gate.promise;};
  let clearing;
  if(timing==='during'){
    await h.route('/assets/optional.css');
    h.cacheDeleteHook=async name=>{if(name===dataName){deleting.release();await deletion.promise;}};
    clearing=h.send('FRWF_PWA_CLEAR');await deleting.promise;
  }
  const pending=h.route(url,{from:h.first});await entered.promise;
  if(timing==='during')deletion.release();else clearing=h.send('FRWF_PWA_CLEAR');
  let cleared;try{cleared=await clearing;}finally{gate.release();}
  await assertClearedResponse(h,pending,Promise.resolve(cleared),url,bodies[url]);
});

// Stored metadata alone cannot attest executable bytes used to start a match.
for(const kind of ["entry","lazy","style"])test(`corrupt cached current ${kind} is detected and repaired by verified bytes`,async()=>{
  const {g,h}=await currentDocumentFixture();
  assert((await h.send("FRWF_PWA_DOWNLOAD")).status.ready);
  const path=kind==="entry"?g.main:kind==="lazy"?g.lazy:"/assets/optional.css";
  const damaged=damageCachedDocument(h,g,path),before=h.network.length;
  const status=await h.send("FRWF_PWA_STATUS");
  assert.equal(status.status.ready,false,"damaged executable cannot earn offline readiness");
  assert.equal(status.status.completed,g.manifest.assets.length-1);
  assert.equal(h.network.length,before,"status must not fetch or repair implicitly");
  const {response}=await h.route(path,{from:h.first});
  assert.equal(response.status,200);assert.notEqual(await response.clone().text(),damaged);
  assert.equal(await response.text(),g.bodies[path]);
  assert.equal(h.network.length,before+1);
  assert.equal((await h.send("FRWF_PWA_STATUS")).status.ready,true);
});
for(const kind of ["entry","lazy","style"])test(`offline corrupt current ${kind} fails closed instead of serving invalid executable bytes`,async()=>{
  const {g,h}=await currentDocumentFixture();
  assert((await h.send("FRWF_PWA_DOWNLOAD")).status.ready);
  const path=kind==="entry"?g.main:kind==="lazy"?g.lazy:"/assets/optional.css";
  const damaged=damageCachedDocument(h,g,path);
  h.networkHook=()=>{throw TypeError("offline");};
  const {response}=await h.route(path,{from:h.first});
  assert.equal(response.status,503);assert.notEqual(await response.text(),damaged);
  assert.equal((await h.send("FRWF_PWA_STATUS")).status.ready,false);
  h.networkHook=null;
  assert((await h.send("FRWF_PWA_DOWNLOAD")).status.ready,"explicit download repairs the pack");
});
test("a registered successor with damaged executable does not evict a usable older pack",async()=>{
  const {old,next,current}=await retainedRecoveryFixture({prepare:true});
  current.first.safe=true;current.networkHook=null;
  assert((await current.send("FRWF_PWA_DOWNLOAD")).status.ready);
  damageCachedDocument(current,next,next.lazy);
  // Natural activation may occur after the registered download has become damaged.
  current.clients.splice(0);await current.activateEvent();
  assert(current.cacheMaps.has("frwf2-assets-"+old.manifest.build),"last healthy generation must survive");
  current.networkHook=()=>{throw TypeError("offline");};
  const client=current.client("damaged-successor");
  const desk=await current.route("/?quick=1",{navigation:true,from:client});
  assert.equal(desk.response.status,200);assert.equal(await desk.response.text(),old.bodies["/index.html"]);
  for(const path of [old.main,old.lazy,"/characters/chad.glb"]){
    const {response}=await current.route(path,{from:client});assert.equal(response.status,200);assert.equal(await response.text(),old.bodies[path]);
  }
});
test("an offline retained generation with damaged lazy module cannot be selected as usable",async()=>{
  const {old,current}=await retainedRecoveryFixture({prepare:false});
  damageCachedDocument(current,old,old.lazy);
  const client=current.client("damaged-retained");
  const desk=await current.route("/?quick=1",{navigation:true,from:client});
  assert.equal(desk.response.status,503);
  assert.equal(new URL(desk.url).searchParams.has(retainedParam),false);
  assert(current.cacheMaps.has("frwf2-assets-"+old.manifest.build),"do not erase prior data on discovery");
});
test("a valid identical retained executable can repair a corrupt current cache while offline",async()=>{
  const {old,next,current}=await retainedRecoveryFixture({identical:true,prepare:true});
  current.first.safe=true;current.networkHook=null;
  assert((await current.send("FRWF_PWA_DOWNLOAD")).status.ready);
  assert(current.cacheMaps.has("frwf2-assets-"+old.manifest.build));
  damageCachedDocument(current,next,next.lazy);
  current.networkHook=()=>{throw TypeError("offline");};
  const {response}=await current.route(next.lazy);
  assert.equal(response.status,200);assert.equal(await response.text(),next.bodies[next.lazy]);
  assert((await current.send("FRWF_PWA_STATUS")).status.ready);
});

// Keep the real idle-vote deadline: a valid reply can arrive after a short
// scheduler delay without crossing the production maintenance boundary.
test("an idle vote delivered after 80ms but before the real deadline can prepare a pack",async()=>{
  const h=harness();await h.install();
  const post=h.first.postMessage;let delayed=false;
  h.first.postMessage=(message,ports=[])=>{
    if(!delayed&&message.type==="FRWF_PWA_IDLE_QUERY"&&message.purpose==="download"){
      delayed=true;
      setTimeout(()=>post(message,ports),160);
    }else post(message,ports);
  };
  const result=await h.send("FRWF_PWA_DOWNLOAD");
  assert(delayed);assert(result.ok);assert.equal(result.status.ready,true);
  assert.equal(result.status.completed,manifest.assets.length);
});
