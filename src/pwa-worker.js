// src/pwa-worker.js
// The build embeds exact delivered bytes; this worker never changes game authority.
(() => {
  "use strict";
  const manifest=self.__FRWF_PWA_MANIFEST__;
  delete self.__FRWF_PWA_MANIFEST__;
  const entries=new Map(manifest.assets.map(entry=>[entry.url,entry]));
  const shell=new Set(manifest.shell);
  const shellName="frwf2-shell-"+manifest.build;
  const dataName="frwf2-assets-"+manifest.build;
  const integrityHeader="X-FRWF-PWA-Integrity",sizeHeader="X-FRWF-PWA-Size";
  const idleTimeout=1500;
  const clearScheduleBudget=7500;
  const execution=crypto.randomUUID(),finishedOperations=new Map();
  const optionalCache=name=>/^frwf2-assets-[a-f0-9]{24}$/.test(name);
  let removalRevision=0,optionalWriteEpoch=0;
  const optionalWrites=new Set();
  let job=null,lastReason=null,activation=null,maintenance=null,installController=null,clearOperation=null,activationOperation=null,interruptedOperation=null;

  function failure(message,code="unavailable") {
    const error=new Error(message);error.code=code;return error;
  }
  const cacheName=entry=>shell.has(entry.url)?shellName:dataName;
  const assetUrl=entry=>new URL(entry.url,self.location.origin).href;
  // Match the deployment verifier's executable resource MIME contract.
  function validAssetType(response,entry) {
    const types=entry.url.endsWith(".js")?["text/javascript","application/javascript","text/ecmascript","application/ecmascript"]:
      entry.url.endsWith(".css")?["text/css"]:null;
    return !types||types.includes((response.headers.get("Content-Type")??"").split(";")[0].trim().toLowerCase());
  }
  const validCached=(response,entry)=>response?.status===200&&validAssetType(response,entry)&&
    response.headers.get(integrityHeader)===entry.integrity&&
    response.headers.get(sizeHeader)===String(entry.bytes);

  async function cached(entry) {
    const cache=await caches.open(cacheName(entry));
    const response=await cache.match(assetUrl(entry));
    return validCached(response,entry)?response:null;
  }

  async function verifiedFetch(entry,signal) {
    const response=await fetch(new Request(assetUrl(entry),{
      credentials:"same-origin",cache:"no-cache",redirect:"follow",signal,
    }));
    if(response.status!==200||response.type==="opaque"||
      (response.url&&new URL(response.url).origin!==self.location.origin))
      throw failure("Could not download "+entry.url+" (HTTP "+response.status+").");
    if(!validAssetType(response,entry)) {
      await response.body?.cancel();
      throw failure("The deployed game returned an incompatible content type for "+entry.url+". Check for an update.","version");
    }
    const bytes=await response.arrayBuffer();
    if(bytes.byteLength!==entry.bytes)throw failure("The deployed game changed while downloading. Check for an update.","version");
    const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
    const actual="sha256-"+btoa(String.fromCharCode(...digest));
    if(actual!==entry.integrity)throw failure("The deployed game changed while downloading. Check for an update.","version");
    const headers=new Headers(response.headers);
    // Fetch exposes decoded bytes. Do not label a cached body as compressed twice.
    headers.delete("Content-Encoding");headers.delete("Content-Range");
    headers.set("Content-Length",String(bytes.byteLength));
    headers.set(integrityHeader,entry.integrity);headers.set(sizeHeader,String(entry.bytes));
    return new Response(bytes,{status:200,statusText:"OK",headers});
  }

  async function store(entry,response) {
    // Clone before yielding: a range response may consume the original body.
    const copy=response.clone();
    const cache=await caches.open(cacheName(entry));
    await cache.put(assetUrl(entry),copy);
  }

  async function status() {
    // Cache matches can outlive a deletion. Never let that earlier scan restore readiness.
    for(let attempt=0;attempt<3;attempt++) {
      const revision=removalRevision,snapshot=await readStatus();
      if(revision===removalRevision)return snapshot;
    }
    throw failure("Offline storage changed while checking. Check the download status again.","busy");
  }

  async function readStatus() {
    let completed=0,bytes=0,shellCompleted=0,next=0;
    // Check real entries after eviction/restart; a remembered completion flag is insufficient.
    await Promise.all(Array.from({length:Math.min(8,manifest.assets.length)},async()=>{
      while(next<manifest.assets.length) {
        const entry=manifest.assets[next++];
        if(await cached(entry)) {
          completed++;bytes+=entry.bytes;
          if(shell.has(entry.url))shellCompleted++;
        }
      }
    }));
    let removable=false;
    for(const name of (await caches.keys()).filter(optionalCache)) {
      if((await (await caches.open(name)).keys()).length){removable=true;break;}
    }
    const ready=!clearOperation&&completed===manifest.assets.length;
    return {ready,completed,total:manifest.assets.length,bytes,totalBytes:manifest.totalBytes,
      shellReady:shellCompleted===shell.size,shellBytes:manifest.shellBytes,
      downloading:!!job,state:job?"downloading":ready?"ready":lastReason?"paused":"partial",
      reason:lastReason,removable};
  }

  async function windows() {
    const scope=new URL(self.registration.scope);
    return (await self.clients.matchAll({type:"window",includeUncontrolled:true})).filter(client=>{
      try {const url=new URL(client.url);return url.origin===scope.origin&&url.pathname.startsWith(scope.pathname);}
      catch{return false;}
    });
  }

  const post=(client,message,ports)=>{try{client.postMessage(message,ports);}catch{}};
  const broadcast=(clients,message)=>clients.forEach(client=>post(client,message));
  const token=()=>crypto.randomUUID();

  function askIdle(client,value,purpose,lock,operation) {
    return new Promise(resolve=>{
      const channel=new MessageChannel();let settled=false;
      const finish=safe=>{
        if(settled)return;settled=true;clearTimeout(timer);
        channel.port1.close();channel.port2.close();resolve(safe);
      };
      const timer=setTimeout(()=>finish(false),idleTimeout);
      channel.port1.onmessage=event=>finish(event.data?.safe===true&&event.data?.token===value&&
        (!lock||event.data?.completion===true));
      channel.port1.onmessageerror=()=>finish(false);
      try {client.postMessage({type:"FRWF_PWA_IDLE_QUERY",token:value,purpose,lock,
        ...(lock?{completionRequired:true,execution}:{}),
        ...(purpose==="clear"?{requestId:operation?.requestId??clearOperation?.requestId,initiator:operation?.source.id??clearOperation?.source.id}:{})},[channel.port2]);}
      catch {finish(false);}
    });
  }

  async function idleClients(purpose,lock=false,value=token()) {
    const clients=await windows(),began=Date.now();
    const operation=purpose==="clear"?clearOperation:purpose==="activate"?activationOperation:null;
    if(lock&&operation)for(const client of clients)operation.clients.set(client.id,client);
    const votes=await Promise.all(clients.map(client=>askIdle(client,value,purpose,lock)));
    // A newly opened or navigating window did not consent to this update transaction.
    const current=await windows();
    const ids=clients.map(client=>client.id).sort().join("\n");
    const same=ids===current.map(client=>client.id).sort().join("\n");
    const safe=votes.every(Boolean)&&same&&Date.now()-began<idleTimeout+1000;
    if(!safe&&lock&&!operation)broadcast(clients,{type:"FRWF_PWA_UPDATE_RELEASE",token:value,execution});
    return {safe,clients,token:value};
  }

  const terminalMessage=operation=>({type:operation.state==="committed"?"FRWF_PWA_UPDATE_COMMIT":operation.state==="interrupted"?"FRWF_PWA_OPERATION_PENDING":"FRWF_PWA_UPDATE_RELEASE",
    token:operation.token,execution,build:manifest.build});
  function finishOperation(operation,state) {
    operation.state=state;
    if(state==="interrupted")interruptedOperation=operation;
    else if(interruptedOperation?.token===operation.token)interruptedOperation=null;
    broadcast([...operation.clients.values()],terminalMessage(operation));
  }
  function peerBarrier(client,known) {
    return new Promise(resolve=>{
      const channel=new MessageChannel(),value=token();let settled=false;
      const finish=allowed=>{if(settled)return;settled=true;clearTimeout(timer);channel.port1.close();channel.port2.close();resolve(allowed);};
      const timer=setTimeout(()=>finish(false),idleTimeout);
      channel.port1.onmessage=event=>{
        const data=event.data,held=data?.operation;
        const same=known&&held?.token===known.token&&held?.purpose===known.purpose&&held?.execution===execution;
        finish(data?.token===value&&typeof data.blocked==="boolean"&&(!data.blocked||!!same));
      };
      channel.port1.onmessageerror=()=>finish(false);
      try{client.postMessage({type:"FRWF_PWA_BARRIER_QUERY",token:value},[channel.port2]);}catch{finish(false);}
    });
  }
  async function admit(source,data) {
    const operation=clearOperation??activationOperation??interruptedOperation;
    if(operation) {
      // The joining page acquires its barrier before enrollment. A captured operation
      // retains its outcome so completion during this acknowledgement is replayed exactly.
      const safe=await askIdle(source,operation.token,operation.purpose,true,operation);
      operation.clients.set(source.id,source);
      if(operation.state!=="pending")post(source,terminalMessage(operation));
      if(!safe)return {ready:false};
    }
    // A worker restart can lose its memory while another page still owns the old
    // transaction. Ask about that ownership, never about ordinary gameplay activity.
    const before=await windows(),peers=before.filter(client=>client.id!==source.id);
    const votes=await Promise.all(peers.map(client=>peerBarrier(client,operation)));
    const after=await windows();
    if(!votes.every(Boolean)||before.map(client=>client.id).sort().join("\n")!==after.map(client=>client.id).sort().join("\n"))return {ready:false};
    const modules=Array.isArray(data.modules)?data.modules:[];
    const compatible=modules.length>0&&modules.length<=8&&modules.every(value=>{
      try{const url=new URL(value,self.location.origin);return url.origin===self.location.origin&&entries.has(url.pathname);}
      catch{return false;}
    });
    return {ready:true,compatible};
  }

  async function install() {
    installController=new AbortController();
    try {
      for(const url of manifest.shell) {
        // Existing active games keep their bandwidth if play starts during update
        // preparation, so preparation stops instead of competing with play. It
        // must never discard the update itself: a busy window, or one running a
        // build too old to answer the idle query, would otherwise reject this
        // and every future update, stranding its documents on hashed module
        // files the current deployment no longer serves. Whatever was not
        // precached is verified and stored on first use after activation.
        if(self.registration.active&&!(await idleClients("install")).safe)return;
        if(installController.signal.aborted)return;
        const entry=entries.get(url);
        try {
          let hit,storageUnavailable=false;
          try {hit=await cached(entry);}
          catch(storageError) {
            if(!self.registration.active)throw storageError;
            storageUnavailable=true;
          }
          if(hit)continue;
          const response=await verifiedFetch(entry,installController.signal);
          // A successor can activate online when storage access alone prevents
          // preparation. Never turn an invalid network response into success.
          if(storageUnavailable)return;
          try {await store(entry,response);}
          catch(storageError) {
            if(!self.registration.active)throw storageError;
            return;
          }
        }catch(error) {
          if(error?.name==="AbortError")return;
          throw error;
        }
      }
    }finally {
      installController=null;
    }
    // Deliberately wait for natural activation or an explicit unanimous idle transaction.
  }

  function addNetworkRoutes(event) {
    if(typeof event.addRoutes!=="function"||typeof URLPattern!=="function")return;
    try {
      const rule=pathname=>({condition:{urlPattern:new URLPattern({
        protocol:self.location.protocol.slice(0,-1),hostname:self.location.hostname,
        port:self.location.port,pathname,
      })},source:"network"});
      // This optional optimization never changes the fetch fallback or caches API replies.
      Promise.resolve(event.addRoutes([rule("/api"),rule("/api/*")])).catch(()=>{});
    }catch{/* Older implementations keep the ordinary fetch-event bypass. */}
  }

  self.addEventListener("install",event=>{
    addNetworkRoutes(event);event.waitUntil(install());
  });
  self.addEventListener("activate",event=>{
    // Activation proves client consent, not that the successor is available
    // offline. Keep nonempty older packs and their matching shells until a
    // complete replacement is verified or the user removes optional data.
    // Never serve their bytes through this worker's current-build inventory.
    event.waitUntil((async()=>{
      try {
        const stale=name=>(/^frwf2-shell-[a-f0-9]{24}$/.test(name)||optionalCache(name))&&
          name!==shellName&&name!==dataName;
        const names=(await caches.keys()).filter(stale),protectedNames=new Set();
        for(const name of names.filter(optionalCache)) {
          if(!(await (await caches.open(name)).keys()).length)continue;
          protectedNames.add(name);
          protectedNames.add(name.replace("frwf2-assets-","frwf2-shell-"));
        }
        if(protectedNames.size&&(await status()).ready)protectedNames.clear();
        for(const name of names)if(!protectedNames.has(name))await caches.delete(name);
      }catch {
        // Unavailable or ambiguous storage must not discard a download or
        // prevent an otherwise valid update from activating online.
      }
    })());
  });

  async function rangeResponse(response,value) {
    const size=Number(response.headers.get(sizeHeader));
    const match=/^bytes=(\d*)-(\d*)$/.exec(value??"");
    if(!match||(!match[1]&&!match[2]))return new Response(null,{status:416,headers:{"Content-Range":"bytes */"+size}});
    let start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
    const end=match[1]?(match[2]?Math.min(Number(match[2]),size-1):size-1):size-1;
    if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start||(!match[1]&&Number(match[2])===0))
      return new Response(null,{status:416,headers:{"Content-Range":"bytes */"+size}});
    const blob=await response.blob(),headers=new Headers(response.headers);
    headers.set("Content-Range",`bytes ${start}-${end}/${size}`);
    headers.set("Content-Length",String(end-start+1));headers.set("Accept-Ranges","bytes");
    return new Response(blob.slice(start,end+1),{status:206,statusText:"Partial Content",headers});
  }

  // A retained cache can satisfy the current inventory, never replace it.
  // Only try this after a failed network request, and re-hash the actual bytes:
  // a stale integrity header alone is not permission to adopt a resource.
  async function recoverIdenticalAsset(entry) {
    const names=await caches.keys();
    for(const name of names) {
      if(name===shellName||name===dataName||
        !/^frwf2-(?:shell|assets)-[a-f0-9]{24}$/.test(name))continue;
      try {
        const response=await (await caches.open(name)).match(assetUrl(entry));
        if(!validCached(response,entry))continue;
        const bytes=await response.arrayBuffer();
        if(bytes.byteLength!==entry.bytes)continue;
        const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
        if("sha256-"+btoa(String.fromCharCode(...digest))!==entry.integrity)continue;
        const headers=new Headers(response.headers);
        headers.delete("Content-Encoding");headers.delete("Content-Range");
        headers.set("Content-Length",String(bytes.byteLength));
        return new Response(bytes,{status:200,statusText:"OK",headers});
      }catch{/* An unavailable or corrupt retained cache cannot authorize reuse. */}
    }
    return null;
  }

  // Ordinary requests may finish after the user has explicitly removed
  // downloads. Serve their verified response, but never resurrect that pack.
  function rememberFetched(entry,response,event,epoch) {
    if(shell.has(entry.url)) {
      event.waitUntil(store(entry,response).catch(()=>{}));return;
    }
    if(epoch!==optionalWriteEpoch||clearOperation)return;
    const write=store(entry,response).catch(()=>{});
    optionalWrites.add(write);
    const settled=write.finally(()=>optionalWrites.delete(write));
    event.waitUntil(settled);
  }

  async function settleOptionalWrites(deadline) {
    if(!optionalWrites.size)return;
    const remaining=deadline-performance.now();
    if(remaining<=0)throw failure("Offline removal paused while storage was busy. Try again.","busy");
    let timer;
    try {
      await Promise.race([Promise.all([...optionalWrites]),new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(failure("Offline removal paused while storage was busy. Try again.","busy")),remaining);
      })]);
    }finally{clearTimeout(timer);}
  }

  async function assetResponse(entry,request,event) {
    const epoch=clearOperation?null:optionalWriteEpoch;
    // Private/restricted storage can fail independently of an otherwise healthy network.
    let response=await cached(entry).catch(()=>null);
    if(!response) {
      try {response=await verifiedFetch(entry);}
      catch(error) {
        response=await recoverIdenticalAsset(entry).catch(()=>null);
        if(!response)throw error;
      }
      // Cache pressure must not prevent an otherwise valid online game resource from loading.
      rememberFetched(entry,response,event,epoch);
    }
    return request.headers.has("Range")?rangeResponse(response,request.headers.get("Range")):response;
  }

  async function offlinePage(error) {
    const version=error?.code==="version";
    const entry=entries.get("/offline.html");
    const response=!version&&entry&&await cached(entry).catch(()=>null);
    if(response)return response;
    // This document must work even when neither game code nor cached help
    // is available. Do not infer connectivity from a failed verified fetch.
    const heading=version?"Game update required":"Game could not load";
    const detail=version?"The game files no longer match this installed version.":"The required game files are not available right now.";
    return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${heading} · FRWF2</title></head><body><main><h1>${heading}</h1><p>${detail}</p><p>Check your connection and try again. If an update is pending, finish play in all FRWF2 windows, close them, then reopen the game. Your saved progress and settings do not need to be deleted.</p><p><a href="/">Return to Match desk</a> <button type="button" onclick="location.reload()">Try again</button></p></main></body></html>`,
      {status:503,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}});
  }

  self.addEventListener("fetch",event=>{
    const request=event.request,url=new URL(request.url);
    if(request.method!=="GET"||url.origin!==self.location.origin||
      url.pathname==="/api"||url.pathname.startsWith("/api/")||
      request.headers.get("Upgrade")?.toLowerCase()==="websocket")return;
    const navigation=request.mode==="navigate";
    const documentUrl=manifest.documents[url.pathname];
    const entry=entries.get(navigation?documentUrl:url.pathname);
    if(entry) {
      event.respondWith(assetResponse(entry,request,event).catch(error=>navigation?offlinePage(error):
        new Response("This game asset is unavailable. Reconnect and check for a game update.",
          {status:503,headers:{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store"}})));
    }else if(navigation)event.respondWith(fetch(request).catch(offlinePage));
    // Unknown scripts/styles/media remain normal network requests; never substitute app HTML.
  });

  function reply(port,payload) {try{port?.postMessage({build:manifest.build,execution,...payload});}catch{}}
  const replyProgress=(download,snapshot)=>download.subscribers.forEach((subscriber,port)=>reply(port,
    {type:"FRWF_PWA_PROGRESS",ok:true,requestId:subscriber.requestId,status:snapshot}));
  const operationKey=(purpose,source,requestId)=>`${purpose}/${source.id}/${requestId}`;
  function remember(key,value={}) {
    finishedOperations.set(key,value);
    if(finishedOperations.size>128)finishedOperations.delete(finishedOperations.keys().next().value);
  }
  const subscribed=(download,source,requestId)=>download&&[...download.subscribers.values()].some(
    subscriber=>subscriber.source.id===source.id&&subscriber.requestId===requestId);

  function cancel(reason="canceled") {
    installController?.abort();
    if(job){job.reason=reason;job.controller.abort();}
  }

  function errorText(error) {
    return error?.name==="QuotaExceededError"?"There is not enough device storage. Saved progress is unchanged; free space and resume.":
      error?.message||"The offline download could not finish. Reconnect and resume.";
  }

  function download(port,source,requestId) {
    if(maintenance||interruptedOperation)throw failure("Wait for the current update or storage operation to finish.","busy");
    const subscriber={source,requestId};
    if(job){job.subscribers.set(port,subscriber);return job.promise;}
    const current={controller:new AbortController(),subscribers:new Map([[port,subscriber]]),reason:null,promise:null};
    job=current;lastReason=null;
    current.promise=(async()=>{
      let problem=null;
      try {
        const snapshot=await status();replyProgress(current,snapshot);
        for(const entry of manifest.assets) {
          if(current.controller.signal.aborted)break;
          if(await cached(entry))continue;
          if(!(await idleClients("download")).safe){current.reason="busy";break;}
          if(current.controller.signal.aborted)break;
          await store(entry,await verifiedFetch(entry,current.controller.signal));
          snapshot.completed++;snapshot.bytes+=entry.bytes;
          replyProgress(current,{...snapshot,ready:false});
        }
      }catch(error) {
        if(!current.controller.signal.aborted){problem=errorText(error);current.reason=error?.code??"download";}
      }finally {
        lastReason=current.reason;job=null;
        let snapshot;
        try {snapshot=await status();}catch {snapshot={ready:false,downloading:false,state:"error"};}
        for(const [target,subscriber] of current.subscribers) {
          if(subscriber.requestId) {
            remember(operationKey("download",subscriber.source,subscriber.requestId));
            post(subscriber.source,{type:"FRWF_PWA_DOWNLOAD_FINISHED",requestId:subscriber.requestId,execution});
          }
          reply(target,{done:true,ok:!problem,requestId:subscriber.requestId,status:snapshot,
            ...(problem?{error:problem}:{}),...(current.reason?{reason:current.reason}:{})});
        }
      }
    })();
    return current.promise;
  }

  async function activate({value=token(),recovery=false}={}) {
    if(activation)return activation;
    if(maintenance||interruptedOperation&&(!recovery||interruptedOperation.token!==value||interruptedOperation.purpose!=="activate"))
      throw failure("Wait for the current storage operation to finish.","busy");
    maintenance="activate";
    const operation=activationOperation=interruptedOperation??{purpose:"activate",token:value,clients:new Map()};
    operation.state="pending";
    activation=(async()=>{
      let vote;
      try {
        if(job)throw failure("Pause the offline download before applying the update.","busy");
        vote=await idleClients("activate",true,value);
        if(!vote.safe)throw failure("Return every FRWF2 window to the Match desk before applying the update. If an older window cannot confirm, close every FRWF2 window, then reopen the app to finish the prepared update.","busy");
        await self.skipWaiting();
        remember("activate-token/"+value,{state:"committed"});
        // Participating pages stay locked until reloaded, so old code cannot request new assets.
        finishOperation(operation,"committed");
      }catch(error) {
        // An unsuccessful retry cannot certify a retired execution's unfinished activation.
        const state=recovery?"interrupted":"finished";
        remember("activate-token/"+value,{state});
        finishOperation(operation,state);throw error;
      }
    })().finally(()=>{activation=null;activationOperation=null;maintenance=null;});
    return activation;
  }

  async function clearOptional(source,{requestId=null,value=token(),recovery=false}={}) {
    if(maintenance||interruptedOperation&&(!recovery||interruptedOperation.token!==value||interruptedOperation.purpose!=="clear"))
      throw failure("Wait for the current update or storage operation to finish.","busy");
    maintenance="clear";optionalWriteEpoch++;
    const operation=clearOperation=interruptedOperation??{purpose:"clear",token:value,clients:new Map()};
    Object.assign(operation,{source,requestId,state:"pending"});
    let vote,completed=false;
    try {
      cancel("cleared");if(job)await job.promise;
      const deadline=performance.now()+clearScheduleBudget;
      vote=await idleClients("clear",true,value);
      if(!vote.safe)throw failure("Return every FRWF2 window to the Match desk before removing downloaded files. If an older window cannot confirm, close every FRWF2 window, then reopen the app to finish the prepared update before retrying removal.","busy");
      // Already-issued cache puts must settle before enumerating and deleting.
      // Slow network verification is deliberately not part of this wait.
      await settleOptionalWrites(deadline);
      const names=(await caches.keys()).filter(optionalCache);
      // Explicit removal frees prior offline packs too, only after every live page is safely idle.
      for(const name of names) {
        // Bound new work; every consenting page holds its barrier until pending deletion settles.
        if(performance.now()>=deadline)
          throw failure("Offline removal paused before its safe time limit. Return to the Match desk and try again.","busy");
        try {await caches.delete(name);}
        finally {removalRevision++;}
      }
      if(recovery)await status();
      lastReason=null;completed=true;
    }finally {
      const state=recovery&&!completed?"interrupted":"finished";
      remember("clear-token/"+value,{requestId,sourceId:source.id,token:value,state});
      finishOperation(operation,state);
      clearOperation=null;maintenance=null;
    }
  }

  async function reconcile(data,source) {
    const {purpose,requestId,token:value}=data;
    const identity={purpose,requestId,token:value};
    if(purpose==="activate") {
      if(!validIdentifier(value))throw failure("The pending activation identifier is invalid.","request");
      if(activationOperation?.token===value)return {...identity,state:"pending"};
      if(activationOperation)return {...identity,state:"unknown"};
      const finished=finishedOperations.get("activate-token/"+value);
      if(finished&&finished.state!=="interrupted")return {...identity,state:finished.state};
      if(finished?.state==="interrupted"||validIdentifier(data.execution)&&data.execution!==execution) {
        await activate({value,recovery:true});return {...identity,state:"committed"};
      }
      return {...identity,state:"unknown"};
    }
    const identified=validIdentifier(requestId)||purpose==="clear"&&validIdentifier(value);
    if(!["clear","download"].includes(purpose)||!identified)
      throw failure("The pending operation identifier is invalid.","request");
    const pending=purpose==="clear"?clearOperation&&(!value||value===clearOperation.token)&&(!requestId||
      requestId===clearOperation.requestId&&source.id===clearOperation.source.id):subscribed(job,source,requestId);
    if(pending)return {...identity,state:"pending"};
    const finished=purpose==="clear"&&value?finishedOperations.get("clear-token/"+value):
      finishedOperations.get(operationKey(purpose,source,requestId));
    const matching=finished&&(!requestId||!value||finished.requestId===requestId&&finished.sourceId===source.id);
    if(matching&&finished.state!=="interrupted")return {...identity,state:"finished"};
    if(matching&&finished.state==="interrupted"||validIdentifier(data.execution)&&data.execution!==execution) {
      // A restarted worker cannot attest the old invocation. Repeat the requested removal
      // under a fresh unanimous vote and await its storage boundary before releasing a page.
      if(purpose==="clear")await clearOptional(source,{requestId,value:value||token(),recovery:true});
      return {...identity,state:"interrupted"};
    }
    return {...identity,state:"unknown"};
  }
  const validIdentifier=value=>typeof value==="string"&&value.length>0&&value.length<=160;

  function trustedSource(source) {
    if(!source?.id||!source.url)return false;
    try {const url=new URL(source.url);return url.origin===self.location.origin&&url.href.startsWith(self.registration.scope);}
    catch{return false;}
  }

  self.addEventListener("message",event=>{
    const type=event.data?.type,port=event.ports?.[0];
    if(!trustedSource(event.source)||typeof type!=="string"||!type.startsWith("FRWF_PWA_"))return;
    const requestId=validIdentifier(event.data.requestId)?event.data.requestId:null;
    // Legacy play-entry cancellation remains supported; identified cancellation cannot stop a newer job.
    let canceledJob=null;
    if(type==="FRWF_PWA_CANCEL"&&(event.data.requestId===undefined||requestId!==null&&
      (!event.data.execution||event.data.execution===execution)&&subscribed(job,event.source,requestId))) {
      canceledJob=job;cancel("canceled");
    }
    if(!port)return;
    event.waitUntil((async()=>{
      try {
        if(type==="FRWF_PWA_STATUS"&&event.data.admission===true) {
          reply(port,{ok:true,admission:await admit(event.source,event.data)});return;
        }
        if(["FRWF_PWA_CLEAR","FRWF_PWA_DOWNLOAD","FRWF_PWA_CANCEL"].includes(type)&&event.data.requestId!==undefined&&requestId===null)
          throw failure("The offline operation request identifier is invalid.","request");
        let operation;
        try {
          if(event.data.build&&event.data.build!==manifest.build)throw failure("The requested game version is no longer current.","version");
          if(type==="FRWF_PWA_DOWNLOAD"){await download(port,event.source,requestId);return;}
          if(type==="FRWF_PWA_ACTIVATE")await activate();
          else if(type==="FRWF_PWA_CLEAR"){
            reply(port,{type:"FRWF_PWA_PROGRESS",requestId,clientId:event.source.id});
            await clearOptional(event.source,{requestId});
          }else if(type==="FRWF_PWA_RECOVER")operation=await reconcile(event.data,event.source);
          else if(type==="FRWF_PWA_CANCEL"){
            if(canceledJob)await canceledJob.promise;
            if(requestId)operation=await reconcile({...event.data,purpose:"download"},event.source);
          }
          else if(type!=="FRWF_PWA_STATUS"&&type!=="FRWF_PWA_CANCEL")throw failure("Unknown PWA request.");
        }finally {
          // This reaches a timed-out caller before any potentially slow cache-status scan.
          if(type==="FRWF_PWA_CLEAR"&&requestId!==null){
            remember(operationKey("clear",event.source,requestId));
            post(event.source,{type:"FRWF_PWA_CLEAR_FINISHED",requestId,execution,clientId:event.source.id});
          }
        }
        reply(port,{done:true,ok:true,clientId:event.source.id,...(operation?{operation}:{}),status:await status()});
      }catch(error) {
        let snapshot;try{snapshot=await status();}catch{snapshot={ready:false,downloading:false,state:"error"};}
        reply(port,{done:true,ok:false,clientId:event.source.id,error:errorText(error),status:snapshot});
      }
    })());
  });
})();
