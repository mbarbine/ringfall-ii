// tests/pwa.test.js
// Exercise actual browser-boundary ownership using a MessageChannel, without a renderer.
import test from "node:test";
import assert from "node:assert/strict";
import {MessageChannel} from "node:worker_threads";
import {attachPwa,createPwaController,safeLaunchURL,installGuidance,formatStorage} from "../src/pwa.js";

const turn=()=>new Promise(resolve=>setImmediate(resolve));
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
class Events {
  listeners=new Map();
  addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);}
  removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);}
  emit(type,detail={}){for(const fn of this.listeners.get(type)??[])fn({type,...detail});}
  dispatchEvent(event){this.emit(event.type,event);return true;}
}
function fixture(options={}) {
  const timerTasks=new Map();let nextTimer=0;
  const clock={
    set:(fn,ms)=>{const id=++nextTimer;timerTasks.set(id,{fn,ms});return id;},
    clear:id=>timerTasks.delete(id),
    fire(ms){for(const [id,task] of [...timerTasks])if(task.ms===ms){timerTasks.delete(id);task.fn();}},
    tasks:timerTasks,
  };
  const calls=[],admissions=[],launches=[],locks=[],states=[];
  const reply=(port,value)=>{port.postMessage(value);port.close();};
  const defaultStatus={ready:false,completed:1,total:5,bytes:10,totalBytes:50,downloading:false};
  const worker=new Events();worker.state="activated";
  worker.postMessage=(message,ports)=>{
    if(message.type==="FRWF_PWA_STATUS"&&message.admission===true) {
      admissions.push(message);
      if(options.onAdmission)return options.onAdmission(message,ports,reply);
      reply(ports[0],{ok:true,execution:"fixture-worker",admission:{ready:true,compatible:true}});return;
    }
    calls.push(message.type);
    if(options.onWorkerMessage)return options.onWorkerMessage(message,ports,reply);
    reply(ports[0],{ok:true,build:"build-a",status:defaultStatus});
  };
  const registration=new Events();registration.active=worker;registration.waiting=null;registration.installing=null;
  registration.update=async()=>{calls.push("update");};
  const serviceWorker=new Events();serviceWorker.controller=worker;
  serviceWorker.register=async(...args)=>{calls.push(["register",...args]);return registration;};
  if(options.adopt)serviceWorker.getRegistration=async()=>registration;
  const media=new Map();
  const win=new Events();win.isSecureContext=true;
  win.location={origin:"https://frwf2.ja1.io",href:"https://frwf2.ja1.io/",reload:()=>calls.push("reload")};
  Object.assign(win,options.window);
  win.matchMedia=query=>{if(!media.has(query)){const match=new Events();match.matches=false;media.set(query,match);}return media.get(query);};
  const doc=new Events();doc.hidden=false;
  const nav={serviceWorker,onLine:true,userAgent:"TestBrowser",platform:"Linux",...options.navigator};
  let idle=true,playing=false;
  const env={window:win,document:doc,navigator:nav,MessageChannel,Event,
    setTimeout:clock.set,clearTimeout:clock.clear};
  const controller=(options.mount?attachPwa:createPwaController)({mount:options.mount,env,production:true,isIdle:()=>idle,isPlaying:()=>playing,
    onLaunch:url=>launches.push(url),onState:value=>states.push(value),onUpdateLock:value=>locks.push(value),...options.controller});
  const ready=async()=>{await turn();await turn();clock.fire(1000);await turn();await turn();await turn();locks.length=0;};
  const query=({source=worker,token="token-a",purpose="activate",lock=true,execution,completionRequired,requestId,initiator}={})=>{
    const replies=[];
    serviceWorker.emit("message",{source,data:{type:"FRWF_PWA_IDLE_QUERY",token,purpose,lock,execution,completionRequired,requestId,initiator},ports:[{postMessage:value=>replies.push(value),close(){}}]});
    return replies;
  };
  return {controller,env,win,doc,nav,worker,registration,serviceWorker,clock,calls,admissions,launches,locks,states,ready,query,media,
    idle:value=>{idle=value;},playing:value=>{playing=value;}};
}

test("registration waits for an idle desk and preserves update validation",async t=>{
  const f=fixture();t.after(()=>f.controller.dispose());
  assert.equal(f.calls.length,0);
  f.idle(false);f.controller.refresh();f.clock.fire(1000);await turn();
  assert.equal(f.calls.length,0,"a direct match entry must not start offline setup");
  f.idle(true);f.controller.refresh();await f.ready();
  assert.deepEqual(f.calls[0],["register","/sw.js",{scope:"/",updateViaCache:"none"}]);
  assert.equal(f.controller.snapshot().registered,true);
  assert.equal(f.controller.snapshot().build,"build-a");
});

test("development and unsupported browser never register a worker",async t=>{
  for(const options of [{controller:{production:false}},{navigator:{serviceWorker:undefined}}]) {
    const f=fixture(options);t.after(()=>f.controller.dispose());await f.ready();
    assert.equal(f.controller.snapshot().supported,false);assert.equal(f.calls.length,0);
    assert.equal(f.controller.canNavigate(),true);
  }
});

test("startup admission preserves a queued route once and no-worker startup waits only for the existing-registration lookup",async t=>{
  let finish;
  const f=fixture({onAdmission(_message,[port],reply){finish=()=>reply(port,{ok:true,admission:{ready:true,compatible:true}});}});
  t.after(()=>f.controller.dispose());let routes=0;f.controller.whenReady(()=>routes++);
  assert.equal(f.controller.canNavigate(),false);assert.equal(routes,0);
  await turn();finish();await turn();await turn();
  assert.equal(f.controller.canNavigate(),true);assert.equal(routes,1);f.controller.refresh();assert.equal(routes,1);
  const empty=fixture();t.after(()=>empty.controller.dispose());empty.serviceWorker.controller=null;
  let lookups=0,starts=0;empty.serviceWorker.getRegistration=async()=>{lookups++;return undefined;};
  empty.controller.whenReady(()=>starts++);await turn();await turn();
  assert.equal(lookups,1);assert.equal(starts,1);assert.equal(empty.calls.length,0,"startup does not wait for registration, install or download");
  const dev=fixture({controller:{production:false}});t.after(()=>dev.controller.dispose());
  let direct=0;dev.controller.whenReady(()=>direct++);assert.equal(direct,1);
});

test("a delayed registration lookup cannot be bypassed by the initial registration timer",async t=>{
  const lookup=deferred(),registration=deferred();let confirmOwner,registerCalls=0;
  const f=fixture({onAdmission(_message,[port],reply){confirmOwner=()=>reply(port,{ok:true,admission:{ready:true,compatible:true}});}});
  t.after(()=>f.controller.dispose());f.serviceWorker.controller=null;
  f.serviceWorker.getRegistration=()=>lookup.promise;
  f.serviceWorker.register=()=>{registerCalls++;return registration.promise;};
  let starts=0;f.controller.whenReady(()=>starts++);
  await turn();f.clock.fire(1000);lookup.resolve(f.registration);await turn();await turn();
  assert.equal(f.admissions.length,1,"the found active worker must be inspected even after the startup timer could fire");
  assert.equal(f.controller.canNavigate(),false);assert.equal(starts,0);
  assert.equal(registerCalls,0,"initial setup waits for admission rather than racing the existing-registration lookup");
  confirmOwner();await turn();await turn();
  assert.equal(f.controller.canNavigate(),true);assert.equal(starts,1);assert.equal(registerCalls,0);
});

test("a stalled registration lookup keeps startup locked and exposes an explicit fresh admission retry",async t=>{
  const lookup=deferred();let confirmOwner,lookups=0,starts=0;
  const f=fixture({onAdmission(_message,[port],reply){confirmOwner=()=>reply(port,{ok:true,admission:{ready:true,compatible:true}});}});
  t.after(()=>f.controller.dispose());
  f.serviceWorker.getRegistration=()=>{lookups++;return lookups===1?lookup.promise:Promise.resolve(f.registration);};
  f.controller.whenReady(()=>starts++);
  await turn();f.clock.fire(10_000);await turn();await turn();
  assert.equal(f.controller.snapshot().admission,"error");
  assert.equal(f.controller.snapshot().recoveryAvailable,true);
  assert.equal(f.controller.snapshot().recovering,false);
  assert.match(f.controller.snapshot().error,/registration.*not respond/i);
  assert.equal(f.controller.canNavigate(),false);assert.equal(starts,0);
  assert.equal(f.calls.length,0,"a lookup timeout cannot start new registration or inspect an unconfirmed owner");
  const retry=f.controller.recoverPending();await turn();await turn();
  assert.equal(lookups,2);assert.equal(f.controller.snapshot().admission,"checking");
  assert.equal(starts,0);assert.equal(f.controller.canNavigate(),false);
  confirmOwner();await retry;
  assert.equal(f.controller.snapshot().admission,"ready");assert.equal(starts,1);
  assert.equal(f.controller.canNavigate(),true);assert.equal(f.controller.snapshot().error,"");
  f.controller.refresh();assert.equal(starts,1,"recovery consumes the retained initial route once");
});

