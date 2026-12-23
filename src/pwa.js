// src/pwa.js
// Keep installation, offline storage and app lifecycle outside the combat loop.
const idleTimeout=10_000;
const downloadTimeout=45_000;
const safeRootPaths=new Set(["/","/index.html"]);
const launchKeys=new Set(["quick","gym","room","film","wild","mode","drill","format","tick","angle","t","view","rate","source","seed"]);

export function safeLaunchURL(value,origin) {
  try {
    if(typeof value!=="string"||value.length>2048)return null;
    const url=new URL(value,origin);
    if(url.origin!==origin||!safeRootPaths.has(url.pathname)||url.username||url.password)return null;
    if([...url.searchParams.keys()].some(key=>!launchKeys.has(key)))return null;
    if([...url.searchParams.values()].some(value=>value.length>120||/[\u0000-\u001f]/.test(value)))return null;
    if(url.searchParams.has("room")&&!/^[0-9a-f-]{36}$/.test(url.searchParams.get("room")))return null;
    url.hash="";
    return url.href;
  } catch { return null; }
}

export function installGuidance(navigator={}) {
  const agent=String(navigator.userAgent??"");
  const platform=String(navigator.platform??"");
  const ios=/iPhone|iPad|iPod/.test(agent)||(/Mac/.test(platform)&&navigator.maxTouchPoints>1);
  if(ios)return "On iPhone or iPad, open the browser’s Share menu, choose Add to Home Screen, keep Open as Web App enabled when offered, then choose Add.";
  if(/Mac/.test(platform)&&/Safari/.test(agent)&&!/Chrome|Chromium|Edg|OPR/.test(agent))
    return "In Safari on Mac, choose File → Add to Dock when available. Other browsers offer Install app or an app icon in their address bar.";
  return "Use your browser’s Install app, Add to Home Screen or web-app button when available. Browser and operating-system support varies; FRWF2 also works in this tab.";
}

export const formatStorage=bytes=>Number.isFinite(bytes)&&bytes>=0
  ?bytes>=1024**3?`${(bytes/1024**3).toFixed(1)} GiB`:`${(bytes/1024**2).toFixed(1)} MiB`:"Size unavailable";

function workerStatus(value) {
  if(!value||typeof value!=="object")return null;
  const integer=name=>Number.isSafeInteger(value[name])&&value[name]>=0?value[name]:0;
  const total=integer("total"),completed=Math.min(integer("completed"),total);
  const totalBytes=integer("totalBytes"),bytes=Math.min(integer("bytes"),totalBytes);
  return {ready:value.ready===true&&total>0&&completed===total,
    completed,total,bytes,totalBytes,downloading:value.downloading===true,canceled:value.canceled===true,
    shellReady:value.shellReady===true,shellBytes:integer("shellBytes"),
    state:["partial","downloading","paused","ready"].includes(value.state)?value.state:"partial",
    reason:typeof value.reason==="string"?value.reason:null};
}

function defaultState(env,production) {
  const nav=env.navigator??{},win=env.window??env;
  const secure=win.isSecureContext===true;
  return {
    supported:production&&secure&&!!nav.serviceWorker&&typeof env.MessageChannel==="function",
    production,registered:false,installed:false,online:nav.onLine!==false,
    registration:"pending",install:"idle",installMessage:"",message:"",error:"",
    update:"none",updateLocked:false,offline:null,build:null,pendingLaunch:null,
    storage:null,persistent:null,wakeEnabled:false,wakeActive:false,wakeMessage:"",
    capabilities:{modernInstall:typeof nav.install==="function",legacyInstall:false,
      storage:typeof nav.storage?.estimate==="function",persistentStorage:typeof nav.storage?.persist==="function",
      wakeLock:typeof nav.wakeLock?.request==="function",share:typeof nav.share==="function",
      launchQueue:typeof win.launchQueue?.setConsumer==="function"},
  };
}

