// src/pwa.js
// Keep installation, offline storage and app lifecycle outside the combat loop.
import {safeLaunchURL} from "./pwa-launch-url.js";
export {safeLaunchURL};
const idleTimeout=10_000;
const downloadTimeout=45_000;
const pendingLaunchMessage="A new FRWF2 link is waiting. Return to the match desk to open it.";

// The worker's retained-generation redirect is document identity, not a public launch argument.
function launchIdentity(value,origin,initialDocument=false) {
  try {
    if(typeof value!=="string")return null;
    const url=new URL(value,origin);
    if(initialDocument) {
      const key="__frwf_offline_build",builds=url.searchParams.getAll(key);
      if(builds.length===1&&/^[a-f0-9]{24}$/.test(builds[0]))url.searchParams.delete(key);
    }
    const allowed=safeLaunchURL(url.href,origin);
    if(!allowed)return null;
    const identity=new URL(allowed);
    identity.search=identity.searchParams.toString();
    return identity.href;
  }catch{return null;}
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
    removable:typeof value.removable==="boolean"?value.removable:bytes>integer("shellBytes"),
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
  const cleanups=[],pendingRequests=new Set(),readyCallbacks=new Set();
  let admitted=!state.supported,admissionTask=null;
  state.admission=admitted?"ready":"checking";
  let disposed=false,registration=null,registrationTask=null,registering=null,updateCheck=null,installedHere=false;
  let deferredInstall=null,nativeInstallFailed=false,downloadTask=null,maintenance=null,canceledInstaller=null;
  let pendingClear=null,pendingDownload=null,operationSequence=0,recoveryTask=null,firstLaunch=true;
  let statusRevision=0,mutationRevision=0;
  let lease=null,leaseTimer=null,committed=false,committedWorker=null,wakeSentinel=null,wakePending=null,wakeGeneration=0;
  const initialLaunch=win.location?.origin&&launchIdentity(win.location.href,win.location.origin,true);
  const visible=()=>!doc?.hidden;
  const safeIdle=()=>!disposed&&isIdle()&&visible()&&!committed;
  const activationReady=()=>!committedWorker||committedWorker.state==="activated"||
    nav.serviceWorker?.controller===committedWorker&&committedWorker.state!=="redundant";
  const updateMessage=()=>activationReady()?"The update is ready. Reload FRWF2 before starting another session."
    :"Update activation is finishing. Keep this window open; reload will be available when the new worker is ready.";
  const reloadReady=()=>!disposed&&state.update==="reload"&&activationReady()&&!lease&&!maintenance&&isIdle()&&visible();
  const canNavigate=()=>!disposed&&admitted&&!lease&&!committed&&!(pendingClear&&!pendingClear.finished);
  const snapshot=()=>JSON.parse(JSON.stringify({...state,updateLocked:!admitted||!!lease||committed,busy:!!maintenance,reloadReady:reloadReady(),
    recoveryAvailable:!!(state.admission==="error"||pendingClear?.timedOut||pendingDownload?.timedOut||lease?.timedOut),recovering:!!(recoveryTask||admissionTask)}));
  let drainingReady=false;
  const runReady=()=>{
    if(drainingReady||!canNavigate()||maintenance)return;
    drainingReady=true;
    try {
      while(canNavigate()&&!maintenance&&readyCallbacks.size) {
        const action=readyCallbacks.values().next().value;
        readyCallbacks.delete(action);action();
      }
    } finally {drainingReady=false;}
  };
  const notify=()=>{if(!disposed){onState(snapshot());runReady();}};
  const syncLock=()=>onUpdateLock(!admitted||!!lease||committed);
  const listen=(target,type,listener)=>{
    target?.addEventListener?.(type,listener);
    cleanups.push(()=>target?.removeEventListener?.(type,listener));
  };
  const setError=message=>{state.error=message;notify();};
  const invalidateStatus=()=>{statusRevision++;};
  function commitUpdate(worker) {
    invalidateStatus();mutationRevision++;
    committed=true;state.update="reload";
    if(committedWorker!==worker) {
      committedWorker=worker;
      listen(worker,"statechange",()=>{
        if(committedWorker===worker){state.message=updateMessage();notify();}
      });
    }
    state.message=updateMessage();syncLock();notify();
  }
  const readInstalled=()=>{
    state.installed=installedHere||nav.standalone===true||["standalone","minimal-ui","window-controls-overlay"].some(
      mode=>win.matchMedia?.(`(display-mode: ${mode})`).matches===true);
  };
  readInstalled();

  function releaseLease(token,worker) {
    if(!lease||token!==lease.token||worker&&worker!==lease.worker)return;
    invalidateStatus();
    const preserveOwner=lease.revision===mutationRevision;
    mutationRevision++;
    if(preserveOwner){lease.revision=mutationRevision;if(lease.owner)lease.owner.revision=mutationRevision;}
    const cleared=lease.purpose==="clear";
    timers.clear(leaseTimer);leaseTimer=null;lease=null;
    if(cleared){
      state.offline=null;state.error="";
      state.message="Offline removal finished. Checking the remaining download status…";
      void status();
    }
    syncLock();notify();
  }
  function acquireLease(token,purpose,worker,execution,identity) {
    if(lease&&(lease.token!==token||lease.worker!==worker||lease.purpose!==purpose))return false;
    if(!lease) {
      invalidateStatus();
      lease={token,purpose,worker,execution,revision:++mutationRevision,owner:null,
        timedOut:false,clearRequestId:identity?.requestId,clearInitiator:identity?.initiator};
      if(!admitted)state.message=purpose==="clear"?"Offline removal is running in another window. This page will wait until it finishes."
        :"An update is running in another window. This page will wait until activation finishes.";
      syncLock();
      leaseTimer=timers.set(()=>{
        if(lease?.token!==token||lease.worker!==worker)return;
        // Pending browser storage or activation cannot be canceled by a page timer.
        lease.timedOut=true;state.message=purpose==="clear"
          ?"Offline removal is still pending. Check the pending operation before starting another session."
          :"Update activation is still pending. Check the pending operation before starting another session.";notify();
      },idleTimeout);
    }
    return true;
  }
  const trustedWorker=source=>!!source&&(source===lease?.worker||source===pendingClear?.worker||source===pendingDownload?.worker||source===nav.serviceWorker?.controller||
    [registration?.active,registration?.waiting,registration?.installing].includes(source));
  const sameExecution=(operation,data)=>!operation.execution||operation.execution===data.execution;
  function identifyClear(operation,data) {
    if(typeof data.clientId==="string"&&data.clientId)operation.clientId??=data.clientId;
    const candidate=lease?.purpose==="clear"&&lease.worker===operation.worker&&lease.clearRequestId===operation.requestId?lease:operation.clearLease;
    if(candidate) {
      // Client identity and lease completion use separate browser channels; retain
      // the candidate without claiming it until its initiating client is confirmed.
      operation.clearLease=candidate;
      if(operation.clientId&&candidate.clearInitiator===operation.clientId) {
        operation.token=candidate.token;operation.execution??=candidate.execution;
        if(pendingClear===operation&&!operation.finished){operation.revision=candidate.revision;candidate.owner=operation;}
      }
    }
  }
  function finishClear(operation) {
    operation.finished=true;
    if(pendingClear!==operation)return;
    pendingClear=null;if(maintenance==="clear")maintenance=null;
    if(operation.token)releaseLease(operation.token,operation.worker);
  }
  function finishDownload(operation) {
    operation.finished=true;
    if(pendingDownload!==operation)return;
    pendingDownload=null;if(maintenance==="download")maintenance=null;
    if(downloadTask===operation.task)downloadTask=null;
    if(state.offline){state.offline.downloading=false;if(state.offline.state==="downloading")state.offline.state=state.offline.ready?"ready":"paused";}
  }

  function workerMessage(event) {
    const data=event.data??{};
    if(!trustedWorker(event.source))return;
    if(data.type==="FRWF_PWA_BARRIER_QUERY") {
      if(typeof data.token!=="string"||!data.token||data.token.length>160)return;
      const held=lease&&lease.worker===event.source?{purpose:lease.purpose,token:lease.token,execution:lease.execution}:null;
      event.ports?.[0]?.postMessage({token:data.token,blocked:!!(lease||committed&&!activationReady()||pendingClear&&!pendingClear.finished),operation:held});
      event.ports?.[0]?.close?.();
    } else if(data.type==="FRWF_PWA_CLEAR_FINISHED"&&pendingClear?.worker===event.source&&pendingClear.requestId===data.requestId&&sameExecution(pendingClear,data)) {
      const operation=pendingClear;identifyClear(operation,data);finishClear(operation);
      if(operation.timedOut){
        state.error="";state.message="Offline storage finished responding. Check the download status before playing offline.";
        void status();}
      notify();
    } else if(data.type==="FRWF_PWA_DOWNLOAD_FINISHED"&&pendingDownload?.timedOut&&pendingDownload.worker===event.source&&pendingDownload.requestId===data.requestId&&sameExecution(pendingDownload,data)) {
      const operation=pendingDownload;finishDownload(operation);
      if(operation.timedOut){state.error="";state.message="The pending download stopped. Check its status before resuming.";void status();}
      notify();
    } else if(data.type==="FRWF_PWA_IDLE_QUERY") {
      const validToken=typeof data.token==="string"&&data.token.length>0&&data.token.length<160;
      const pendingNavigation=!!state.pendingLaunch&&data.purpose==="activate";
      const activeDownload=data.purpose==="activate"&&!!(pendingDownload||downloadTask||state.offline?.downloading);
      // Old and waiting workers have separate queues; client votes serialize their maintenance.
      const owner=maintenance==="activate"?registration?.waiting:maintenance==="clear"?pendingClear?.worker:pendingDownload?.worker;
      const ownMaintenance=maintenance===data.purpose&&event.source===(owner??activeWorker());
      const conflictingMaintenance=!!maintenance&&!ownMaintenance;
      const continuingLease=!!lease&&lease.purpose===data.purpose&&lease.token===data.token&&lease.worker===event.source;
      let safe=validToken&&!disposed&&isIdle()&&(!committed||continuingLease)&&!pendingNavigation&&!activeDownload&&!conflictingMaintenance&&(!lease||continuingLease);
      if(safe&&data.lock===true)safe=acquireLease(data.token,data.purpose,event.source,data.execution,data);
      if(safe&&data.purpose==="clear"&&pendingClear?.worker===event.source)identifyClear(pendingClear,{});
      event.ports?.[0]?.postMessage({safe,token:data.token,...(data.completionRequired===true?{completion:true}:{})});
      event.ports?.[0]?.close?.();
    } else if(data.type==="FRWF_PWA_UPDATE_RELEASE") {
      if(lease&&sameExecution(lease,data))releaseLease(data.token,event.source);
    } else if(data.type==="FRWF_PWA_UPDATE_COMMIT"&&lease?.token===data.token&&lease.worker===event.source&&lease.purpose==="activate"&&sameExecution(lease,data)) {
      commitUpdate(event.source);
      releaseLease(data.token,event.source);notify();
    }
  }

  function request(worker,type,{progress,timeout=idleTimeout,requestId,data={}}={}) {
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
      try { worker.postMessage({type,...data,...(requestId?{requestId}:{})},[channel.port2]); }
      catch(error){settle(Object.assign(error,{code:"worker-send"}));}
    });
  }
  function receive(value) {
    if(disposed)return;
    invalidateStatus();
    const status=workerStatus(value?.status);
    if(status){state.offline=status;if(pendingDownload&&!pendingDownload.finished)state.offline.downloading=true;}
    if(typeof value?.build==="string")state.build=value.build;
    if(value?.ok===false)state.error=String(value.error||"The offline operation could not finish.");
    notify();
  }
  const activeWorker=()=>nav.serviceWorker?.controller??registration?.active;
  const currentMutation=operation=>!disposed&&operation.revision===mutationRevision&&operation.worker===activeWorker();

  function cancelInstalling() {
    const worker=registration?.installing;
    if(!worker||worker===canceledInstaller)return;
    canceledInstaller=worker;
    // Installation may be retired as it receives this request; its error is expected.
    void request(worker,"FRWF_PWA_CANCEL").catch(()=>{});
  }

  async function status() {
    const worker=activeWorker();
    if(!safeIdle()||!worker)return snapshot();
    const revision=++statusRevision;
    // A read cannot undo newer storage work, a later read or a changed controller.
    const current=()=>!disposed&&revision===statusRevision&&worker===activeWorker();
    try {const value=await request(worker,"FRWF_PWA_STATUS");if(current())receive(value);}
    catch(error){if(current())setError(error.message);}
    return snapshot();
  }

  function whenReady(action) {
    if(disposed||typeof action!=="function")return;
    readyCallbacks.add(action);runReady();
  }
  function lookupRegistration() {
    // A stalled browser lookup must remain unsafe, but must not own every future retry.
    return new Promise((resolve,reject)=>{
      let done=false,timer;
      const settle=(error,value)=>{
        if(done)return;done=true;timers.clear(timer);pendingRequests.delete(cancel);
        error?reject(error):resolve(value);
      };
      const cancel=()=>settle(Error("The page closed before offline registration could be checked."));
      pendingRequests.add(cancel);
      timer=timers.set(()=>settle(Error("Offline registration did not respond. Check the pending operation again before starting a session.")),idleTimeout);
      Promise.resolve().then(()=>nav.serviceWorker.getRegistration("/"))
        .then(value=>settle(null,value),error=>settle(error));
    });
  }
  async function checkAdmission() {
    if(disposed||!state.supported)return;
    if(admissionTask)return admissionTask;
    admitted=false;state.admission="checking";state.error="";state.message="Checking offline work…";syncLock();
    admissionTask=(async()=>{
      if(!registration&&typeof nav.serviceWorker.getRegistration==="function") {
        const existing=await lookupRegistration();
        if(existing&&!disposed&&!registration)watchRegistration(existing);
      }
      const roles=()=>[nav.serviceWorker.controller,registration?.active,registration?.waiting];
      const modules=[...(doc?.querySelectorAll?.('script[type="module"][src]')??[])].map(script=>script.src);
      for(let attempt=0;attempt<4;attempt++) {
        const before=roles();
        for(const worker of new Set(before.filter(Boolean))) {
          const value=await request(worker,"FRWF_PWA_STATUS",{data:{admission:true,modules}});
          if(value.ok!==true||value.admission?.ready!==true)
            throw Error("Offline work could not be confirmed. Check the pending operation again. If an older window cannot confirm, close every FRWF2 window, then reopen the app.");
          if((worker===before[0]||!before[0]&&worker===before[1])&&value.admission.compatible===false)commitUpdate(worker);
        }
        if(disposed)return;
        if(roles().every((worker,index)=>worker===before[index])) {
          admitted=true;state.admission="ready";
          if(state.message==="Checking offline work…")state.message="";
          syncLock();return;
        }
      }
      throw Error("The offline worker changed while checking this page. Check the pending operation again before starting.");
    })().catch(error=>{if(!disposed){state.admission="error";state.error=error.message;
      if(state.message==="Checking offline work…")state.message="";}})
      .finally(()=>{admissionTask=null;notify();if(admitted)scheduleRegistration();});
    notify();return admissionTask;
  }

  function watchRegistration(value) {
    if(registration!==value)invalidateStatus();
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
    if(!state.supported||!admitted||disposed||registration||registering||registrationTask||!safeIdle())return;
    const run=()=>{
      registrationTask=null;
      if(!admitted||!safeIdle()||registration||registering)return;
      state.registration="registering";notify();
      registering=nav.serviceWorker.register("/sw.js",{scope:"/",updateViaCache:"none"})
        .then(value=>{if(!disposed)watchRegistration(value);})
        .catch(error=>{if(!disposed){state.registration="error";setError(`Offline setup failed: ${error.message}`);}})
        .finally(()=>{registering=null;});
    };
    registrationTask=timers.set(run,1000);
  }

  async function cancelDownload() {
    const operation=pendingDownload,worker=operation?.worker??activeWorker();
    if(!worker)return;
    if(operation?.cancelTask)return operation.cancelTask;
    invalidateStatus();
    const presentation=operation??{worker,revision:++mutationRevision};
    const owned=()=>!disposed&&(operation?pendingDownload===operation&&!operation.finished:currentMutation(presentation));
    const task=(async()=>{
      try {
        const value=await request(worker,"FRWF_PWA_CANCEL",{requestId:operation?.requestId,data:{execution:operation?.execution}});
        if(!owned())return;
        const completion=value.operation;
        if(operation&&(completion?.purpose==="download"&&completion.requestId===operation.requestId&&["finished","interrupted"].includes(completion.state)||
          !completion&&value.ok!==false&&value.status?.downloading===false))finishDownload(operation);
        if(currentMutation(presentation))receive(value);
      }catch(error){if(owned()){if(operation)operation.timedOut=true;if(currentMutation(presentation))setError(error.message);}}
      finally{if(operation)operation.cancelTask=null;notify();}
    })();
    if(operation)operation.cancelTask=task;
    return task;
  }
  async function download() {
    if(downloadTask)return downloadTask;
    if(!safeIdle()||lease||maintenance){setError("Return to the match desk before downloading the offline game.");return;}
    if(!activeWorker()){setError("Offline setup is still preparing. Try again when it is ready.");scheduleRegistration();return;}
    if(nav.onLine===false){setError("Reconnect to download the remaining game files.");return;}
    invalidateStatus();
    const operation={worker:activeWorker(),requestId:`download-${Date.now()}-${++operationSequence}`,revision:++mutationRevision,
      finished:false,timedOut:false,execution:null,cancelTask:null,task:null};
    pendingDownload=operation;
    maintenance="download";state.error="";state.message="Downloading original game files. Keep this page open; starting a session pauses the download.";notify();
    const owned=()=>!disposed&&pendingDownload===operation&&!operation.finished;
    operation.task=downloadTask=request(operation.worker,"FRWF_PWA_DOWNLOAD",{requestId:operation.requestId,progress:value=>{
      if(!owned())return;operation.execution??=value.execution;if(currentMutation(operation))receive(value);
    },timeout:downloadTimeout})
      .then(value=>{
        if(!owned())return;
        finishDownload(operation);
        if(!currentMutation(operation))return;
        receive(value);
        if(!disposed)state.message=value.ok===false?"":state.offline?.ready
          ?"Offline game ready. Online rooms, rankings and shared services still need a connection."
          :"Download paused. Return here to download the remaining files.";
      })
      .catch(error=>{
        if(!owned())return;
        if(error.code==="worker-send")finishDownload(operation);
        if(currentMutation(operation))state.error=error.message;
        if(!operation.finished){operation.timedOut=true;void cancelDownload();}
      })
      .finally(()=>{if(downloadTask===operation.task)downloadTask=null;notify();});
    return operation.task;
  }
  async function clearOffline() {
    if(!safeIdle()||lease||maintenance){setError("Return to the match desk before removing the offline download.");return;}
    if(!activeWorker())return;
    invalidateStatus();
    const operation={worker:activeWorker(),requestId:`clear-${Date.now()}-${++operationSequence}`,revision:++mutationRevision,
      finished:false,timedOut:false,execution:null};
    pendingClear=operation;
    maintenance="clear";state.error="";notify();
    try {
      const value=await request(operation.worker,"FRWF_PWA_CLEAR",{requestId:operation.requestId,progress:value=>{
        if(disposed||pendingClear!==operation||operation.finished)return;
        operation.execution??=value.execution;identifyClear(operation,value);
      }});
      if(disposed)return;
      // FINISHED releases ownership before the final inventory reply. Keep that reply
      // only while no newer storage action or controller has superseded its presentation.
      identifyClear(operation,value);finishClear(operation);
      if(!currentMutation(operation))return;
      receive(value);
      if(value.ok!==false)state.message="The optional offline download was removed. Saved progress and settings remain on this device.";
    } catch(error){
      if(disposed||operation.finished||pendingClear!==operation)return;
      if(error.code==="worker-send")operation.finished=true;
      if(!operation.finished)operation.timedOut=true;
      if(currentMutation(operation))state.error=operation.finished?error.message:"Offline storage has not confirmed completion. Keep this window open; new sessions and updates will remain paused until it responds.";
    } finally{
      if(operation.finished)finishClear(operation);
      notify();
    }
  }
  async function recoverPending() {
    if(disposed||!isIdle()||!visible()||recoveryTask)return;
    if(!admitted)return checkAdmission();
    const operation=pendingClear??lease??pendingDownload;
    if(!operation)return;
    invalidateStatus();
    const purpose=operation===pendingDownload?"download":operation===lease?lease.purpose:"clear";
    const identity={purpose,requestId:operation.requestId,token:operation.token,execution:operation.execution};
    state.error="";
    recoveryTask=request(operation.worker,"FRWF_PWA_RECOVER",{data:identity}).then(value=>{
      const result=value.operation;
      const current=operation===pendingClear||operation===pendingDownload||operation===lease;
      if(!current||disposed)return;
      const matches=result?.purpose===purpose&&result.requestId===identity.requestId&&result.token===identity.token;
      const terminal=purpose==="activate"?["finished","committed"]:["finished","interrupted"];
      if(value.ok!==false&&matches&&terminal.includes(result.state)&&workerStatus(value.status)) {
        if(purpose==="download")finishDownload(operation);
        else {
          if(result.state==="committed")commitUpdate(operation.worker);
          if(operation===pendingClear)finishClear(operation);releaseLease(identity.token,operation.worker);
        }
        receive(value);state.error="";
        state.message=result.state==="committed"?updateMessage()
          :result.state==="interrupted"?"The offline worker restarted. Pending storage work was reconciled; check download status before playing offline."
          :"The pending offline operation finished. Download status is up to date.";
      }else {
        const guidance="This worker cannot confirm the pending operation. Close every FRWF2 window, then reopen the app to finish the prepared update; no session will restart automatically.";
        state.error=value.ok===false?/unknown pwa request/i.test(String(value.error))?guidance:String(value.error||"The pending operation could not be checked."):
          result?.state==="pending"?"The offline operation is still running. Keep this window open and check again when it finishes.":guidance;
      }
    }).catch(error=>{if(!disposed)state.error=error.message;})
      .finally(()=>{recoveryTask=null;notify();});
    notify();return recoveryTask;
  }
  async function checkUpdate() {
    if(!safeIdle()||lease||maintenance||updateCheck)return;
    if(!registration) {
      state.error="";state.message="Preparing offline setup…";scheduleRegistration();notify();return;
    }
    const checkedRegistration=registration;
    state.error="";state.message="Checking for updates…";
    // Reserve the check before publishing state; observers can reenter or start a session.
    updateCheck=Promise.resolve().then(async()=>{
      if(!safeIdle()||lease||maintenance||registration!==checkedRegistration) {
        if(!disposed&&state.message==="Checking for updates…")state.message="Update check deferred. Return to the match desk to try again.";
        return;
      }
      await checkedRegistration.update();
      if(!disposed&&registration===checkedRegistration){if(checkedRegistration.waiting)state.update="available";
        state.message=checkedRegistration.waiting?"An update is ready. Finish all open sessions before updating.":"Update check finished. A new build will appear here when it is ready.";}
    }).catch(error=>{if(!disposed&&registration===checkedRegistration)state.error=`The update check failed: ${error.message}`;})
      .finally(()=>{updateCheck=null;notify();});
    notify();return updateCheck;
  }
  async function activateUpdate() {
    if(!safeIdle()||lease||maintenance){setError("Finish the current session before updating FRWF2.");return;}
    if(!registration?.waiting){state.message="No waiting update is available.";notify();return;}
    invalidateStatus();mutationRevision++;
    const worker=registration.waiting;
    maintenance="activate";state.error="";notify();
    try {
      // State observers can start play, dispose, or replace the waiting worker.
      if(!safeIdle()||lease||registration?.waiting!==worker)return;
      const value=await request(worker,"FRWF_PWA_ACTIVATE");
      if(disposed)return;
      if(value.ok===false){state.error=String(value.error||"Another FRWF2 window is still playing. Finish every open session, then try again.");}
      else commitUpdate(worker);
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
    // Observers may dispose the controller or confirm installation synchronously.
    if(disposed||state.installed)return;
    try {
      if(typeof nav.install==="function"&&!nativeInstallFailed) {
        await nav.install();
        if(disposed||state.installed)return;
        state.install="requested";
        state.installMessage="The install request finished. Use your device’s app launcher when FRWF2 is available.";
      } else if(deferredInstall) {
        const prompt=deferredInstall;deferredInstall=null;state.capabilities.legacyInstall=false;
        await prompt.prompt();
        const choice=await prompt.userChoice;
        if(disposed||state.installed)return;
        state.install=choice?.outcome==="accepted"?"requested":"dismissed";
        state.installMessage=choice?.outcome==="accepted"?"Installation requested. Your browser will finish setting up FRWF2.":"Installation was canceled. You can install later from this page or your browser menu.";
      } else {
        state.install="guidance";state.installMessage=installGuidance(nav);
      }
    } catch(error) {
      if(disposed||state.installed)return;
      if(error?.name==="AbortError") {
        state.install="dismissed";state.installMessage="Installation was canceled. You can try again when you are ready.";
      } else {
        nativeInstallFailed=true;
        state.install="guidance";
        state.installMessage=`The browser could not complete that install request. ${installGuidance(nav)}`;
      }
    } finally {if(!disposed){readInstalled();notify();}}
  }

  async function storageInfo({persist=false}={}) {
    if(disposed)return snapshot();
    state.error="";
    try {
      // Persist is requested first so its user activation has not crossed another await.
      if(persist&&typeof nav.storage?.persist==="function") {
        const persistent=await nav.storage.persist();
        if(disposed)return snapshot();
        state.persistent=persistent;
      } else if(typeof nav.storage?.persisted==="function") {
        const persistent=await nav.storage.persisted();
        if(disposed)return snapshot();
        state.persistent=persistent;
      }
      if(typeof nav.storage?.estimate==="function") {
        const estimate=await nav.storage.estimate();
        if(disposed)return snapshot();
        state.storage={usage:Number.isFinite(estimate.usage)?estimate.usage:null,
          quota:Number.isFinite(estimate.quota)?estimate.quota:null};
      }
      if(persist)state.message=state.persistent===true?"The browser granted persistent storage for this device. You can still remove site data in browser settings."
        :"Persistent storage was not granted. Your browser may remove downloaded files when device space is low.";
    } catch(error){if(!disposed)state.error=`Storage information is unavailable: ${error.message}`;}
    if(!disposed)notify();return snapshot();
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
    // main handles the initial document URL; LaunchQueue delivers that cold launch once too.
    if(firstLaunch){firstLaunch=false;if(launchIdentity(url,origin)===initialLaunch)return;}
    // A focus-existing launch must never replace an ongoing match or its saved state.
    if(!admitted||!safeIdle()||lease||maintenance){state.pendingLaunch=url;state.message=pendingLaunchMessage;notify();return;}
    dispatchLaunch(url);
  }
  function dispatchLaunch(url) {
    const hadPending=state.pendingLaunch!==null;
    clearPendingLaunch();
    // Commit the selected navigation before publishing state to observers.
    try {onLaunch(url);} finally {if(hadPending)notify();}
  }
  function openPendingLaunch() {
    if(!admitted||!safeIdle()||lease||maintenance||!state.pendingLaunch)return;
    dispatchLaunch(state.pendingLaunch);
  }
  function clearPendingLaunch(){
    state.pendingLaunch=null;
    if(state.message===pendingLaunchMessage)state.message="";
  }
  function dismissPendingLaunch(){clearPendingLaunch();notify();}

  function refresh() {
    if(disposed)return;
    state.online=nav.onLine!==false;readInstalled();
    if(!safeIdle()) {
      if(registrationTask){timers.clear(registrationTask);registrationTask=null;}
      if(pendingDownload||state.offline?.downloading)void cancelDownload();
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
  listen(win,"pagehide",()=>{void releaseWake();if(pendingDownload)void cancelDownload();cancelInstalling();});
  listen(nav.serviceWorker,"message",workerMessage);
  listen(nav.serviceWorker,"controllerchange",()=>{
    // Controller changes are observations, never implicit permission to reload a match.
    invalidateStatus();mutationRevision++;
    if(registration&&state.registered&&state.build)commitUpdate(nav.serviceWorker?.controller);
    notify();
  });
  for(const mode of ["standalone","minimal-ui","window-controls-overlay"])
    listen(win.matchMedia?.(`(display-mode: ${mode})`),"change",()=>{readInstalled();notify();});
  if(state.capabilities.launchQueue)win.launchQueue.setConsumer(acceptLaunch);
  if(!state.supported) {
    state.registration="unsupported";
    state.message=production?"Offline installation needs a secure connection and a browser with service-worker support. You can keep playing in this tab.":"Offline downloads are available in the production build.";
  }
  if(state.supported)void Promise.resolve().then(checkAdmission);
  refresh();
  return {
    refresh,snapshot,status,install,download,cancelDownload,clearOffline,recoverPending,checkUpdate,activateUpdate,reload,
    storageInfo,share,setWakeEnabled,openPendingLaunch,dismissPendingLaunch,
    canNavigate,whenReady,
    dispose(){
      if(disposed)return;disposed=true;
      timers.clear(registrationTask);timers.clear(leaseTimer);
      for(const cleanup of cleanups)cleanup();
      for(const cancel of [...pendingRequests])cancel();
      readyCallbacks.clear();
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
    <div class="pwa-actions"><button type="button" data-pwa-download>Download offline game</button><button type="button" data-pwa-cancel hidden>Pause download</button><button type="button" data-pwa-clear>Remove offline download</button><button type="button" data-pwa-recover hidden>Check pending operation</button></div>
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
    const offline=state.offline,downloading=offline?.downloading===true;
    const ready=state.supported&&!state.busy&&!downloading&&offline?.ready===true;
    find("offline-label").textContent=!state.supported?"Offline support unavailable here":downloading?"Downloading game files…":state.busy?"Offline storage operation is finishing":ready?"Ready for offline local play":offline?.completed?"Offline download incomplete":state.registered?"Download the game for offline play":"Preparing offline support…";
    find("size").textContent=offline?`${formatStorage(offline.bytes)} of ${formatStorage(offline.totalBytes)} · ${offline.completed} of ${offline.total} files` : "File size appears when offline setup is ready. Original graphics and audio are preserved.";
    const progress=find("progress");progress.hidden=!downloading;progress.max=offline?.totalBytes||1;progress.value=offline?.bytes||0;
    find("download").disabled=!state.registered||!state.online||ready||downloading||state.updateLocked||state.busy;
    find("download").textContent=downloading?"Downloading game files…":state.busy?"Offline storage operation is finishing":ready?"Offline game ready":offline?.completed?"Resume offline download":"Download offline game";
    find("cancel").hidden=!downloading;
    find("clear").disabled=!state.registered||!offline?.removable||downloading||state.updateLocked||state.busy;
    find("recover").hidden=!state.recoveryAvailable;find("recover").disabled=state.recovering;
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
    ["clear","clearOffline"],["recover","recoverPending"],["storage","storageInfo"],["check","checkUpdate"],["update","activateUpdate"],["reload","reload"],
    ["open","openPendingLaunch"],["dismiss","dismissPendingLaunch"]])click(name,method);
  const persist=()=>{void controller.storageInfo({persist:true});};
  find("persist").addEventListener("click",persist);handlers.push(()=>find("persist").removeEventListener("click",persist));
  const wake=event=>controller.setWakeEnabled(event.target.checked);
  find("wake").addEventListener("change",wake);handlers.push(()=>find("wake").removeEventListener("change",wake));
  render(current??controller.snapshot());
  return {...controller,dispose(){for(const cleanup of handlers)cleanup();controller.dispose();}};
}