test("expired registration lookups cannot adopt stale owners or overwrite a newer admission attempt",async t=>{
  for(const outcome of ["resolve","reject"]) {
    const oldLookup=deferred(),nextLookup=deferred();let lookups=0,starts=0;
    const f=fixture();t.after(()=>f.controller.dispose());f.serviceWorker.controller=null;
    f.serviceWorker.getRegistration=()=>++lookups===1?oldLookup.promise:nextLookup.promise;
    f.controller.whenReady(()=>starts++);
    await turn();f.clock.fire(10_000);await turn();await turn();
    assert.equal(f.controller.snapshot().admission,"error");
    const retry=f.controller.recoverPending();await turn();
    if(outcome==="resolve")oldLookup.resolve(f.registration);
    else oldLookup.reject(Error("Expired lookup failure"));
    await turn();await turn();
    assert.equal(f.controller.snapshot().admission,"checking",outcome);
    assert.equal(f.controller.snapshot().registered,false,"an expired lookup cannot install a stale registration observer");
    assert.equal(f.controller.snapshot().error,"");assert.equal(starts,0);assert.equal(f.admissions.length,0);
    nextLookup.resolve(undefined);await retry;
    assert.equal(f.controller.snapshot().admission,"ready");assert.equal(f.controller.snapshot().registered,false);
    assert.equal(starts,1);assert.equal(f.controller.canNavigate(),true);
    f.controller.dispose();
  }
});

test("disposing a pending registration lookup clears its deadline and ignores a late result",async t=>{
  const lookup=deferred();let starts=0;
  const f=fixture();t.after(()=>f.controller.dispose());f.serviceWorker.controller=null;
  f.serviceWorker.getRegistration=()=>lookup.promise;f.controller.whenReady(()=>starts++);
  await turn();assert.equal([...f.clock.tasks.values()].filter(task=>task.ms===10_000).length,1);
  f.controller.dispose();await turn();
  assert.equal(f.clock.tasks.size,0);const observations=f.states.length;
  lookup.resolve(f.registration);await turn();await turn();
  assert.equal(f.states.length,observations);assert.equal(starts,0);
  assert.equal(f.controller.snapshot().registered,false);assert.equal(f.admissions.length,0);
});

test("startup checks the waiting owner and retains its barrier when completion precedes the admission response",async t=>{
  const f=fixture({adopt:true});t.after(()=>f.controller.dispose());let replyWaiting;
  const waiting=new Events();waiting.state="installed";
  waiting.postMessage=(message,[port])=>{
    assert(message.admission);replyWaiting=()=>{port.postMessage({ok:true,admission:{ready:true,compatible:false}});port.close();};
  };
  f.registration.waiting=waiting;
  let starts=0;f.controller.whenReady(()=>starts++);
  await turn();await turn();await turn();assert(replyWaiting);assert.equal(starts,0);
  assert.equal(f.query({source:waiting,purpose:"activate",execution:"waiting-execution",completionRequired:true})[0].safe,true);
  f.serviceWorker.emit("message",{source:waiting,data:{type:"FRWF_PWA_UPDATE_COMMIT",token:"token-a",execution:"waiting-execution"}});
  replyWaiting();await turn();await turn();
  assert.equal(f.controller.snapshot().admission,"ready");assert.equal(starts,0);assert.equal(f.controller.canNavigate(),false);
  waiting.state="activated";waiting.emit("statechange");assert.equal(f.controller.snapshot().reloadReady,true);
  assert.equal(f.calls.includes("reload"),false,"the retained cold route must survive through explicit reload");
});

test("owner changes and failed admission never grant startup through an earlier idle response",async t=>{
  let replyFirst,replyNext;
  const f=fixture({onAdmission(_message,[port],reply){replyFirst=()=>reply(port,{ok:true,admission:{ready:true,compatible:true}});}});
  t.after(()=>f.controller.dispose());let starts=0;f.controller.whenReady(()=>starts++);
  await turn();
  const next=new Events();next.state="activated";next.postMessage=(_message,[port])=>{replyNext=value=>{port.postMessage(value);port.close();};};
  f.serviceWorker.controller=next;replyFirst();await turn();await turn();assert(replyNext);assert.equal(starts,0);
  replyNext({ok:false});await turn();await turn();
  assert.equal(f.controller.snapshot().admission,"error");assert.equal(f.controller.canNavigate(),false);assert.equal(starts,0);
  const retry=f.controller.recoverPending();await turn();replyNext({ok:true,admission:{ready:true,compatible:true}});await retry;
  assert.equal(starts,1);assert.equal(f.controller.canNavigate(),true);
});

test("late clear completion arriving before the admission reply resumes the retained route once",async t=>{
  let completeAdmission;
  const f=fixture({onAdmission(_message,[port],reply){completeAdmission=()=>reply(port,{ok:true,admission:{ready:true,compatible:true}});}});
  t.after(()=>f.controller.dispose());let starts=0;f.controller.whenReady(()=>starts++);await turn();
  f.query({purpose:"clear",execution:"active-execution",completionRequired:true});
  f.serviceWorker.emit("message",{source:f.worker,data:{type:"FRWF_PWA_UPDATE_RELEASE",token:"token-a",execution:"active-execution"}});
  assert.equal(starts,0);completeAdmission();await turn();await turn();
  assert.equal(starts,1);f.controller.refresh();assert.equal(starts,1);
});

test("peer admission distinguishes held maintenance from an ordinary active match",async t=>{
  for(const purpose of ["clear","activate"]) {
    const f=fixture();t.after(()=>f.controller.dispose());await f.ready();
    const replies=[];
    const probe=source=>f.serviceWorker.emit("message",{source,data:{type:"FRWF_PWA_BARRIER_QUERY",token:"probe"},
      ports:[{postMessage:value=>replies.push(value),close(){}}]});
    f.idle(false);probe(f.worker);assert.equal(replies.at(-1).blocked,false);
    probe({});assert.equal(replies.length,1,"only a registered worker can inspect held ownership");
    f.idle(true);f.query({purpose,execution:"retired-execution"});probe(f.worker);
    assert.equal(replies.at(-1).blocked,true);assert.deepEqual(replies.at(-1).operation,{purpose,token:"token-a",execution:"retired-execution"});
  }
});

test("an activated old page still requires its own reload but does not block a freshly updated peer",async t=>{
  const f=fixture();t.after(()=>f.controller.dispose());await f.ready();
  const waiting=new Events();waiting.state="installed";f.registration.waiting=waiting;
  f.query({source:waiting,purpose:"activate",execution:"next-worker"});
  f.serviceWorker.emit("message",{source:waiting,data:{type:"FRWF_PWA_UPDATE_COMMIT",token:"token-a",execution:"next-worker"}});
  const replies=[];
  const probe=()=>f.serviceWorker.emit("message",{source:waiting,data:{type:"FRWF_PWA_BARRIER_QUERY",token:"peer"},
    ports:[{postMessage:value=>replies.push(value),close(){}}]});
  probe();assert.equal(replies.at(-1).blocked,true,"activation itself has not finished");
  waiting.state="activated";waiting.emit("statechange");probe();
  assert.equal(replies.at(-1).blocked,false,"finished activation must not deadlock peer reload order");
  assert.equal(f.controller.canNavigate(),false);assert.equal(f.controller.snapshot().reloadReady,true);
  assert.equal(f.calls.includes("reload"),false);
});

test("busy deep links adopt an existing registration without starting setup and vote busy promptly",async t=>{
  const f=fixture({adopt:true});t.after(()=>f.controller.dispose());f.idle(false);f.controller.refresh();
  const waiting=new Events();f.registration.waiting=waiting;
  await turn();await turn();
  assert.equal(f.controller.snapshot().registered,true);
  assert.equal(f.calls.some(call=>Array.isArray(call)&&call[0]==="register"),false);
  assert.deepEqual(f.query({source:waiting}),[{safe:false,token:"token-a"}]);
});

test("failed offline setup can be retried explicitly without reloading the game",async t=>{
  const f=fixture();t.after(()=>f.controller.dispose());
  f.serviceWorker.register=async()=>{throw Error("Network unavailable");};await f.ready();
  assert.equal(f.controller.snapshot().registration,"error");assert.equal(f.controller.snapshot().registered,false);
  f.serviceWorker.register=async()=>f.registration;
  await f.controller.checkUpdate();await f.ready();
  assert.equal(f.controller.snapshot().registered,true);assert.equal(f.controller.snapshot().error,"");
});

test("a rejected first installation exposes an accessible setup retry instead of a dead registration",async t=>{
  const f=fixture();t.after(()=>f.controller.dispose());
  const installing=new Events();installing.state="installing";installing.postMessage=f.worker.postMessage;
  f.registration.installing=installing;f.registration.active=null;f.serviceWorker.controller=null;
  await f.ready();assert.equal(f.controller.snapshot().registered,true);
  installing.state="redundant";installing.emit("statechange");
  assert.equal(f.controller.snapshot().registered,false);assert.equal(f.controller.snapshot().registration,"error");
  assert.match(f.controller.snapshot().error,/Retry offline setup/);
  f.registration.installing=null;f.registration.active=f.worker;
  await f.controller.checkUpdate();await f.ready();
  assert.equal(f.controller.snapshot().registered,true);assert.equal(f.controller.snapshot().registration,"ready");
});