export function createPwaController({
  env=globalThis,production=false,isIdle=()=>true,isPlaying=()=>false,
  onLaunch=()=>{},onUpdateLock=()=>{},onState=()=>{},
}={}) {
  const win=env.window??env,doc=env.document,nav=env.navigator??{};
  const state=defaultState(env,production);
  const timers={set:env.setTimeout?.bind(env)??setTimeout,clear:env.clearTimeout?.bind(env)??clearTimeout};
  const cleanups=[],pendingRequests=new Set();
  let disposed=false,registration=null,registrationTask=null,registering=null,updateCheck=null,installedHere=false;
  let deferredInstall=null,nativeInstallFailed=false,downloadTask=null,maintenance=null,canceledInstaller=null;
  let pendingClear=null,clearSequence=0;
  let lease=null,leaseTimer=null,committed=false,wakeSentinel=null,wakePending=null,wakeGeneration=0;
  const visible=()=>!doc?.hidden;
  const safeIdle=()=>!disposed&&isIdle()&&visible()&&!committed;
  const reloadReady=()=>!disposed&&state.update==="reload"&&!lease&&!maintenance&&isIdle()&&visible();
  const snapshot=()=>JSON.parse(JSON.stringify({...state,updateLocked:!!lease||committed,busy:!!maintenance,reloadReady:reloadReady()}));
  const notify=()=>{if(!disposed)onState(snapshot());};
  const listen=(target,type,listener)=>{
    target?.addEventListener?.(type,listener);
    cleanups.push(()=>target?.removeEventListener?.(type,listener));
  };
  const setError=message=>{state.error=message;notify();};
  const readInstalled=()=>{
    state.installed=installedHere||nav.standalone===true||["standalone","minimal-ui","window-controls-overlay"].some(
      mode=>win.matchMedia?.(`(display-mode: ${mode})`).matches===true);
  };
  readInstalled();

  function releaseLease(token) {
    if(!lease||token&&token!==lease.token)return;
    timers.clear(leaseTimer);leaseTimer=null;lease=null;
    onUpdateLock(committed);notify();
  }
  function acquireLease(token,purpose) {
    if(lease&&lease.token!==token)return false;
    if(!lease) {
      lease={token,purpose};
      onUpdateLock(true);
      // The worker's query expires much earlier; a lost message cannot strand a tab.
      leaseTimer=timers.set(()=>releaseLease(token),idleTimeout);
    }
    return true;
  }
  const trustedWorker=source=>!!source&&(source===pendingClear?.worker||source===nav.serviceWorker?.controller||
    [registration?.active,registration?.waiting,registration?.installing].includes(source));

  function workerMessage(event) {
    const data=event.data??{};
    if(!trustedWorker(event.source))return;
    if(data.type==="FRWF_PWA_CLEAR_FINISHED"&&pendingClear?.worker===event.source&&pendingClear.requestId===data.requestId) {
      pendingClear.finished=true;
      if(pendingClear.timedOut){pendingClear=null;maintenance=null;
        state.error="";state.message="Offline storage finished responding. Check the download status before playing offline.";
        void status();}
      notify();
    } else if(data.type==="FRWF_PWA_IDLE_QUERY") {
      const validToken=typeof data.token==="string"&&data.token.length>0&&data.token.length<160;
      const pendingNavigation=!!state.pendingLaunch&&data.purpose==="activate";
      const activeDownload=data.purpose==="activate"&&!!(downloadTask||state.offline?.downloading);
      // Old and waiting workers have separate queues; client votes serialize their maintenance.
      const ownMaintenance=maintenance===data.purpose&&event.source===(maintenance==="activate"?registration?.waiting:activeWorker());
      const conflictingMaintenance=!!maintenance&&!ownMaintenance;
      let safe=validToken&&!disposed&&isIdle()&&!committed&&!pendingNavigation&&!activeDownload&&!conflictingMaintenance&&(!lease||lease.token===data.token);
      if(safe&&data.lock===true)safe=acquireLease(data.token,data.purpose);
      event.ports?.[0]?.postMessage({safe,token:data.token});
      event.ports?.[0]?.close?.();
    } else if(data.type==="FRWF_PWA_UPDATE_RELEASE") {
      releaseLease(data.token);
    } else if(data.type==="FRWF_PWA_UPDATE_COMMIT"&&lease?.token===data.token) {
      committed=true;state.update="reload";
      state.message="The update is ready. Reload FRWF2 before starting another session.";
      releaseLease(data.token);notify();
    }
  }

  function request(worker,type,{progress,timeout=idleTimeout,requestId}={}) {
    if(disposed||!worker)return Promise.reject(Error("The offline worker is not ready yet."));
    return new Promise((resolve,reject)=>{
      const channel=new env.MessageChannel();
      let timer,done=false;
      const settle=(error,value)=>{
        if(done)return;done=true;timers.clear(timer);
        channel.port1.close?.();channel.port2.close?.();pendingRequests.delete(cancel);
        error?reject(error):resolve(value);
      };
      const cancel=()=>settle(Error("The page closed before the worker replied."));
      const arm=()=>{timers.clear(timer);timer=timers.set(()=>settle(Object.assign(Error("The offline worker did not respond. Try again from the match desk."),{code:"worker-timeout"})),timeout);};
      pendingRequests.add(cancel);
      channel.port1.onmessage=event=>{
        const value=event.data;
        if(!value||typeof value!=="object")return;
        if(value.type==="FRWF_PWA_PROGRESS"&&!value.done){progress?.(value);arm();return;}
        settle(null,value);
      };
      channel.port1.onmessageerror=()=>settle(Error("The offline worker returned an unreadable response."));
      channel.port1.start?.();arm();
      try { worker.postMessage({type,...(requestId?{requestId}:{})},[channel.port2]); }
      catch(error){settle(Object.assign(error,{code:"worker-send"}));}
    });
  }
  function receive(value) {
    if(disposed)return;
    const status=workerStatus(value?.status);
    if(status)state.offline=status;
    if(typeof value?.build==="string")state.build=value.build;
    if(value?.ok===false)state.error=String(value.error||"The offline operation could not finish.");
    notify();
  }
  const activeWorker=()=>nav.serviceWorker?.controller??registration?.active;

  function cancelInstalling() {
    const worker=registration?.installing;
    if(!worker||worker===canceledInstaller)return;
    canceledInstaller=worker;
    // Installation may be retired as it receives this request; its error is expected.
    void request(worker,"FRWF_PWA_CANCEL").catch(()=>{});
  }

  async function status() {
    if(!safeIdle()||!activeWorker())return snapshot();
    try { receive(await request(activeWorker(),"FRWF_PWA_STATUS")); }
    catch(error){if(!disposed)setError(error.message);}
    return snapshot();
  }

  function watchRegistration(value) {
    registration=value;state.registered=true;state.registration="ready";
    if(value.waiting)state.update="available";
    const watchInstalling=()=>{
      if(registration!==value)return;
      const worker=value.installing;
      if(!worker)return;
      const changed=()=>{
        if(disposed||registration!==value)return;
        if(worker.state==="installed"&&value.waiting)state.update="available";
        if(worker.state==="activated"){
          if(!value.waiting&&state.update!=="reload")state.update="none";
          void status();
        }
        if(worker.state==="redundant"&&!value.active){
          registration=null;state.registered=false;state.update="none";state.registration="error";
          state.error="Offline setup did not finish. Return to the match desk and choose Retry offline setup.";
        }
        notify();
      };
      listen(worker,"statechange",changed);changed();
      if(!safeIdle())cancelInstalling();
    };
    listen(value,"updatefound",watchInstalling);watchInstalling();
    notify();void status();
  }
  function scheduleRegistration() {
    if(!state.supported||disposed||registration||registering||registrationTask||!safeIdle())return;
    const run=()=>{
      registrationTask=null;
      if(!safeIdle()||registration||registering)return;
      state.registration="registering";notify();
      registering=nav.serviceWorker.register("/sw.js",{scope:"/",updateViaCache:"none"})
        .then(value=>{if(!disposed)watchRegistration(value);})
        .catch(error=>{if(!disposed){state.registration="error";setError(`Offline setup failed: ${error.message}`);}})
        .finally(()=>{registering=null;});
    };
    registrationTask=timers.set(run,1000);
  }

  async function cancelDownload() {
    if(!activeWorker())return;
    try {receive(await request(activeWorker(),"FRWF_PWA_CANCEL"));}
    catch(error){if(!disposed)setError(error.message);}
  }
  async function download() {
    if(downloadTask)return downloadTask;
    if(!safeIdle()||lease||maintenance){setError("Return to the match desk before downloading the offline game.");return;}
    if(!activeWorker()){setError("Offline setup is still preparing. Try again when it is ready.");scheduleRegistration();return;}
    if(nav.onLine===false){setError("Reconnect to download the remaining game files.");return;}
    maintenance="download";state.error="";state.message="Downloading original game files. Keep this page open; starting a session pauses the download.";notify();
    downloadTask=request(activeWorker(),"FRWF_PWA_DOWNLOAD",{progress:receive,timeout:downloadTimeout})
      .then(value=>{
        receive(value);
        if(!disposed)state.message=value.ok===false?"":state.offline?.ready
          ?"Offline game ready. Online rooms, rankings and shared services still need a connection."
          :"Download paused. Return here to download the remaining files.";
      })
      .catch(error=>{if(!disposed){state.error=error.message;if(state.offline)state.offline.downloading=false;}})
      .finally(()=>{downloadTask=null;maintenance=null;notify();});
    return downloadTask;
  }
  async function clearOffline() {
    if(!safeIdle()||lease||maintenance){setError("Return to the match desk before removing the offline download.");return;}
    if(!activeWorker())return;
    const operation={worker:activeWorker(),requestId:`clear-${Date.now()}-${++clearSequence}`,finished:false,timedOut:false};
    pendingClear=operation;
    maintenance="clear";state.error="";notify();
    try {
      const value=await request(operation.worker,"FRWF_PWA_CLEAR",{requestId:operation.requestId});operation.finished=true;receive(value);
      if(value.ok!==false)state.message="The optional offline download was removed. Saved progress and settings remain on this device.";
    } catch(error){
      if(error.code==="worker-send")operation.finished=true;
      if(!operation.finished)operation.timedOut=true;
      if(!disposed)state.error=operation.finished?error.message:"Offline storage has not confirmed completion. Keep this window open; new sessions and updates will remain paused until it responds.";
    } finally{
      if(operation.finished){if(pendingClear===operation)pendingClear=null;maintenance=null;}
      notify();
    }
  }
  async function checkUpdate() {
    if(!safeIdle()||lease||maintenance||updateCheck)return;
    if(!registration) {
      state.error="";state.message="Preparing offline setup…";scheduleRegistration();notify();return;
    }
    state.error="";state.message="Checking for updates…";notify();
    updateCheck=registration.update().then(()=>{
      if(!disposed){if(registration.waiting)state.update="available";
        state.message=registration.waiting?"An update is ready. Finish all open sessions before updating.":"Update check finished. A new build will appear here when it is ready.";}
    }).catch(error=>{if(!disposed)state.error=`The update check failed: ${error.message}`;})
      .finally(()=>{updateCheck=null;notify();});
    return updateCheck;
  }
  async function activateUpdate() {
    if(!safeIdle()||lease||maintenance){setError("Finish the current session before updating FRWF2.");return;}
    if(!registration?.waiting){state.message="No waiting update is available.";notify();return;}
    maintenance="activate";state.error="";notify();
    try {
      const value=await request(registration.waiting,"FRWF_PWA_ACTIVATE");
      if(value.ok===false){state.error=String(value.error||"Another FRWF2 window is still playing. Finish every open session, then try again.");}
      else {committed=true;state.update="reload";state.message="The update is ready. Reload FRWF2 before starting another session.";onUpdateLock(true);}
    } catch(error){if(!disposed)state.error=error.message;}
    finally{maintenance=null;notify();}
  }
  function reload() {
    if(!reloadReady())return;
    win.location?.reload();
  }

  async function install() {
    if(disposed||state.install==="prompting"||state.installed)return;
    state.install="prompting";state.installMessage="";notify();
    try {
      if(typeof nav.install==="function"&&!nativeInstallFailed) {
        await nav.install();
        state.install="requested";
        state.installMessage="The install request finished. Use your device’s app launcher when FRWF2 is available.";
      } else if(deferredInstall) {
        const prompt=deferredInstall;deferredInstall=null;state.capabilities.legacyInstall=false;
        await prompt.prompt();
        const choice=await prompt.userChoice;
        state.install=choice?.outcome==="accepted"?"requested":"dismissed";
        state.installMessage=choice?.outcome==="accepted"?"Installation requested. Your browser will finish setting up FRWF2.":"Installation was canceled. You can install later from this page or your browser menu.";
      } else {
        state.install="guidance";state.installMessage=installGuidance(nav);
      }
    } catch(error) {
      if(error?.name==="AbortError") {
        state.install="dismissed";state.installMessage="Installation was canceled. You can try again when you are ready.";
      } else {
        nativeInstallFailed=true;
        state.install="guidance";
        state.installMessage=`The browser could not complete that install request. ${installGuidance(nav)}`;
      }
    } finally {readInstalled();notify();}
  }

  async function storageInfo({persist=false}={}) {
    state.error="";
    try {
      // Persist is requested first so its user activation has not crossed another await.
      if(persist&&typeof nav.storage?.persist==="function")state.persistent=await nav.storage.persist();
      else if(typeof nav.storage?.persisted==="function")state.persistent=await nav.storage.persisted();
      if(typeof nav.storage?.estimate==="function") {
        const estimate=await nav.storage.estimate();
        state.storage={usage:Number.isFinite(estimate.usage)?estimate.usage:null,
          quota:Number.isFinite(estimate.quota)?estimate.quota:null};
      }
      if(persist)state.message=state.persistent===true?"The browser granted persistent storage for this device. You can still remove site data in browser settings."
        :"Persistent storage was not granted. Your browser may remove downloaded files when device space is low.";
    } catch(error){if(!disposed)state.error=`Storage information is unavailable: ${error.message}`;}
    notify();return snapshot();
  }

  async function share() {
    const url=new URL("/",win.location?.href??"https://frwf2.ja1.io/").href;
    state.error="";
    try {
      if(typeof nav.share==="function") {
        await nav.share({title:"FRWF · Ringfall II",text:"Get in the ring with the Front Royal Wrestling Federation.",url});
        state.message="Share sheet closed.";
      } else if(typeof nav.clipboard?.writeText==="function") {
        await nav.clipboard.writeText(url);state.message="FRWF2 link copied.";
      } else state.message=`Share this link: ${url}`;
    } catch(error) {
      if(error?.name!=="AbortError")state.error="The browser could not share this link. Copy the page address to share FRWF2.";
    }
    notify();
  }

  const wakeWanted=()=>state.wakeEnabled&&!disposed&&visible()&&isPlaying();
  async function releaseWake() {
    wakeGeneration++;
    const sentinel=wakeSentinel;wakeSentinel=null;state.wakeActive=false;
    if(sentinel)try{await sentinel.release();}catch{/* Browser may already have released it. */}
  }
  function refreshWake() {
    if(!wakeWanted()){if(wakeSentinel||wakePending)void releaseWake();return;}
    if(wakeSentinel||wakePending||!state.capabilities.wakeLock)return;
    const generation=++wakeGeneration;
    wakePending=Promise.resolve().then(()=>nav.wakeLock.request("screen")).then(async sentinel=>{
      if(disposed||generation!==wakeGeneration||!wakeWanted()){try{await sentinel.release();}catch{}return;}
      wakeSentinel=sentinel;state.wakeActive=true;state.wakeMessage="Keeping the screen awake during this session.";
      sentinel.addEventListener?.("release",()=>{
        if(wakeSentinel!==sentinel)return;
        wakeSentinel=null;state.wakeActive=false;state.wakeMessage="The browser released the screen wake lock.";notify();
      },{once:true});
      notify();
    }).catch(()=>{
      if(!disposed){state.wakeActive=false;state.wakeMessage="The browser could not keep the screen awake. Device power settings still apply.";notify();}
    }).finally(()=>{
      wakePending=null;
      if(generation!==wakeGeneration&&wakeWanted()&&!wakeSentinel)refreshWake();
    });
  }
  function setWakeEnabled(enabled) {
    state.wakeEnabled=enabled===true&&state.capabilities.wakeLock;
    state.wakeMessage=state.wakeEnabled?"The screen will stay awake during visible play when the browser allows it.":"";
    refreshWake();notify();
  }
  function acceptLaunch(params) {
    if(disposed)return;
    const origin=win.location?.origin;
    const url=origin&&safeLaunchURL(params?.targetURL,origin);
    if(!url)return;
    // A focus-existing launch must never replace an ongoing match or its saved state.
    if(!safeIdle()||lease||maintenance){state.pendingLaunch=url;state.message="A new FRWF2 link is waiting. Return to the match desk to open it.";notify();return;}
    if(url===win.location?.href)return;
    onLaunch(url);
  }
  function openPendingLaunch() {
    if(!safeIdle()||lease||maintenance||!state.pendingLaunch)return;
    const url=state.pendingLaunch;state.pendingLaunch=null;notify();onLaunch(url);
  }
  function dismissPendingLaunch(){state.pendingLaunch=null;notify();}

  function refresh() {
    if(disposed)return;
    state.online=nav.onLine!==false;readInstalled();
    if(!safeIdle()) {
      if(registrationTask){timers.clear(registrationTask);registrationTask=null;}
      if(downloadTask||state.offline?.downloading)void cancelDownload();
      cancelInstalling();
    } else scheduleRegistration();
    refreshWake();notify();
  }
  listen(win,"beforeinstallprompt",event=>{
    event.preventDefault();deferredInstall=event;state.capabilities.legacyInstall=true;notify();
  });
  listen(win,"appinstalled",()=>{
    deferredInstall=null;installedHere=true;state.installed=true;state.install="installed";state.capabilities.legacyInstall=false;
    state.installMessage="FRWF2 is installed. Open it from your device’s app launcher.";notify();
  });
  listen(win,"online",refresh);listen(win,"offline",refresh);
  listen(doc,"visibilitychange",refresh);
  listen(nav.windowControlsOverlay,"geometrychange",()=>{
    if(typeof env.Event==="function")win.dispatchEvent?.(new env.Event("resize"));
  });
  listen(win,"pagehide",()=>{void releaseWake();if(downloadTask)void cancelDownload();cancelInstalling();});
  listen(nav.serviceWorker,"message",workerMessage);
  listen(nav.serviceWorker,"controllerchange",()=>{
    // Controller changes are observations, never implicit permission to reload a match.
    if(registration&&state.registered&&state.build){committed=true;state.update="reload";
      state.message="FRWF2 has a new offline version. Reload from the match desk to use it.";onUpdateLock(true);}
    notify();
  });
  for(const mode of ["standalone","minimal-ui","window-controls-overlay"])
    listen(win.matchMedia?.(`(display-mode: ${mode})`),"change",()=>{readInstalled();notify();});
  if(state.capabilities.launchQueue)win.launchQueue.setConsumer(acceptLaunch);
  if(!state.supported) {
    state.registration="unsupported";
    state.message=production?"Offline installation needs a secure connection and a browser with service-worker support. You can keep playing in this tab.":"Offline downloads are available in the production build.";
  }
  if(state.supported&&typeof nav.serviceWorker.getRegistration==="function") {
    // Reading an existing registration lets busy deep links answer updates without starting a download.
    void Promise.resolve().then(()=>nav.serviceWorker.getRegistration("/")).then(value=>{
      if(value&&!disposed&&!registration&&!registering)watchRegistration(value);
    }).catch(()=>{/* Explicit idle setup retains the normal retry path. */});
  }
  refresh();
  return {
    refresh,snapshot,status,install,download,cancelDownload,clearOffline,checkUpdate,activateUpdate,reload,
    storageInfo,share,setWakeEnabled,openPendingLaunch,dismissPendingLaunch,
    canNavigate:()=>!disposed&&!lease&&!committed&&!(pendingClear&&!pendingClear.finished),
    dispose(){
      if(disposed)return;disposed=true;
      timers.clear(registrationTask);timers.clear(leaseTimer);
      for(const cleanup of cleanups)cleanup();
      for(const cancel of [...pendingRequests])cancel();
      void releaseWake();
      if(state.capabilities.launchQueue)win.launchQueue.setConsumer(()=>{});
      onUpdateLock(false);
    },
  };
}

