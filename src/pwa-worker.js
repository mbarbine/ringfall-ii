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
  let job=null,lastReason=null,activation=null,maintenance=null,installController=null;

  function failure(message,code="unavailable") {
    const error=new Error(message);error.code=code;return error;
  }
  const cacheName=entry=>shell.has(entry.url)?shellName:dataName;
  const assetUrl=entry=>new URL(entry.url,self.location.origin).href;
  const validCached=(response,entry)=>response?.status===200&&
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
    const cache=await caches.open(cacheName(entry));
    await cache.put(assetUrl(entry),response.clone());
  }

  async function status() {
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
    const ready=completed===manifest.assets.length;
    return {ready,completed,total:manifest.assets.length,bytes,totalBytes:manifest.totalBytes,
      shellReady:shellCompleted===shell.size,shellBytes:manifest.shellBytes,
      downloading:!!job,state:job?"downloading":ready?"ready":lastReason?"paused":"partial",
      reason:lastReason};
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

  function askIdle(client,value,purpose,lock) {
    return new Promise(resolve=>{
      const channel=new MessageChannel();let settled=false;
      const finish=safe=>{
        if(settled)return;settled=true;clearTimeout(timer);
        channel.port1.close();channel.port2.close();resolve(safe);
      };
      const timer=setTimeout(()=>finish(false),idleTimeout);
      channel.port1.onmessage=event=>finish(event.data?.safe===true&&event.data?.token===value);
      channel.port1.onmessageerror=()=>finish(false);
      try {client.postMessage({type:"FRWF_PWA_IDLE_QUERY",token:value,purpose,lock},[channel.port2]);}
      catch {finish(false);}
    });
  }

  async function idleClients(purpose,lock=false) {
    const clients=await windows(),value=token(),began=Date.now();
    const votes=await Promise.all(clients.map(client=>askIdle(client,value,purpose,lock)));
    // A newly opened or navigating window did not consent to this update transaction.
    const current=await windows();
    const ids=clients.map(client=>client.id).sort().join("\n");
    const same=ids===current.map(client=>client.id).sort().join("\n");
    const safe=votes.every(Boolean)&&same&&Date.now()-began<idleTimeout+1000;
    if(!safe&&lock)broadcast(clients,{type:"FRWF_PWA_UPDATE_RELEASE",token:value});
    return {safe,clients,token:value};
  }

  async function install() {
    installController=new AbortController();
    try {
      for(const url of manifest.shell) {
        // Existing active games keep their bandwidth if play starts during update preparation.
        if(self.registration.active&&!(await idleClients("install")).safe)
          throw failure("Finish play before preparing this update.","busy");
        if(installController.signal.aborted)throw new DOMException("Offline setup paused for play.","AbortError");
        const entry=entries.get(url);
        if(!(await cached(entry)))await store(entry,await verifiedFetch(entry,installController.signal));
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
    // Previous build caches may still belong to a window. Clear only via an explicit user action.
    event.waitUntil(Promise.resolve());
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

  async function assetResponse(entry,request,event) {
    // Private/restricted storage can fail independently of an otherwise healthy network.
    let response=await cached(entry).catch(()=>null);
    if(!response) {
      response=await verifiedFetch(entry);
      // Cache pressure must not prevent an otherwise valid online game resource from loading.
      event.waitUntil(store(entry,response).catch(()=>{}));
    }
    return request.headers.has("Range")?rangeResponse(response,request.headers.get("Range")):response;
  }

  async function offlinePage() {
    const entry=entries.get("/offline.html"),response=entry&&await cached(entry).catch(()=>null);
    return response??new Response("FRWF2 is offline. Reconnect to prepare this game.",
      {status:503,headers:{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store"}});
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
      event.respondWith(assetResponse(entry,request,event).catch(()=>navigation?offlinePage():
        new Response("This game asset is unavailable. Reconnect and check for a game update.",
          {status:503,headers:{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store"}})));
    }else if(navigation)event.respondWith(fetch(request).catch(offlinePage));
    // Unknown scripts/styles/media remain normal network requests; never substitute app HTML.
  });

  function reply(port,payload) {try{port?.postMessage({build:manifest.build,...payload});}catch{}}
  const replyProgress=(download,snapshot)=>download.ports.forEach(port=>reply(port,
    {type:"FRWF_PWA_PROGRESS",ok:true,status:snapshot}));

  function cancel(reason="canceled") {
    installController?.abort();
    if(job){job.reason=reason;job.controller.abort();}
  }

  function errorText(error) {
    return error?.name==="QuotaExceededError"?"There is not enough device storage. Saved progress is unchanged; free space and resume.":
      error?.message||"The offline download could not finish. Reconnect and resume.";
  }

  function download(port) {
    if(maintenance)throw failure("Wait for the current update or storage operation to finish.","busy");
    if(job){job.ports.add(port);return job.promise;}
    const current={controller:new AbortController(),ports:new Set([port]),reason:null,promise:null};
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
        for(const target of current.ports)reply(target,{done:true,ok:!problem,status:snapshot,
          ...(problem?{error:problem}:{}),...(current.reason?{reason:current.reason}:{})});
      }
    })();
    return current.promise;
  }

  async function activate() {
    if(activation)return activation;
    if(maintenance)throw failure("Wait for the current storage operation to finish.","busy");
    maintenance="activate";
    activation=(async()=>{
      if(job)throw failure("Pause the offline download before applying the update.","busy");
      const vote=await idleClients("activate",true);
      if(!vote.safe)throw failure("Return every FRWF2 window to the Match desk before applying the update.","busy");
      try {
        await self.skipWaiting();
        // Participating pages stay locked until reloaded, so old code cannot request new assets.
        broadcast(vote.clients,{type:"FRWF_PWA_UPDATE_COMMIT",token:vote.token,build:manifest.build});
      }catch(error) {
        broadcast(vote.clients,{type:"FRWF_PWA_UPDATE_RELEASE",token:vote.token});throw error;
      }
    })().finally(()=>{activation=null;maintenance=null;});
    return activation;
  }

  async function clearOptional() {
    if(maintenance)throw failure("Wait for the current update or storage operation to finish.","busy");
    maintenance="clear";
    let vote;
    try {
      cancel("cleared");if(job)await job.promise;
      const names=(await caches.keys()).filter(name=>/^frwf2-assets-[a-f0-9]{24}$/.test(name));
      const deadline=performance.now()+clearScheduleBudget;
      vote=await idleClients("clear",true);
      if(!vote.safe)throw failure("Return every FRWF2 window to the Match desk before removing downloaded files.","busy");
      // Explicit removal frees prior offline packs too, only after every live page is safely idle.
      for(const name of names) {
        // Stop scheduling work within the page lease; an already pending deletion cannot be canceled.
        if(performance.now()>=deadline)
          throw failure("Offline removal paused before its safe time limit. Return to the Match desk and try again.","busy");
        await caches.delete(name);
      }
      lastReason=null;
    }finally {
      if(vote)broadcast(vote.clients,{type:"FRWF_PWA_UPDATE_RELEASE",token:vote.token});
      maintenance=null;
    }
  }

  function trustedSource(source) {
    if(!source?.id||!source.url)return false;
    try {const url=new URL(source.url);return url.origin===self.location.origin&&url.href.startsWith(self.registration.scope);}
    catch{return false;}
  }

  self.addEventListener("message",event=>{
    const type=event.data?.type,port=event.ports?.[0];
    if(!trustedSource(event.source)||typeof type!=="string"||!type.startsWith("FRWF_PWA_"))return;
    if(type==="FRWF_PWA_CANCEL")cancel("canceled");
    if(!port)return;
    event.waitUntil((async()=>{
      const requestId=type==="FRWF_PWA_CLEAR"&&typeof event.data.requestId==="string"&&
        event.data.requestId.length>0&&event.data.requestId.length<=160?event.data.requestId:null;
      try {
        if(type==="FRWF_PWA_CLEAR"&&event.data.requestId!==undefined&&requestId===null)
          throw failure("The offline removal request identifier is invalid.","request");
        try {
          if(event.data.build&&event.data.build!==manifest.build)throw failure("The requested game version is no longer current.","version");
          if(type==="FRWF_PWA_DOWNLOAD"){await download(port);return;}
          if(type==="FRWF_PWA_ACTIVATE")await activate();
          else if(type==="FRWF_PWA_CLEAR")await clearOptional();
          else if(type!=="FRWF_PWA_STATUS"&&type!=="FRWF_PWA_CANCEL")throw failure("Unknown PWA request.");
        }finally {
          // This reaches a timed-out caller before any potentially slow cache-status scan.
          if(requestId!==null)post(event.source,{type:"FRWF_PWA_CLEAR_FINISHED",requestId});
        }
        reply(port,{done:true,ok:true,status:await status()});
      }catch(error) {
        let snapshot;try{snapshot=await status();}catch{snapshot={ready:false,downloading:false,state:"error"};}
        reply(port,{done:true,ok:false,error:errorText(error),status:snapshot});
      }
    })());
  });
})();