test("entering a match cancels an installing worker even before the first controller exists",async t=>{
  const f=fixture();t.after(()=>f.controller.dispose());
  const installing=new Events();installing.state="installing";installing.postMessage=f.worker.postMessage;
  f.registration.installing=installing;f.registration.active=null;f.serviceWorker.controller=null;
  await f.ready();assert.equal(f.calls.includes("FRWF_PWA_CANCEL"),false);
  f.idle(false);f.controller.refresh();f.controller.refresh();await turn();await turn();
  assert.equal(f.calls.filter(call=>call==="FRWF_PWA_CANCEL").length,1);
});

test("natural first activation clears the temporary waiting update action",async t=>{
  const f=fixture();t.after(()=>f.controller.dispose());
  const installing=new Events();installing.state="installing";installing.postMessage=f.worker.postMessage;
  f.registration.installing=installing;await f.ready();
  f.registration.waiting=installing;installing.state="installed";installing.emit("statechange");
  assert.equal(f.controller.snapshot().update,"available");
  f.registration.waiting=null;f.registration.active=installing;installing.state="activated";installing.emit("statechange");
  assert.equal(f.controller.snapshot().update,"none");
});

test("stale status snapshots cannot restore removed files during or after local and peer cleanup",async t=>{
  for(const phase of ["local-start","local-finished","peer-start","peer-finished"]) {
    const pending=[];let hold=false,finishClear,finishPeer;
    const partial={ready:false,completed:1,total:5,bytes:10,totalBytes:50,downloading:false};
    const f=fixture({onWorkerMessage(message,[port],reply){
      if(message.type==="FRWF_PWA_STATUS"&&hold)pending.push(value=>reply(port,value));
      else if(message.type==="FRWF_PWA_CLEAR")finishClear=()=>reply(port,{ok:true,build:"build-a",status:partial});
      else reply(port,{ok:true,build:"build-a",status:partial});
    }});t.after(()=>f.controller.dispose());await f.ready();hold=true;
    const earlier=f.controller.status();assert.equal(pending.length,1);
    let clearing;
    if(phase.startsWith("peer-")) {
      const otherWorker=new Events();f.registration.waiting=otherWorker;
      assert(f.query({source:otherWorker,purpose:"clear",execution:"peer-worker"})[0].safe);
      finishPeer=async()=>{
        f.serviceWorker.emit("message",{source:otherWorker,data:{type:"FRWF_PWA_UPDATE_RELEASE",token:"token-a",execution:"peer-worker"}});
        assert.equal(pending.length,2);
        pending[1]({ok:true,build:"build-a",status:partial});await turn();await turn();
      };
      if(phase==="peer-finished")await finishPeer();
    } else {
      clearing=f.controller.clearOffline();assert(finishClear);
      if(phase==="local-finished"){finishClear();await clearing;}
    }
    pending[0]({ok:true,build:"stale-build",status:{...partial,ready:true,completed:5,bytes:50}});
    await earlier;
    assert.equal(f.controller.snapshot().offline.ready,false,phase);
    assert.equal(f.controller.snapshot().offline.completed,1,phase);
    assert.equal(f.controller.snapshot().build,"build-a",phase);
    if(phase==="local-start"){assert(f.controller.snapshot().busy);finishClear();await clearing;}
    if(phase==="peer-start"){assert.equal(f.controller.canNavigate(),false);await finishPeer();}
    assert.equal(f.controller.snapshot().busy,false,phase);
    assert.equal(f.controller.canNavigate(),true,phase);
  }
});

test("only the newest status request may change inventory or report a status failure",async t=>{
  for(const [outcome,timing] of [["ready","after"],["error","after"],["timeout","after"],["ready","before"],["error","before"]]) {
    const pending=[];let hold=false;
    const partial={ready:false,completed:2,total:5,bytes:20,totalBytes:50,downloading:false};
    const f=fixture({onWorkerMessage(message,[port],reply){
      if(message.type==="FRWF_PWA_STATUS"&&hold)pending.push(value=>reply(port,value));
      else reply(port,{ok:true,build:"build-a",status:{...partial,completed:1,bytes:10}});
    }});t.after(()=>f.controller.dispose());await f.ready();hold=true;
    const first=f.controller.status(),latest=f.controller.status();assert.equal(pending.length,2);
    if(timing==="after"){pending[1]({ok:true,build:"current-build",status:partial});await latest;}
    if(outcome==="timeout")f.clock.fire(10_000);
    else pending[0](outcome==="error"?{ok:false,error:"Retired status failure"}
      :{ok:true,build:"stale-build",status:{...partial,ready:true,completed:5,bytes:50}});
    await first;
    if(timing==="before") {
      assert.equal(f.controller.snapshot().offline.completed,1,"an older answer cannot populate a newer pending read");
      assert.equal(f.controller.snapshot().error,"");
      pending[1]({ok:true,build:"current-build",status:partial});await latest;
    }
    assert.equal(f.controller.snapshot().offline.ready,false,outcome);
    assert.equal(f.controller.snapshot().offline.completed,2,outcome);
    assert.equal(f.controller.snapshot().build,"current-build",outcome);
    assert.equal(f.controller.snapshot().error,"",outcome);
    // A later valid scan still advances inventory after older work was discarded.
    const next=f.controller.status();pending[2]({ok:true,build:"current-build",status:{...partial,completed:3,bytes:30}});await next;
    assert.equal(f.controller.snapshot().offline.completed,3,outcome);
  }
});

test("controller changes and disposal silence retired status replies without changing update ownership",async t=>{
  for(const transition of ["controller","dispose"])for(const outcome of ["ready","error"]) {
    let hold=false,replyStatus;
    const f=fixture({onWorkerMessage(message,[port],reply){
      if(message.type==="FRWF_PWA_STATUS"&&hold)replyStatus=value=>reply(port,value);
      else reply(port,{ok:true,build:"build-a",status:{ready:false,completed:1,total:5,bytes:10,totalBytes:50,downloading:false}});
    }});t.after(()=>f.controller.dispose());await f.ready();hold=true;
    const earlier=f.controller.status();assert(replyStatus);
    if(transition==="controller") {
      const next=new Events();next.state="activated";f.serviceWorker.controller=next;f.registration.active=next;
      f.serviceWorker.emit("controllerchange");
      assert.equal(f.controller.snapshot().update,"reload");assert.equal(f.controller.canNavigate(),false);
    }else f.controller.dispose();
    const observations=f.states.length;
    replyStatus(outcome==="error"?{ok:false,error:"Retired worker failure"}
      :{ok:true,build:"retired-build",status:{ready:true,completed:5,total:5,bytes:50,totalBytes:50,downloading:false}});
    await earlier;await turn();
    assert.equal(f.controller.snapshot().build,"build-a",transition+outcome);
    assert.equal(f.controller.snapshot().offline.ready,false,transition+outcome);
    assert.equal(f.controller.snapshot().error,"",transition+outcome);
    assert.equal(f.states.length,observations,transition+outcome);
    if(transition==="controller")assert.equal(f.controller.snapshot().update,"reload");
  }
});

test("current download progress and completion supersede an earlier inventory read",async t=>{
  let hold=false,replyStatus,downloadPort;
  const partial={ready:false,completed:1,total:5,bytes:10,totalBytes:50,downloading:false};
  const f=fixture({onWorkerMessage(message,[port],reply){
    if(message.type==="FRWF_PWA_STATUS"&&hold)replyStatus=value=>reply(port,value);
    else if(message.type==="FRWF_PWA_DOWNLOAD")downloadPort=port;
    else reply(port,{ok:true,build:"build-a",status:partial});
  }});t.after(()=>f.controller.dispose());await f.ready();hold=true;
  const earlier=f.controller.status(),downloading=f.controller.download();assert(downloadPort);
  downloadPort.postMessage({type:"FRWF_PWA_PROGRESS",execution:"download-worker",build:"build-a",status:{...partial,completed:3,bytes:30,downloading:true}});
  await turn();await turn();
  replyStatus({ok:true,build:"stale-build",status:{...partial,ready:true,completed:5,bytes:50}});await earlier;
  assert.equal(f.controller.snapshot().offline.ready,false);
  assert.equal(f.controller.snapshot().offline.completed,3);
  assert.equal(f.controller.snapshot().offline.downloading,true);assert(f.controller.snapshot().busy);
  downloadPort.postMessage({done:true,ok:true,build:"build-a",status:{...partial,ready:true,completed:5,bytes:50}});downloadPort.close();
  await downloading;
  assert.equal(f.controller.snapshot().offline.ready,true);assert.equal(f.controller.snapshot().offline.downloading,false);
  assert.equal(f.controller.snapshot().build,"build-a");assert.equal(f.controller.snapshot().busy,false);
});

test("modern install is a direct request and empty success does not invent installed state",async t=>{
  let requests=0;
  const f=fixture({navigator:{install:()=>{requests++;return Promise.resolve({});}}});t.after(()=>f.controller.dispose());
  const done=f.controller.install();assert.equal(requests,1,"the call must retain its click activation");await done;
  assert.equal(f.controller.snapshot().install,"requested");assert.equal(f.controller.snapshot().installed,false);
  f.win.emit("appinstalled");f.controller.refresh();
  assert.equal(f.controller.snapshot().installed,true,"the install event survives a tab-mode refresh");
  await f.controller.install();assert.equal(requests,1);
});

test("dismissing modern installation cannot cascade into a second prompt",async t=>{
  let legacy=0;
  const f=fixture({navigator:{install:()=>Promise.reject(Object.assign(Error("dismissed"),{name:"AbortError"}))}});t.after(()=>f.controller.dispose());
  f.win.emit("beforeinstallprompt",{preventDefault(){},prompt:()=>{legacy++;return Promise.resolve();},userChoice:Promise.resolve({outcome:"accepted"})});
  await f.controller.install();assert.equal(legacy,0);assert.equal(f.controller.snapshot().install,"dismissed");
});