const appMarkup=`
  <div class="pwa-heading"><div><p class="eyebrow">FRWF2 ON YOUR DEVICE</p><h2 id="pwa-heading">Install &amp; play offline</h2></div><span data-pwa-installed hidden>Installed</span></div>
  <p>Keep the original game on this device for offline local play. Online rooms, rankings, shared wrestlers and the live show need a connection.</p>
  <div class="pwa-actions"><button type="button" data-pwa-install>Install FRWF2</button><button type="button" data-pwa-share>Share game</button></div>
  <p class="pwa-note" data-pwa-install-message></p>
  <div class="pwa-offline"><strong data-pwa-offline-label>Preparing offline support…</strong><p class="pwa-note" data-pwa-size></p>
    <progress data-pwa-progress max="1" value="0" aria-label="Offline game download" hidden></progress>
    <div class="pwa-actions"><button type="button" data-pwa-download>Download offline game</button><button type="button" data-pwa-cancel hidden>Pause download</button><button type="button" data-pwa-clear>Remove offline download</button></div>
  </div>
  <div class="pwa-options"><button type="button" data-pwa-storage>Check device storage</button><button type="button" data-pwa-persist>Keep downloads on this device</button>
    <label data-pwa-wake-label><input type="checkbox" data-pwa-wake> Keep screen awake while playing</label></div>
  <p class="pwa-note" data-pwa-storage-message></p><p class="pwa-note" data-pwa-wake-message></p>
  <div class="pwa-actions"><button type="button" data-pwa-check>Check for updates</button><button type="button" data-pwa-update hidden>Update FRWF2</button><button type="button" data-pwa-reload hidden>Reload to finish update</button></div>
  <div class="pwa-launch" data-pwa-launch hidden><p>A new FRWF2 link is waiting.</p><button type="button" data-pwa-open>Open received link</button><button type="button" data-pwa-dismiss>Dismiss link</button></div>
  <p class="pwa-status" data-pwa-status role="status" aria-live="polite" aria-atomic="true"></p>
  <p class="pwa-error" data-pwa-error role="alert" hidden></p>`;