test("legacy installation consumes one browser event and distinguishes dismissal",async t=>{
  let prompts=0,prevented=0;
  const f=fixture();t.after(()=>f.controller.dispose());
  f.win.emit("beforeinstallprompt",{preventDefault:()=>prevented++,prompt:async()=>prompts++,userChoice:Promise.resolve({outcome:"dismissed"})});
  await f.controller.install();await f.controller.install();
  assert.equal(prevented,1);assert.equal(prompts,1);assert.equal(f.controller.snapshot().install,"guidance");
  assert.equal(f.controller.snapshot().capabilities.legacyInstall,false);
});

test("same-origin launch routing rejects arbitrary paths, credentials and unknown arguments",()=>{
  const origin="https://frwf2.ja1.io";
  assert.equal(safeLaunchURL("/?quick=1&source=pwa",origin),`${origin}/?quick=1&source=pwa`);
  assert.equal(safeLaunchURL("/?mode=training&drill=kick&format=standard&source=pwa-shortcut",origin),`${origin}/?mode=training&drill=kick&format=standard&source=pwa-shortcut`);
  for(const url of ["https://other.example/?quick=1","https://user@frwf2.ja1.io/","/api/rooms","/?redirect=https://other.example","/?room=bad","javascript:alert(1)"])
    assert.equal(safeLaunchURL(url,origin),null,url);
});

test("focus-existing launch leaves ongoing play untouched and requires a desk action",async t=>{
  let consumer;
  const f=fixture();
  // A separate environment preserves the real fixture's event and timing contracts.
  f.controller.dispose();f.win.launchQueue={setConsumer:fn=>{consumer=fn;}};
  let idle=false;
  const controller=createPwaController({env:f.env,production:true,isIdle:()=>idle,onLaunch:url=>f.launches.push(url)});
  t.after(()=>controller.dispose());
  await turn();await turn();
  consumer({targetURL:"https://frwf2.ja1.io/?quick=1"});
  assert.equal(f.launches.length,0);assert.equal(controller.snapshot().pendingLaunch,"https://frwf2.ja1.io/?quick=1");
  controller.openPendingLaunch();assert.equal(f.launches.length,0);
  idle=true;controller.refresh();assert.equal(f.launches.length,0,"returning to the desk does not silently launch a received game");
  controller.openPendingLaunch();assert.equal(f.launches.length,1);assert.equal(controller.snapshot().pendingLaunch,null);
});

test("same-URL shortcut consumes cold navigation once, then routes each later launch",async t=>{
  let consumer;
  const url="https://frwf2.ja1.io/?quick=1&source=pwa-shortcut";
  const f=fixture({window:{launchQueue:{setConsumer:fn=>{consumer=fn;}},location:{origin:"https://frwf2.ja1.io",href:url}}});
  t.after(()=>f.controller.dispose());
  f.idle(false);consumer({targetURL:url});
  assert.equal(f.controller.snapshot().pendingLaunch,null,"main already handles the initial document URL before LaunchQueue delivery");
  await f.ready();f.idle(true);consumer({targetURL:url});
  assert.deepEqual(f.launches,[url],"the same shortcut remains actionable after returning to the desk");
  f.idle(false);consumer({targetURL:url});
  assert.equal(f.controller.snapshot().pendingLaunch,url,"a later same-URL launch still waits for play to finish");
  assert.equal(f.launches.length,1);
  f.idle(true);f.controller.openPendingLaunch();assert.deepEqual(f.launches,[url,url]);
});

test("opening or dismissing a received link clears its own waiting message only",async t=>{
  for(const method of ["openPendingLaunch","dismissPendingLaunch"])for(const newerMessage of [false,true]) {
    let consumer;
    const f=fixture({window:{launchQueue:{setConsumer:fn=>{consumer=fn;}}}});
    t.after(()=>f.controller.dispose());await f.ready();f.idle(false);
    consumer({targetURL:"https://frwf2.ja1.io/?quick=1"});
    assert.match(f.controller.snapshot().message,/new FRWF2 link is waiting/);
    await f.controller.clearOffline();
    const error=f.controller.snapshot().error;assert(error);
    f.idle(true);
    if(newerMessage)await f.controller.checkUpdate();
    const message=f.controller.snapshot().message,latestError=f.controller.snapshot().error;
    f.controller[method]();
    assert.equal(f.controller.snapshot().pendingLaunch,null);
    assert.equal(f.controller.snapshot().message,newerMessage?message:"");
    assert.equal(f.controller.snapshot().error,latestError);
    assert.equal(f.launches.length,method==="openPendingLaunch"?1:0);
  }
  let consumer;
  const f=fixture({window:{launchQueue:{setConsumer:fn=>{consumer=fn;}}}});
  t.after(()=>f.controller.dispose());await f.ready();f.idle(false);
  consumer({targetURL:"https://frwf2.ja1.io/?quick=1"});f.idle(true);
  assert(f.query({purpose:"clear",execution:"maintenance-worker"})[0].safe);
  f.clock.fire(10_000);await f.controller.clearOffline();
  const before=f.controller.snapshot();
  assert.match(before.message,/removal is still pending/);assert(before.error);
  f.controller.dismissPendingLaunch();
  assert.equal(f.controller.snapshot().pendingLaunch,null);
  assert.equal(f.controller.snapshot().message,before.message);
  assert.equal(f.controller.snapshot().error,before.error);
  assert.equal(f.controller.canNavigate(),false,"dismissing a link cannot release maintenance ownership");
});

test("untrusted messages cannot lock the page or attest an idle client",async t=>{
  const f=fixture();t.after(()=>f.controller.dispose());await f.ready();
  assert.deepEqual(f.query({source:{}}),[]);assert.equal(f.controller.canNavigate(),true);
  f.idle(false);assert.deepEqual(f.query(),[{safe:false,token:"token-a"}]);assert.equal(f.controller.canNavigate(),true);
});

test("update handshake keeps navigation locked past timeout until activation actually completes",async t=>{
  const f=fixture();t.after(()=>f.controller.dispose());await f.ready();
  assert.deepEqual(f.query(),[{safe:true,token:"token-a"}]);assert.equal(f.controller.canNavigate(),false);
  assert.deepEqual(f.query({token:"different"}),[{safe:false,token:"different"}]);
  f.clock.fire(10_000);assert.equal(f.controller.canNavigate(),false);assert.deepEqual(f.locks,[true]);
  assert.equal(f.controller.snapshot().recoveryAvailable,true);
  f.serviceWorker.emit("message",{source:f.worker,data:{type:"FRWF_PWA_UPDATE_COMMIT",token:"token-a"}});
  assert.equal(f.controller.canNavigate(),false);assert.equal(f.controller.snapshot().update,"reload");
  assert.equal(f.controller.snapshot().reloadReady,true);assert.equal(f.calls.includes("reload"),false);
});

test("a peer clear participant stays locked beyond the timeout until its owning worker releases it",async t=>{
  const f=fixture();t.after(()=>f.controller.dispose());await f.ready();
  const waiting=new Events();f.registration.waiting=waiting;
  assert.equal(f.query({purpose:"clear"})[0].safe,true);
  f.clock.fire(10_000);
  assert.equal(f.controller.canNavigate(),false,"a request timeout does not finish a pending CacheStorage deletion");
  f.serviceWorker.emit("message",{source:waiting,data:{type:"FRWF_PWA_UPDATE_RELEASE",token:"token-a"}});
  assert.equal(f.controller.canNavigate(),false,"another trusted worker cannot complete this worker's transaction");
  f.serviceWorker.emit("message",{source:f.worker,data:{type:"FRWF_PWA_UPDATE_RELEASE",token:"token-a"}});
  assert.equal(f.controller.canNavigate(),true);
  assert.equal(f.controller.snapshot().offline,null,"the peer must not advertise the removed inventory before rechecking it");
  assert.match(f.controller.snapshot().message,/removal finished/);
  await turn();await turn();assert(f.controller.snapshot().offline);
});

test("an existing clear barrier can reconcile after controllerchange without authorizing play or a different operation",async t=>{
  const f=fixture();t.after(()=>f.controller.dispose());await f.ready();
  f.query({purpose:"clear",execution:"worker-before-restart"});f.clock.fire(10_000);
  f.serviceWorker.emit("controllerchange");
  assert.equal(f.query({purpose:"clear",execution:"worker-after-restart"})[0].safe,true);
  assert.equal(f.query({purpose:"clear",token:"unrelated",execution:"worker-after-restart"})[0].safe,false);
  assert.equal(f.query({purpose:"activate",execution:"worker-after-restart"})[0].safe,false);
  assert.equal(f.controller.canNavigate(),false);assert.equal(f.controller.snapshot().reloadReady,false);
  f.serviceWorker.emit("message",{source:f.worker,data:{type:"FRWF_PWA_UPDATE_RELEASE",token:"token-a",execution:"worker-before-restart"}});
  assert.equal(f.controller.canNavigate(),false,"controllerchange still requires explicit reload");
  assert.equal(f.controller.snapshot().reloadReady,true);
});

test("pending clear recovery is explicit, coalesced and requires matching identity plus a fresh inventory",async t=>{
  const recoveries=[];
  const offline={ready:false,completed:5,total:9,bytes:89,totalBytes:200,shellBytes:89,removable:false,downloading:false};
  const f=fixture({onWorkerMessage(message,[port],reply){
    if(message.type==="FRWF_PWA_RECOVER")recoveries.push({message,reply:value=>reply(port,value)});
    else reply(port,{ok:true,build:"a",status:offline});
  }});t.after(()=>f.controller.dispose());await f.ready();
  assert.deepEqual(f.query({purpose:"clear",execution:"original-worker",completionRequired:true}),[{safe:true,token:"token-a",completion:true}]);
  f.clock.fire(10_000);assert(f.controller.snapshot().recoveryAvailable);assert.equal(recoveries.length,0);
  let task=f.controller.recoverPending();f.controller.recoverPending();
  await f.controller.clearOffline();await f.controller.download();
  assert.equal(recoveries.length,1);assert.equal(f.controller.canNavigate(),false);
  assert.equal(f.calls.filter(type=>type==="FRWF_PWA_CLEAR"||type==="FRWF_PWA_DOWNLOAD").length,0);
  const identity={purpose:"clear",requestId:undefined,token:"token-a"};
  recoveries[0].reply({ok:true,operation:{...identity,state:"pending"},status:offline});await task;
  assert.equal(f.controller.canNavigate(),false);
  task=f.controller.recoverPending();recoveries[1].reply({ok:true,operation:{...identity,token:"wrong",state:"finished"},status:offline});await task;
  assert.equal(f.controller.canNavigate(),false);
  // A restarted worker may release its new vote before it has finished checking the inventory.
  f.serviceWorker.emit("message",{source:f.worker,data:{type:"FRWF_PWA_UPDATE_RELEASE",token:"token-a",execution:"restarted-worker"}});
  assert.equal(f.controller.canNavigate(),false);
  task=f.controller.recoverPending();recoveries[2].reply({ok:true,operation:{...identity,state:"interrupted"}});await task;
  assert.equal(f.controller.canNavigate(),false,"an interrupted worker must supply a rechecked inventory");
  task=f.controller.recoverPending();recoveries[3].reply({ok:true,operation:{...identity,state:"interrupted"},status:offline});await task;
  assert.equal(f.controller.canNavigate(),true);assert.equal(f.controller.snapshot().recoveryAvailable,false);
  assert.equal(f.controller.snapshot().offline.removable,false);
});

test("hidden idle clients can agree to an update while hidden matches cannot",async t=>{
  const f=fixture();t.after(()=>f.controller.dispose());await f.ready();f.doc.hidden=true;
  assert.deepEqual(f.query({purpose:"download",lock:false}),[{safe:true,token:"token-a"}]);
  f.idle(false);assert.deepEqual(f.query({purpose:"download",lock:false}),[{safe:false,token:"token-a"}]);
});

test("committed update keeps old code locked until explicit safe reload",async t=>{
  const f=fixture();t.after(()=>f.controller.dispose());await f.ready();f.query();
  f.serviceWorker.emit("message",{source:f.worker,data:{type:"FRWF_PWA_UPDATE_COMMIT",token:"wrong"}});
  assert.equal(f.controller.snapshot().update,"none");
  f.serviceWorker.emit("message",{source:f.worker,data:{type:"FRWF_PWA_UPDATE_COMMIT",token:"token-a"}});
  f.clock.fire(10_000);assert.equal(f.controller.canNavigate(),false);assert.equal(f.controller.snapshot().update,"reload");
  assert.equal(f.calls.includes("reload"),false);
  f.idle(false);f.controller.reload();assert.equal(f.calls.includes("reload"),false);
  f.idle(true);f.controller.reload();assert.equal(f.calls.at(-1),"reload");
});

test("a committed update cannot reload until its captured worker is activated or controls this page",async t=>{
  for(const confirmation of ["state","controller"]) {
    const f=fixture();t.after(()=>f.controller.dispose());await f.ready();
    const waiting=new Events();waiting.state="installed";f.registration.waiting=waiting;
    f.query({source:waiting,purpose:"activate",execution:"next-worker"});
    f.serviceWorker.emit("message",{source:waiting,data:{type:"FRWF_PWA_UPDATE_COMMIT",token:"token-a",execution:"next-worker"}});
    assert.equal(f.controller.snapshot().update,"reload");assert.equal(f.controller.canNavigate(),false);
    assert.equal(f.controller.snapshot().reloadReady,false,"skipWaiting acknowledgement is not activation completion");
    f.controller.reload();assert.equal(f.calls.includes("reload"),false);
    waiting.state="activating";waiting.emit("statechange");assert.equal(f.controller.snapshot().reloadReady,false);
    if(confirmation==="state"){waiting.state="activated";waiting.emit("statechange");}
    else {f.serviceWorker.controller=waiting;f.serviceWorker.emit("controllerchange");}
    assert.equal(f.controller.snapshot().reloadReady,true,confirmation);assert.equal(f.calls.includes("reload"),false);
    f.controller.reload();assert.equal(f.calls.at(-1),"reload");
  }
});

test("activation recovery distinguishes pending, wrong-execution and confirmed commit without reloading automatically",async t=>{
  let replyRecovery;
  const offline={ready:false,completed:5,total:9,bytes:89,totalBytes:200,shellBytes:89,removable:false,downloading:false};
  const f=fixture({onWorkerMessage(message,[port],reply){
    if(message.type==="FRWF_PWA_RECOVER")replyRecovery=value=>reply(port,value);
    else reply(port,{ok:true,build:"a",status:offline});
  }});t.after(()=>f.controller.dispose());await f.ready();
  f.query({purpose:"activate",execution:"original-worker",completionRequired:true});f.clock.fire(10_000);
  const identity={purpose:"activate",token:"token-a",requestId:undefined};
  let task=f.controller.recoverPending();replyRecovery({ok:true,operation:{...identity,state:"pending"},status:offline});await task;
  assert.equal(f.controller.canNavigate(),false);assert.equal(f.controller.snapshot().reloadReady,false);
  f.serviceWorker.emit("message",{source:f.worker,data:{type:"FRWF_PWA_UPDATE_COMMIT",token:"token-a",execution:"restarted-worker"}});
  assert.equal(f.controller.snapshot().update,"none","a stale execution cannot certify this lease");
  task=f.controller.recoverPending();replyRecovery({ok:true,operation:{...identity,state:"committed"},status:offline,execution:"restarted-worker"});await task;
  assert.equal(f.controller.canNavigate(),false);assert.equal(f.controller.snapshot().reloadReady,true);
  assert.equal(f.calls.includes("reload"),false);f.controller.reload();assert.equal(f.calls.at(-1),"reload");
});

test("an older worker's missing recovery protocol keeps the barrier and explains the close-and-reopen path",async t=>{
  const f=fixture({onWorkerMessage(message,[port],reply){
    reply(port,message.type==="FRWF_PWA_RECOVER"?{ok:false,error:"Unknown PWA request."}:{ok:true,build:"a"});
  }});t.after(()=>f.controller.dispose());await f.ready();f.query({purpose:"activate"});f.clock.fire(10_000);
  await f.controller.recoverPending();
  assert.equal(f.controller.canNavigate(),false);assert.equal(f.calls.includes("reload"),false);
  assert.match(f.controller.snapshot().error,/Close every FRWF2 window, then reopen/);
});

test("failed activation releases its handshake without locking the previous version",async t=>{
  const f=fixture();t.after(()=>f.controller.dispose());await f.ready();f.query();
  assert.equal(f.controller.canNavigate(),false);
  f.serviceWorker.emit("message",{source:f.worker,data:{type:"FRWF_PWA_UPDATE_RELEASE",token:"token-a"}});
  assert.equal(f.controller.canNavigate(),true);assert.equal(f.controller.snapshot().update,"none");
  f.controller.reload();assert.equal(f.calls.includes("reload"),false);
});

test("controllerchange cannot force a reload or certify a game session",async t=>{
  const f=fixture();t.after(()=>f.controller.dispose());await f.ready();f.idle(false);
  f.serviceWorker.emit("controllerchange");
  assert.equal(f.calls.includes("reload"),false);assert.equal(f.controller.snapshot().update,"reload");
  f.controller.reload();assert.equal(f.calls.includes("reload"),false);
});

test("controllerchange exposes reload only after its activation lease is released",async t=>{
  const f=fixture();t.after(()=>f.controller.dispose());await f.ready();f.query();
  f.serviceWorker.emit("controllerchange");
  assert.equal(f.controller.snapshot().update,"reload");assert.equal(f.controller.snapshot().reloadReady,false);
  f.controller.reload();assert.equal(f.calls.includes("reload"),false);
  f.serviceWorker.emit("message",{source:f.worker,data:{type:"FRWF_PWA_UPDATE_COMMIT",token:"token-a"}});
  assert.equal(f.controller.snapshot().reloadReady,true);
  f.controller.reload();assert.equal(f.calls.at(-1),"reload");
});

test("a denied update exposes the worker reason and leaves the current document usable",async t=>{
  const f=fixture();t.after(()=>f.controller.dispose());await f.ready();
  f.registration.waiting={postMessage(message,[port]){port.postMessage({ok:false,error:"Another FRWF2 window is playing."});port.close();}};
  await f.controller.activateUpdate();assert.match(f.controller.snapshot().error,/Another FRWF2/);assert.equal(f.controller.canNavigate(),true);
});