export function attachPwa({mount,env=globalThis,...options}={}) {
  if(!mount)return createPwaController({env,...options});
  mount.classList.add("pwa-panel");mount.setAttribute("aria-labelledby","pwa-heading");mount.innerHTML=appMarkup;
  const find=name=>mount.querySelector(`[data-pwa-${name}]`);
  let current;
  const render=state=>{
    current=state;
    find("installed").hidden=!state.installed;
    find("install").disabled=state.installed||state.install==="prompting";
    find("install").textContent=state.installed?"FRWF2 installed":state.install==="prompting"?"Opening install…":"Install FRWF2";
    find("install-message").textContent=state.installMessage;
    const offline=state.offline,ready=offline?.ready===true,downloading=offline?.downloading===true;
    find("offline-label").textContent=!state.supported?"Offline support unavailable here":ready?"Ready for offline local play":downloading?"Downloading game files…":offline?.completed?"Offline download incomplete":state.registered?"Download the game for offline play":"Preparing offline support…";
    find("size").textContent=offline?`${formatStorage(offline.bytes)} of ${formatStorage(offline.totalBytes)} · ${offline.completed} of ${offline.total} files` : "File size appears when offline setup is ready. Original graphics and audio are preserved.";
    const progress=find("progress");progress.hidden=!downloading;progress.max=offline?.totalBytes||1;progress.value=offline?.bytes||0;
    find("download").disabled=!state.registered||!state.online||ready||downloading||state.updateLocked||state.busy;
    find("download").textContent=ready?"Offline game ready":offline?.completed?"Resume offline download":"Download offline game";
    find("cancel").hidden=!downloading;
    find("clear").disabled=!state.registered||!offline?.completed||offline.bytes<=offline.shellBytes||downloading||state.updateLocked||state.busy;
    find("storage").hidden=!state.capabilities.storage;
    find("persist").hidden=!state.capabilities.persistentStorage;
    const storage=state.storage;
    find("storage-message").textContent=storage?`${formatStorage(storage.usage)} used by this site; ${formatStorage(storage.quota)} estimated browser allowance.${state.persistent===true?" Persistent storage granted.":state.persistent===false?" Browser storage remains removable under space pressure.":""}`:"";
    find("wake-label").hidden=!state.capabilities.wakeLock;find("wake").checked=state.wakeEnabled;
    find("wake-message").textContent=state.wakeMessage;
    find("check").disabled=!state.supported||!state.online||state.updateLocked||state.busy;
    find("check").textContent=state.registered?"Check for updates":"Retry offline setup";
    find("update").hidden=state.update!=="available";find("update").disabled=state.updateLocked||state.busy;
    find("reload").hidden=state.update!=="reload";find("reload").disabled=!state.reloadReady;
    find("launch").hidden=!state.pendingLaunch;find("open").disabled=state.updateLocked;
    find("status").textContent=state.message||(!state.online?"This device is offline. Downloaded local content remains available.":"");
    find("error").hidden=!state.error;find("error").textContent=state.error;
    options.onState?.(state);
  };
  const controller=createPwaController({...options,env,onState:render});
  const handlers=[];
  const click=(name,method)=>{
    const node=find(name),listener=()=>{void controller[method]();};
    node.addEventListener("click",listener);handlers.push(()=>node.removeEventListener("click",listener));
  };
  for(const [name,method] of [["install","install"],["share","share"],["download","download"],["cancel","cancelDownload"],
    ["clear","clearOffline"],["storage","storageInfo"],["check","checkUpdate"],["update","activateUpdate"],["reload","reload"],
    ["open","openPendingLaunch"],["dismiss","dismissPendingLaunch"]])click(name,method);
  const persist=()=>{void controller.storageInfo({persist:true});};
  find("persist").addEventListener("click",persist);handlers.push(()=>find("persist").removeEventListener("click",persist));
  const wake=event=>controller.setWakeEnabled(event.target.checked);
  find("wake").addEventListener("change",wake);handlers.push(()=>find("wake").removeEventListener("change",wake));
  render(current??controller.snapshot());
  return {...controller,dispose(){for(const cleanup of handlers)cleanup();controller.dispose();}};
}