test("download progress stays incomplete until a complete inventory and cancels on play entry",async t=>{
  let downloadPort;
  const f=fixture({onWorkerMessage(message,[port],reply){
    if(message.type==="FRWF_PWA_DOWNLOAD") {
      downloadPort=port;port.postMessage({type:"FRWF_PWA_PROGRESS",ok:true,build:"a",status:{ready:false,completed:2,total:5,bytes:20,totalBytes:50,downloading:true}});
    } else if(message.type==="FRWF_PWA_CANCEL") {
      const status={ready:false,completed:2,total:5,bytes:20,totalBytes:50,downloading:false,canceled:true};
      reply(port,{ok:true,build:"a",status});if(downloadPort){reply(downloadPort,{done:true,ok:true,build:"a",status});downloadPort=null;}
    } else reply(port,{ok:true,build:"a",status:{ready:false,completed:1,total:5,bytes:10,totalBytes:50,downloading:false}});
  }});t.after(()=>f.controller.dispose());await f.ready();
  const task=f.controller.download();await turn();await turn();
  assert.equal(f.controller.snapshot().offline.ready,false);assert.equal(f.controller.snapshot().offline.downloading,true);
  assert.deepEqual(f.query({purpose:"download",lock:false}),[{safe:true,token:"token-a"}],"the initiating download may query its own idle document");
  assert.deepEqual(f.query(),[{safe:false,token:"token-a"}],"an older worker's active download must block update activation");
  f.idle(false);f.controller.refresh();await task;await turn();
  assert.equal(f.calls.includes("FRWF_PWA_CANCEL"),true);assert.equal(f.controller.snapshot().offline.ready,false);
  assert.equal(f.controller.snapshot().offline.completed,2);
});

test("a stalled download is canceled through its captured worker before ownership is forgotten",async t=>{
  const ports=[],cancels=[];let downloadId;
  const f=fixture({onWorkerMessage(message,[port],reply){
    if(message.type==="FRWF_PWA_DOWNLOAD"){
      downloadId=message.requestId;ports.push(port);port.postMessage({type:"FRWF_PWA_PROGRESS",execution:"download-worker",status:{ready:false,completed:2,total:5,bytes:20,totalBytes:50,downloading:true}});
    }else if(message.type==="FRWF_PWA_CANCEL"){cancels.push(message);ports.push(port);}
    else reply(port,{ok:true,build:"a"});
  }});t.after(()=>{for(const port of ports)port.close();f.controller.dispose();});await f.ready();
  const task=f.controller.download();await turn();await turn();
  const replacement=new Events();replacement.postMessage=()=>assert.fail("cancellation must use the worker that owns this download");
  f.registration.active=replacement;f.serviceWorker.controller=replacement;
  f.clock.fire(45_000);await turn();await turn();
  assert.equal(cancels.length,1,"timeout must explicitly abort the still-running transfer");
  assert.equal(f.controller.snapshot().busy,true,"a missing cancel reply must not erase pending ownership");
  assert.equal(f.controller.snapshot().offline.downloading,true);
  f.idle(false);f.controller.refresh();
  f.clock.fire(10_000);await task;
  assert.equal(f.controller.snapshot().busy,true,"failed cancellation remains recoverable");
  assert.equal(cancels[0].requestId,downloadId);assert.equal(cancels[0].execution,"download-worker");
  for(const [source,requestId,execution] of [[replacement,downloadId,"download-worker"],[f.worker,"another-download","download-worker"],[f.worker,downloadId,"another-execution"]]) {
    f.serviceWorker.emit("message",{source,data:{type:"FRWF_PWA_DOWNLOAD_FINISHED",requestId,execution}});
    assert.equal(f.controller.snapshot().busy,true);
  }
  f.serviceWorker.emit("message",{source:f.worker,data:{type:"FRWF_PWA_DOWNLOAD_FINISHED",requestId:downloadId,execution:"download-worker"}});
  assert.equal(f.controller.snapshot().busy,false);assert.equal(f.controller.snapshot().offline.downloading,false);
});

test("retired download replies cannot restore readiness or errors after confirmed cancellation and removal",async t=>{
  for(const outcome of ["ready","error","timeout"]) {
    let downloadPort,downloadId;
    const partial={ready:false,completed:1,total:5,bytes:10,totalBytes:50,downloading:false};
    const complete={...partial,ready:true,completed:5,bytes:50};
    const f=fixture({onWorkerMessage(message,[port],reply){
      if(message.type==="FRWF_PWA_DOWNLOAD"){downloadPort=port;downloadId=message.requestId;return;}
      if(message.type==="FRWF_PWA_CANCEL")return reply(port,{ok:true,operation:{purpose:"download",requestId:downloadId,state:"finished"},status:complete});
      reply(port,{ok:true,build:"build-a",status:partial});
    }});t.after(()=>{downloadPort?.close();f.controller.dispose();});await f.ready();
    const downloading=f.controller.download();await f.controller.cancelDownload();await f.controller.clearOffline();
    const cleared=f.controller.snapshot();assert.equal(cleared.offline.ready,false);assert.equal(cleared.busy,false);
    downloadPort.postMessage({type:"FRWF_PWA_PROGRESS",status:complete});await turn();await turn();
    assert.equal(f.controller.snapshot().offline.ready,false,"retired progress must be ignored");
    if(outcome==="timeout")f.clock.fire(45_000);
    else {downloadPort.postMessage(outcome==="error"?{done:true,ok:false,error:"Retired download error",status:complete}
      :{done:true,ok:true,build:"retired-build",status:complete});downloadPort.close();}
    await downloading;
    const after=f.controller.snapshot();
    assert.equal(after.offline.ready,false,outcome);assert.equal(after.busy,false,outcome);
    assert.equal(after.message,cleared.message,outcome);assert.equal(after.error,cleared.error,outcome);
    assert.equal(after.build,cleared.build,outcome);
  }
});

test("confirmed cancellation frees the download slot and retired finalizers cannot erase a newer task",async t=>{
  const downloads=[];
  const partial={ready:false,completed:1,total:5,bytes:10,totalBytes:50,downloading:false};
  const f=fixture({onWorkerMessage(message,[port],reply){
    if(message.type==="FRWF_PWA_DOWNLOAD"){downloads.push({message,port});return;}
    if(message.type==="FRWF_PWA_CANCEL")return reply(port,{ok:true,operation:{purpose:"download",requestId:message.requestId,state:"finished"},status:partial});
    reply(port,{ok:true,build:"build-a",status:partial});
  }});t.after(()=>{downloads.forEach(({port})=>port.close());f.controller.dispose();});await f.ready();
  const first=f.controller.download();await f.controller.cancelDownload();
  const second=f.controller.download();assert.equal(downloads.length,2,"a retired request cannot monopolize the next download");
  downloads[1].port.postMessage({type:"FRWF_PWA_PROGRESS",execution:"current-worker",status:{...partial,completed:3,bytes:30,downloading:true}});
  await turn();await turn();
  downloads[0].port.postMessage({done:true,ok:false,error:"Retired download failure",status:partial});downloads[0].port.close();await first;
  assert(f.controller.snapshot().busy);assert.equal(f.controller.snapshot().offline.completed,3);assert.equal(f.controller.snapshot().error,"");
  const same=f.controller.download();assert.equal(downloads.length,2,"the current download stays coalesced after the old finalizer");
  downloads[1].port.postMessage({done:true,ok:true,build:"build-a",status:{...partial,ready:true,completed:5,bytes:50}});downloads[1].port.close();
  await Promise.all([second,same]);assert.equal(f.controller.snapshot().offline.ready,true);assert.equal(f.controller.snapshot().busy,false);
});

test("late clear results cannot overwrite a newer download after exact clear completion",async t=>{
  for(const outcome of ["partial","error","timeout"]) {
    let clearPort,clearId;
    const partial={ready:false,completed:1,total:5,bytes:10,totalBytes:50,downloading:false};
    const f=fixture({onWorkerMessage(message,[port],reply){
      if(message.type==="FRWF_PWA_CLEAR"){clearPort=port;clearId=message.requestId;return;}
      reply(port,{ok:true,build:"build-a",status:message.type==="FRWF_PWA_DOWNLOAD"?{...partial,ready:true,completed:5,bytes:50}:partial});
    }});t.after(()=>{clearPort?.close();f.controller.dispose();});await f.ready();
    const clearing=f.controller.clearOffline();
    f.serviceWorker.emit("message",{source:f.worker,data:{type:"FRWF_PWA_CLEAR_FINISHED",requestId:clearId,execution:"worker-a"}});
    assert.equal(f.controller.snapshot().busy,false);await f.controller.download();
    const latest=f.controller.snapshot();assert.equal(latest.offline.ready,true);
    if(outcome==="timeout")f.clock.fire(10_000);
    else {clearPort.postMessage(outcome==="error"?{done:true,ok:false,error:"Retired clear error",status:partial}
      :{done:true,ok:true,build:"retired-build",status:partial});clearPort.close();}
    await clearing;
    const after=f.controller.snapshot();
    assert.equal(after.offline.ready,true,outcome);assert.equal(after.message,latest.message,outcome);
    assert.equal(after.error,latest.error,outcome);assert.equal(after.build,latest.build,outcome);assert.equal(after.busy,false,outcome);
  }
});

test("same-generation clear replies remain authoritative after the completion notification",async t=>{
  for(const success of [true,false]) {
    let clearPort,clearId;
    const partial={ready:false,completed:1,total:5,bytes:10,totalBytes:50,downloading:false};
    const f=fixture({onWorkerMessage(message,[port],reply){
      if(message.type==="FRWF_PWA_CLEAR"){clearPort=port;clearId=message.requestId;return;}
      reply(port,{ok:true,build:"build-a",status:{...partial,ready:true,completed:5,bytes:50}});
    }});t.after(()=>{clearPort?.close();f.controller.dispose();});await f.ready();
    const clearing=f.controller.clearOffline();
    f.serviceWorker.emit("message",{source:f.worker,data:{type:"FRWF_PWA_CLEAR_FINISHED",requestId:clearId,execution:"worker-a"}});
    assert.equal(f.controller.snapshot().busy,false);
    clearPort.postMessage({done:true,ok:success,build:"build-a",status:partial,...(!success?{error:"Storage deletion failed"}:{})});clearPort.close();
    await clearing;assert.equal(f.controller.snapshot().offline.ready,false);
    if(success)assert.match(f.controller.snapshot().message,/optional offline download was removed/);
    else assert.match(f.controller.snapshot().error,/Storage deletion failed/);
  }
});

test("unowned cancellation replies and errors cannot overwrite a subsequently started download",async t=>{
  for(const outcome of ["partial","error","timeout"]) {
    let cancelPort;
    const partial={ready:false,completed:1,total:5,bytes:10,totalBytes:50,downloading:false};
    const f=fixture({onWorkerMessage(message,[port],reply){
      if(message.type==="FRWF_PWA_CANCEL"){cancelPort=port;return;}
      reply(port,{ok:true,build:"build-a",status:message.type==="FRWF_PWA_DOWNLOAD"?{...partial,ready:true,completed:5,bytes:50}:partial});
    }});t.after(()=>{cancelPort?.close();f.controller.dispose();});await f.ready();
    const canceling=f.controller.cancelDownload();assert(cancelPort);await f.controller.download();
    const latest=f.controller.snapshot();assert.equal(latest.offline.ready,true);
    if(outcome==="timeout")f.clock.fire(10_000);
    else {cancelPort.postMessage(outcome==="error"?{ok:false,error:"Retired cancellation error",status:partial}
      :{ok:true,build:"retired-build",status:partial});cancelPort.close();}
    await canceling;
    const after=f.controller.snapshot();
    assert.equal(after.offline.ready,true,outcome);assert.equal(after.message,latest.message,outcome);
    assert.equal(after.error,latest.error,outcome);assert.equal(after.build,latest.build,outcome);
  }
});

test("peer clear boundaries retire cancellation replies that predate completed removal",async t=>{
  for(const start of ["before-lease","during-lease"])for(const outcome of ["ready","error","timeout"]) {
    let cancelPort;
    const partial={ready:false,completed:1,total:5,bytes:10,totalBytes:50,downloading:false};
    const f=fixture({onWorkerMessage(message,[port],reply){
      if(message.type==="FRWF_PWA_CANCEL"){cancelPort=port;return;}
      reply(port,{ok:true,build:"build-a",status:partial});
    }});t.after(()=>{cancelPort?.close();f.controller.dispose();});await f.ready();
    let canceling;
    if(start==="before-lease")canceling=f.controller.cancelDownload();
    const peer=new Events();f.registration.waiting=peer;
    assert(f.query({source:peer,purpose:"clear",execution:"peer-worker",requestId:"peer-clear",initiator:"other-client"})[0].safe);
    if(start==="during-lease")canceling=f.controller.cancelDownload();
    f.serviceWorker.emit("message",{source:peer,data:{type:"FRWF_PWA_UPDATE_RELEASE",token:"token-a",execution:"peer-worker"}});
    await turn();await turn();
    const cleared=f.controller.snapshot();assert.equal(cleared.offline.ready,false);assert.equal(cleared.updateLocked,false);
    if(outcome==="timeout")f.clock.fire(10_000);
    else {cancelPort.postMessage(outcome==="error"?{ok:false,error:"Retired peer cancellation error"}
      :{ok:true,build:"retired-build",status:{...partial,ready:true,completed:5,bytes:50}});cancelPort.close();}
    await canceling;
    const after=f.controller.snapshot();
    assert.equal(after.offline.ready,false,start+outcome);assert.equal(after.build,cleared.build,start+outcome);
    assert.equal(after.message,cleared.message,start+outcome);assert.equal(after.error,cleared.error,start+outcome);
  }
});

test("own clear replies keep their presentation through exact lease ownership in either identity order",async t=>{
  for(const identityOrder of ["before-lease","after-lease","after-release","completion-only"])for(const success of [true,false]) {
    let clearPort,clearId;
    const partial={ready:false,completed:1,total:5,bytes:10,totalBytes:50,downloading:false};
    const f=fixture({onWorkerMessage(message,[port],reply){
      if(message.type==="FRWF_PWA_CLEAR"){clearPort=port;clearId=message.requestId;return;}
      reply(port,{ok:true,build:"build-a",status:partial});
    }});t.after(()=>{clearPort?.close();f.controller.dispose();});await f.ready();
    const clearing=f.controller.clearOffline();
    const identify=async()=>{
      clearPort.postMessage({type:"FRWF_PWA_PROGRESS",requestId:clearId,clientId:"this-client",execution:"own-worker"});
      await turn();await turn();
    };
    if(identityOrder==="before-lease")await identify();
    assert(f.query({purpose:"clear",execution:"own-worker",requestId:clearId,initiator:"this-client"})[0].safe);
    if(identityOrder==="after-lease")await identify();
    if(identityOrder==="after-release"||identityOrder==="completion-only") {
      f.serviceWorker.emit("message",{source:f.worker,data:{type:"FRWF_PWA_UPDATE_RELEASE",token:"token-a",execution:"own-worker"}});
      if(identityOrder==="after-release")await identify();
    }
    f.serviceWorker.emit("message",{source:f.worker,data:{type:"FRWF_PWA_CLEAR_FINISHED",requestId:clearId,clientId:"this-client",execution:"own-worker"}});
    assert.equal(f.controller.snapshot().busy,false);assert.equal(f.controller.snapshot().updateLocked,false);
    clearPort.postMessage({done:true,ok:success,build:"build-a",status:partial,...(!success?{error:"Own storage result"}:{})});clearPort.close();
    await clearing;
    if(success)assert.match(f.controller.snapshot().message,/optional offline download was removed/);
    else assert.equal(f.controller.snapshot().error,"Own storage result");
    assert.equal(f.controller.snapshot().offline.ready,false);
  }
});

test("Remove offline download remains available for an earlier build's optional pack",async t=>{
  const nodes=new Map();
  const mount={classList:{add(){}},setAttribute(){},set innerHTML(_value){},querySelector(selector){
    if(!nodes.has(selector))nodes.set(selector,new Events());return nodes.get(selector);
  }};
  const f=fixture({mount,onWorkerMessage(_message,[port],reply){reply(port,{ok:true,build:"new-build",status:{
    ready:false,completed:5,total:9,bytes:89,totalBytes:200,shellReady:true,shellBytes:89,removable:true,downloading:false}});}});
  t.after(()=>f.controller.dispose());await f.ready();
  assert.equal(nodes.get("[data-pwa-clear]").disabled,false);
  assert.equal(f.controller.snapshot().offline.removable,true);
});

test("a quota failure does not advertise full offline readiness",async t=>{
  const f=fixture({onWorkerMessage(message,[port],reply){reply(port,message.type==="FRWF_PWA_DOWNLOAD"
    ?{ok:false,error:"Device storage is full.",status:{ready:false,completed:2,total:5,bytes:20,totalBytes:50,downloading:false}}
    :{ok:true,build:"a",status:{ready:false,completed:1,total:5,bytes:10,totalBytes:50,downloading:false}});}});
  t.after(()=>f.controller.dispose());await f.ready();await f.controller.download();
  assert.equal(f.controller.snapshot().offline.ready,false);assert.match(f.controller.snapshot().error,/storage is full/);
});

test("removing an old offline pack excludes a waiting worker's activation and download probes",async t=>{
  let pending;
  const f=fixture({onWorkerMessage(message,[port],reply){
    if(message.type==="FRWF_PWA_CLEAR")pending=()=>reply(port,{ok:true});
    else reply(port,{ok:true,build:"build-a"});
  }});t.after(()=>f.controller.dispose());await f.ready();
  const waiting=new Events();f.registration.waiting=waiting;
  const task=f.controller.clearOffline();
  assert.equal(f.controller.snapshot().busy,true);
  assert.deepEqual(f.query({purpose:"clear",lock:false}),[{safe:true,token:"token-a"}]);
  for(const purpose of ["activate","download","install","clear"])
    assert.deepEqual(f.query({source:waiting,purpose,lock:false}),[{safe:false,token:"token-a"}],purpose);
  pending();await task;assert.equal(f.controller.snapshot().busy,false);
  assert.deepEqual(f.query({source:waiting,purpose:"activate",lock:false}),[{safe:true,token:"token-a"}]);
});

test("a rejected own clear cannot release another client's concurrent clear lease on the same worker",async t=>{
  let removal,replyRemoval;
  const f=fixture({onWorkerMessage(message,[port],reply){
    if(message.type==="FRWF_PWA_CLEAR"){
      removal=message;replyRemoval=()=>reply(port,{ok:false,error:"Another clear is pending.",clientId:"this-client"});
      port.postMessage({type:"FRWF_PWA_PROGRESS",execution:"worker",clientId:"this-client",requestId:message.requestId});
    }else reply(port,{ok:true,build:"a"});
  }});t.after(()=>f.controller.dispose());await f.ready();
  const task=f.controller.clearOffline();await turn();await turn();
  assert.equal(f.query({purpose:"clear",token:"other-clear-token",execution:"worker",requestId:removal.requestId,initiator:"other-client"})[0].safe,true,
    "request identifiers may coincide across independently opened clients");
  f.serviceWorker.emit("message",{source:f.worker,data:{type:"FRWF_PWA_CLEAR_FINISHED",requestId:removal.requestId,execution:"worker",clientId:"this-client"}});
  replyRemoval();await task;
  assert.equal(f.controller.canNavigate(),false,"the other client's deletion is still awaiting CacheStorage");
  assert.equal(f.controller.snapshot().updateLocked,true);
  f.serviceWorker.emit("message",{source:f.worker,data:{type:"FRWF_PWA_UPDATE_RELEASE",token:"other-clear-token",execution:"worker"}});
  assert.equal(f.controller.canNavigate(),true);
});

test("activating a waiting release excludes old-worker storage mutations without rejecting its own vote",async t=>{
  const f=fixture();t.after(()=>f.controller.dispose());await f.ready();
  let pending;
  const waiting=new Events();waiting.postMessage=(_message,[port])=>{pending=()=>{port.postMessage({ok:false,error:"Fixture releases activation"});port.close();};};
  f.registration.waiting=waiting;
  const task=f.controller.activateUpdate();
  assert.equal(f.controller.snapshot().busy,true);
  assert.deepEqual(f.query({source:waiting,purpose:"activate",lock:false}),[{safe:true,token:"token-a"}]);
  for(const purpose of ["download","clear","install","activate"])
    assert.deepEqual(f.query({purpose,lock:false}),[{safe:false,token:"token-a"}],purpose);
  pending();await task;assert.equal(f.controller.snapshot().busy,false);
  assert.deepEqual(f.query({purpose:"download",lock:false}),[{safe:true,token:"token-a"}]);
});

test("a storage timeout retains its owning barrier past lease expiry until exact completion",async t=>{
  let removal,port;
  const f=fixture({onWorkerMessage(message,[channel],reply){
    if(message.type==="FRWF_PWA_CLEAR"){removal=message;port=channel;}
    else reply(channel,{ok:true,build:"build-a"});
  }});t.after(()=>{port?.close();f.controller.dispose();});await f.ready();
  const waiting=new Events();f.registration.waiting=waiting;
  const task=f.controller.clearOffline();f.query({purpose:"clear",requestId:removal.requestId,initiator:"this-client"});
  f.clock.fire(10_000);await task;
  assert.equal(f.controller.canNavigate(),false);assert.equal(f.controller.snapshot().busy,true);
  assert.deepEqual(f.query({source:waiting,purpose:"activate",lock:false}),[{safe:false,token:"token-a"}]);
  f.serviceWorker.emit("message",{source:waiting,data:{type:"FRWF_PWA_CLEAR_FINISHED",requestId:removal.requestId}});
  f.serviceWorker.emit("message",{source:f.worker,data:{type:"FRWF_PWA_CLEAR_FINISHED",requestId:"different"}});
  assert.equal(f.controller.canNavigate(),false);
  f.serviceWorker.emit("message",{source:f.worker,data:{type:"FRWF_PWA_CLEAR_FINISHED",requestId:removal.requestId,clientId:"this-client"}});
  assert.equal(f.controller.canNavigate(),true);assert.equal(f.controller.snapshot().busy,false);
});

test("storage persistence requests run only from the explicit action and report a denial",async t=>{
  const storageCalls=[];
  const f=fixture({navigator:{storage:{persist:async()=>{storageCalls.push("persist");return false;},
    persisted:async()=>false,estimate:async()=>{storageCalls.push("estimate");return {usage:40,quota:400};}}}});
  t.after(()=>f.controller.dispose());await f.ready();assert.deepEqual(storageCalls,[]);
  await f.controller.storageInfo({persist:true});assert.deepEqual(storageCalls,["persist","estimate"]);
  assert.equal(f.controller.snapshot().persistent,false);assert.match(f.controller.snapshot().message,/may remove/);
});

test("a late wake-lock grant after leaving play is released and cannot become active",async t=>{
  const grant=deferred();let requests=0,releases=0;
  const f=fixture({navigator:{wakeLock:{request:()=>{requests++;return grant.promise;}}}});
  t.after(()=>f.controller.dispose());
  f.controller.setWakeEnabled(true);await turn();assert.equal(requests,0);
  f.playing(true);f.idle(false);f.controller.refresh();await turn();assert.equal(requests,1);
  f.doc.hidden=true;f.controller.refresh();
  grant.resolve({release:async()=>{releases++;},addEventListener(){}});await turn();await turn();
  assert.equal(releases,1);assert.equal(f.controller.snapshot().wakeActive,false);
});

test("wake locks reacquire after visibility returns and stop on the desk",async t=>{
  let requests=0,releases=0;
  const f=fixture({navigator:{wakeLock:{request:async()=>{requests++;const sentinel=new Events();sentinel.release=async()=>{releases++;sentinel.emit("release");};return sentinel;}}}});
  t.after(()=>f.controller.dispose());f.playing(true);f.idle(false);f.controller.setWakeEnabled(true);await turn();await turn();
  assert.equal(requests,1);assert.equal(f.controller.snapshot().wakeActive,true);
  f.doc.hidden=true;f.controller.refresh();await turn();assert.equal(releases,1);
  f.doc.hidden=false;f.controller.refresh();await turn();await turn();assert.equal(requests,2);
  f.playing(false);f.idle(true);f.controller.refresh();await turn();assert.equal(releases,2);assert.equal(f.controller.snapshot().wakeActive,false);
});

test("installation guidance recognizes iPad desktop identification and does not dismiss Firefox",()=>{
  assert.match(installGuidance({platform:"MacIntel",maxTouchPoints:5}),/Add to Home Screen/);
  assert.match(installGuidance({platform:"MacIntel",userAgent:"Version/27 Safari/620"}),/Add to Dock/);
  assert.match(installGuidance({platform:"Win32",userAgent:"Firefox/158"}),/web-app button/);
  assert.equal(formatStorage(1024**2),"1.0 MiB");assert.equal(formatStorage(null),"Size unavailable");
});

test("dispose releases outstanding ownership and prevents a scheduled registration",async()=>{
  const f=fixture();f.controller.dispose();f.clock.fire(1000);await turn();
  assert.equal(f.calls.length,0);assert.equal(f.clock.tasks.size,0);
});


// A retained-generation redirect changes only the document URL. The original
// cold LaunchQueue target has already been consumed by main's whenReady route.
for(const [label,path] of [
  ["Quick","/?quick=1&source=pwa-shortcut"],
  ["Gym","/?gym=kick&source=pwa-shortcut"],
  ["Invite","/?room=00000000-0000-0000-0000-000000000000"],
  ["Encoded","/?quick=1&source=pwa%20shortcut"],
]) {
  test(label+" retained cold launch is consumed once and later deliveries keep normal ownership",async t=>{
    const origin="https://frwf2.ja1.io",target=origin+path,redirected=new URL(target);
    redirected.searchParams.set("__frwf_offline_build","a".repeat(24));
    let consumer;
    const f=fixture({window:{launchQueue:{setConsumer:fn=>{consumer=fn;}},location:{origin,href:redirected.href}}});
    t.after(()=>f.controller.dispose());
    f.idle(false);consumer({targetURL:target});
    assert.equal(f.controller.snapshot().pendingLaunch,null,"main already handled this cold launch");
    assert.deepEqual(f.launches,[]);
    await f.ready();f.idle(true);consumer({targetURL:target});
    assert.deepEqual(f.launches,[target]);
    f.idle(false);consumer({targetURL:target});
    assert.equal(f.controller.snapshot().pendingLaunch,target);
    assert.deepEqual(f.launches,[target]);
    f.idle(true);f.controller.openPendingLaunch();
    assert.deepEqual(f.launches,[target,target]);
  });
}
test("retained build markers are not public launch arguments or a way to swallow a different route",async t=>{
  const origin="https://frwf2.ja1.io",key="__frwf_offline_build",pin="a".repeat(24);
  for(const value of [pin,"bad"])assert.equal(safeLaunchURL("/?quick=1&"+key+"="+value,origin),null);
  for(const [suffix,target] of [[key+"=bad","1"],[key+"="+pin+"&"+key+"="+pin,"1"],[key+"="+pin,"royal"]]){
    let consumer;
    const f=fixture({window:{launchQueue:{setConsumer:fn=>{consumer=fn;}},location:{origin,href:origin+"/?quick=1&"+suffix}}});
    t.after(()=>f.controller.dispose());f.idle(false);
    consumer({targetURL:origin+"/?quick="+target});
    assert.equal(f.controller.snapshot().pendingLaunch,origin+"/?quick="+target);
    assert.deepEqual(f.launches,[]);
  }
});
