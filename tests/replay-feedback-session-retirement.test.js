// tests/replay-feedback-session-retirement.test.js
import {test} from "node:test";
import assert from "node:assert/strict";
import {installReplayFeedback} from "../src/replay-feedback.js";
import {validReport} from "../src/replay-report.js";

// Host and renderer doubles: exercise the actual feedback controller and report
// contract, not native gameplay, image quality, or provider retention.
class Element {
  children=[];dataset={};value="";open=false;
  append(...items){this.children.push(...items);}
  replaceChildren(){this.children=[];}
  listeners=new Map();
  addEventListener(type,fn){this.listeners.set(type,fn);}
  emit(type){this.listeners.get(type)?.({});}
  setAttribute(k,v){this[k]=v;}
  getAttribute(k){return this[k];}
  showModal(){this.open=true;}
  close(){this.open=false;}
  checkValidity(){return true;}
  click(){}
  getContext(){return {drawImage(){},getImageData:()=>({data:[88,45,60,255]})};}
  toDataURL(){return "data:image/jpeg;base64,/9j/"+"A".repeat(160)+"/9k=";}
}
const makeCurrent=()=>({shot:{tick:20,angle:2,impact:20,start:10,end:30,playing:false,scene:"recorded"},
  clip:{event:{type:"strike",label:"Punch",outcome:"hit"}},
  frame:{events:[],players:[{id:"chad"},{id:"dale"}],options:{mode:"singles",venue:"dome"},version:39},
  online:false,quality:"high",reduced:false,blood:true,deadline:Date.now()+60000});
function host(t,measure){
  const elements=new Map(),get=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
  const $=name=>get("feedback-"+name),tap=name=>$(name).onclick();
  const globals={document:Object.assign(new Element(),{getElementById:get,createElement:()=>new Element(),body:{insertAdjacentHTML(){}}}),
    window:new Element(),Image:Element,requestAnimationFrame:fn=>queueMicrotask(fn)};
  const previous=Object.entries(globals).map(([k,v])=>{const old=globalThis[k];globalThis[k]=v;return [k,old];});
  let current=makeCurrent(),draws=0;
  const controller=installReplayFeedback({measure,current:()=>current,freeze:()=>{},restore:()=>{},draw:()=>{
    draws++;
    return {canvas:{width:375,height:690},camera:{position:{toArray:()=>[0,0,1]},
      quaternion:{toArray:()=>[0,0,0,1]},fov:50},renderer:{getContext:()=>({isContextLost:()=>false})}};
  }});
  t.after(()=>{
    controller.close(false);
    for(const [k,old] of previous)if(old===undefined)delete globalThis[k];else globalThis[k]=old;
  });
  return {$,tap,close:controller.close,retire:()=>{current=null;},replace:()=>{current=makeCurrent();},restoreCurrent:value=>{current=value;},
    draws:()=>draws,deadline:()=>current.deadline,mutate:fn=>fn(current),select:()=>$("tags").children[0].onclick()};
}
function cleared(h){
  assert.equal(h.$("panel").open,false,"stale modal must close");
  assert.equal(h.$("views").children.length,0,"stale screenshot strip must clear");
  assert.equal(h.$("note").value,"");
  assert.equal(h.$("context").textContent,"");
}
for(const action of ["save","send","more"]){
  test(`retired replay clears private feedback on ${action} without drawing or submitting`,async t=>{
    const h=host(t);let sends=0;
    t.mock.method(globalThis,"fetch",async()=>{sends++;throw Error("unexpected fetch");});
    await h.tap("open");h.select();h.$("note").value="synthetic note";
    assert.equal(h.$("views").children.length,1);
    h.retire();await h.tap(action);
    assert.equal(sends,0);assert.equal(h.draws(),1);cleared(h);
  });
}
for(const outcome of ["receipt","failure","network rejection"]){
  test(`retirement during ${outcome} clears panel and aborts the retired session`,async t=>{
    const h=host(t);let finish,fail,signal;
    t.mock.method(globalThis,"fetch",(_url,opts)=>{signal=opts.signal;return new Promise((resolve,reject)=>{finish=resolve;fail=reject;});});
    await h.tap("open");h.select();const pending=h.tap("send");
    assert.equal(h.$("send").disabled,true);h.retire();
    if(outcome==="network rejection")fail(Error("network failed"));
    else finish(outcome==="receipt"?Response.json({id:"a".repeat(64)},{status:201}):Response.json({error:"failure"},{status:500}));
    await pending;cleared(h);assert.equal(signal.aborted,true);
  });
}
test("a detached screenshot callback cannot close a replacement session",async t=>{
  const h=host(t);await h.tap("open");const old=h.$("views").children[0];
  h.close();h.replace();await h.tap("open");let prevented=false;
  old.onclick({preventDefault(){prevented=true;}});
  assert.equal(prevented,true);assert.equal(h.$("panel").open,true);
  assert.equal(h.$("views").children.length,1);
});
test("an old request completing after reopen cannot clear the replacement",async t=>{
  const h=host(t);let finish;
  t.mock.method(globalThis,"fetch",()=>new Promise(resolve=>{finish=resolve;}));
  await h.tap("open");h.select();const pending=h.tap("send");
  h.close();h.replace();await h.tap("open");
  finish(Response.json({id:"a".repeat(64)},{status:201}));await pending;
  assert.equal(h.$("panel").open,true);assert.equal(h.$("views").children.length,1);
});
test("valid expansion and explicit retry retain the original deadline and identical report",async t=>{
  const h=host(t),sent=[];
  t.mock.method(globalThis,"fetch",async(_url,opts)=>{
    sent.push(JSON.parse(opts.body));return sent.length===1?Response.json({error:"Review inbox disabled"},{status:503}):
      Response.json({id:"a".repeat(64)},{status:201});
  });
  await h.tap("open");await h.tap("more");assert.equal(h.draws(),7);assert.equal(sent.length,0);
  h.select();await h.tap("send");assert.equal(h.$("send").disabled,false);
  await h.tap("send");assert.equal(h.$("send").disabled,true);
  assert.deepEqual(sent[0],sent[1]);assert.equal(sent[0].expires,h.deadline());assert.ok(validReport(sent[0]));
  assert.equal(h.$("panel").open,true);
});

// Replay transport mutates the shot in place; reference equality alone is insufficient.
for(const [name,mutate] of [
  ["scene",c=>{c.shot.scene="another-scene";}],
  ["angle",c=>{c.shot.angle=3;}],
  ["impact",c=>{c.shot.impact++;}],
  ["bounds",c=>{c.shot.end--;}],
  ["online provenance",c=>{c.online=true;}],
  ["retention deadline",c=>{c.deadline-=1000;}]
]){
  test(`in-place ${name} drift retires feedback before capture or send`,async t=>{
    const h=host(t);let sends=0;
    t.mock.method(globalThis,"fetch",async()=>{sends++;throw Error("unexpected fetch");});
    await h.tap("open");h.select();h.mutate(mutate);
    await h.tap("more");await h.tap("send");
    assert.equal(sends,0);assert.equal(h.draws(),1);cleared(h);
  });
}

// Download URLs are application-owned private report copies, unlike files the
// viewer has already saved. Their grace period must not extend the deadline.
function downloadHost(t){
  t.mock.timers.enable({apis:["setTimeout","Date"],now:Date.now()});
  const h=host(t),created=[],revoked=[];
  t.mock.method(URL,"createObjectURL",blob=>{
    const url="blob:fixture/"+created.length;created.push({url,blob});return url;
  });
  t.mock.method(URL,"revokeObjectURL",url=>{revoked.push(url);});
  return {h,created,revoked};
}
test("closing feedback releases every pending private download URL",async t=>{
  const {h,created,revoked}=downloadHost(t);
  await h.tap("open");h.select();h.tap("save");h.tap("save");
  assert.equal(created.length,2);assert.equal(revoked.length,0);
  h.close();assert.deepEqual(revoked,created.map(x=>x.url));
  t.mock.timers.tick(10000);assert.equal(revoked.length,2);
});
test("a report download URL cannot outlive the original replay deadline",async t=>{
  const {h,created,revoked}=downloadHost(t);
  h.mutate(c=>{c.deadline=Date.now()+200;});
  await h.tap("open");h.select();h.tap("save");
  assert.equal(created.length,1);t.mock.timers.tick(199);assert.equal(revoked.length,0);
  t.mock.timers.tick(1);assert.deepEqual(revoked,[created[0].url]);cleared(h);
});
test("normal download grace releases the URL once without sending feedback",async t=>{
  const {h,created,revoked}=downloadHost(t);let sends=0;
  t.mock.method(globalThis,"fetch",async()=>{sends++;throw Error("unexpected fetch");});
  await h.tap("open");h.select();h.tap("save");
  const report=JSON.parse(await created[0].blob.text());
  assert.ok(validReport(report));assert.equal(report.expires,h.deadline());
  t.mock.timers.tick(9999);assert.equal(revoked.length,0);
  t.mock.timers.tick(1);assert.deepEqual(revoked,[created[0].url]);
  h.close();assert.equal(revoked.length,1);assert.equal(sends,0);
});
test("a failed download click releases its URL and allows retry",async t=>{
  const {h,created,revoked}=downloadHost(t);
  const click=t.mock.method(Element.prototype,"click",()=>{throw Error("download blocked");});
  await h.tap("open");h.select();assert.doesNotThrow(()=>h.tap("save"));
  assert.deepEqual(revoked,[created[0].url]);assert.match(h.$("status").textContent,/download/i);
  click.mock.restore();h.tap("save");assert.equal(created.length,2);
  assert.match(h.$("status").textContent,/Download requested/);
});

// Native dialog.close() queues a close event independently of the controller.
test("native dialog closure retires screenshots, downloads and pending submission",async t=>{
  const {h,created,revoked}=downloadHost(t);let finish,signal;
  t.mock.method(globalThis,"fetch",(_url,opts)=>{signal=opts.signal;return new Promise(resolve=>{finish=resolve;});});
  await h.tap("open");h.select();h.tap("save");const pending=h.tap("send");
  h.$("panel").close();h.$("panel").emit("close");
  assert.deepEqual(revoked,created.map(x=>x.url));assert.equal(signal.aborted,true);cleared(h);
  finish(Response.json({id:"a".repeat(64)},{status:201}));await pending;cleared(h);
});
test("a closed dialog cannot submit before its queued close event",async t=>{
  const h=host(t);let sends=0;
  t.mock.method(globalThis,"fetch",async()=>{sends++;throw Error("unexpected fetch");});
  await h.tap("open");h.select();h.$("panel").close();
  await h.tap("send");assert.equal(sends,0);cleared(h);
});
test("a queued close event cannot retire a reopened dialog",async t=>{
  const h=host(t);await h.tap("open");h.close();h.replace();await h.tap("open");
  h.$("panel").emit("close");assert.equal(h.$("panel").open,true);
  assert.equal(h.$("views").children.length,1);
});

test("reopening before native close event retires prior downloads and submission",async t=>{
  const {h,created,revoked}=downloadHost(t);let finish,signal;
  t.mock.method(globalThis,"fetch",(_url,opts)=>{signal=opts.signal;return new Promise(resolve=>{finish=resolve;});});
  await h.tap("open");h.select();h.tap("save");const pending=h.tap("send");
  h.$("panel").close();h.replace();h.mutate(c=>{c.shot.tick=21;});
  await h.tap("open");
  const reopened=h.$("panel").open;
  const aborted=signal.aborted;
  const released=[...revoked];
  h.$("panel").emit("close");
  finish(Response.json({id:"a".repeat(64)},{status:201}));await pending;
  assert.equal(reopened,true);assert.equal(aborted,true);
  assert.deepEqual(released,created.map(x=>x.url));
  assert.equal(h.$("panel").open,true);assert.equal(h.$("views").children.length,1);
  assert.match(h.$("context").textContent,/F 21/);
});
test("repeated open does not replace a still-open report",async t=>{
  const h=host(t);await h.tap("open");h.$("note").value="keep this";
  await h.tap("open");assert.equal(h.draws(),1);
  assert.equal(h.$("note").value,"keep this");assert.equal(h.$("panel").open,true);
});

// A cached page can suspend its timers and retain a live document. Do not
// preserve application-owned private feedback across navigation.
test("pagehide retires private feedback and aborts an in-flight submission",async t=>{
  const {h,created,revoked}=downloadHost(t);let finish,signal;
  t.mock.method(globalThis,"fetch",(_url,opts)=>{signal=opts.signal;return new Promise(resolve=>{finish=resolve;});});
  await h.tap("open");h.select();h.tap("save");const pending=h.tap("send");
  window.emit("pagehide");
  const released=[...revoked],aborted=signal.aborted,closed=!h.$("panel").open;
  finish(Response.json({id:"a".repeat(64)},{status:201}));await pending;
  assert.deepEqual(released,created.map(x=>x.url));assert.equal(aborted,true);
  assert.equal(closed,true);cleared(h);
});
test("pagehide retirement allows a fresh report without inheriting observations",async t=>{
  const h=host(t);await h.tap("open");h.select();h.$("note").value="previous report";
  window.emit("pagehide");window.emit("pagehide");
  const retired=!h.$("panel").open;
  await h.tap("open");
  assert.equal(retired,true);assert.equal(h.draws(),2);
  assert.equal(h.$("panel").open,true);assert.equal(h.$("note").value,"");
  assert.equal(h.$("tags").children[0].getAttribute("aria-pressed"),"false");
});

// Background tabs can suspend timer delivery. Recheck the original deadline
// and replay identity synchronously on visibility transitions.
test("visibility resumption retires expired private feedback before delayed timers",async t=>{
  const {h,created,revoked}=downloadHost(t);
  h.mutate(c=>{c.deadline=Date.now()+200;});
  await h.tap("open");h.select();h.tap("save");
  document.visibilityState="hidden";document.emit("visibilitychange");
  assert.equal(h.$("panel").open,true);
  t.mock.timers.setTime(Date.now()+201);
  document.visibilityState="visible";document.emit("visibilitychange");
  assert.deepEqual(revoked,created.map(x=>x.url));cleared(h);
});
test("visibility resumption retires changed replay context without submitting",async t=>{
  const h=host(t);await h.tap("open");h.select();
  document.visibilityState="hidden";document.emit("visibilitychange");
  h.mutate(c=>{c.shot.scene="another-scene";});
  document.visibilityState="visible";document.emit("visibilitychange");
  cleared(h);assert.equal(h.draws(),1);
});
test("visibility transitions preserve valid observations and original expiry",async t=>{
  const h=host(t);await h.tap("open");h.select();h.$("note").value="keep observation";
  document.visibilityState="hidden";document.emit("visibilitychange");
  document.visibilityState="visible";document.emit("visibilitychange");
  assert.equal(h.$("panel").open,true);assert.equal(h.draws(),1);
  assert.equal(h.$("note").value,"keep observation");
  assert.equal(h.$("tags").children[0].getAttribute("aria-pressed"),"true");
});

// Repeated open must distinguish a valid active report from stale private data.
test("repeated open replaces an in-place changed replay context",async t=>{
  const h=host(t);await h.tap("open");h.select();h.$("note").value="old observation";
  h.mutate(c=>{c.shot.tick=21;});await h.tap("open");
  assert.equal(h.draws(),2);assert.match(h.$("context").textContent,/F 21/);
  assert.equal(h.$("note").value,"");assert.equal(h.$("panel").open,true);
});
test("repeated open retires private feedback when the replay is gone",async t=>{
  const h=host(t);await h.tap("open");h.retire();await h.tap("open");
  assert.equal(h.draws(),1);cleared(h);
});
test("repeated open retires expired downloads even before timers fire",async t=>{
  const {h,created,revoked}=downloadHost(t);
  h.mutate(c=>{c.deadline=Date.now()+200;});await h.tap("open");h.select();h.tap("save");
  t.mock.timers.setTime(Date.now()+201);await h.tap("open");
  assert.deepEqual(revoked,created.map(x=>x.url));assert.equal(h.draws(),1);cleared(h);
});

// Render settings are part of the evidence projection. Do not mix views from
// changed quality, motion or blood settings with the original report metadata.
for(const [name,mutate] of [
  ["quality",c=>{c.quality="low";}],
  ["reduced motion",c=>{c.reduced=true;}],
  ["blood setting",c=>{c.blood=false;}]
]){
  test(`changed ${name} retires feedback before adding views or sending`,async t=>{
    const h=host(t);let sends=0;
    t.mock.method(globalThis,"fetch",async()=>{sends++;throw Error("unexpected fetch");});
    await h.tap("open");h.select();h.mutate(mutate);
    await h.tap("more");await h.tap("send");
    assert.equal(sends,0);assert.equal(h.draws(),1);cleared(h);
  });
}

// Projection is optional evidence: malformed rig measurements must not poison
// an otherwise valid screenshot report or leak a mismatched actor mapping.
const rigActor=()=>({landmarks:Array.from({length:6},()=>({view:[1,2,3],ndc:[4,5,6]}))});
for(const [name,measure,expected] of [
  ["valid",()=>({actors:[rigActor(),rigActor()]}),2],
  ["missing",()=>undefined,0],
  ["nonfinite",()=>{const actor=rigActor();actor.landmarks[0].ndc[0]=NaN;return {actors:[actor]};},0],
  ["incomplete",()=>({actors:[{landmarks:rigActor().landmarks.slice(0,5)}]}),0],
  ["extra actors",()=>({actors:[rigActor(),rigActor(),rigActor()]}),0],
  ["mixed valid and malformed",()=>({actors:[rigActor(),{landmarks:[]}]}),0]
]){
  test(`optional ${name} projection preserves a submittable screenshot`,async t=>{
    const h=host(t,measure),sent=[];
    t.mock.method(globalThis,"fetch",async(_url,opts)=>{
      sent.push(JSON.parse(opts.body));return Response.json({id:"a".repeat(64)},{status:201});
    });
    await h.tap("open");h.select();await h.tap("send");
    assert.equal(sent.length,1,"optional rig data must not block explicit feedback");
    assert.ok(validReport(sent[0]));assert.equal(sent[0].views[0].landmarks.length,expected);
    if(expected)assert.deepEqual(sent[0].views[0].landmarks[0],rigActor().landmarks.flatMap(p=>[...p.view,...p.ndc]));
  });
}
test("online capture never invokes local rig measurement",async t=>{
  let calls=0;const h=host(t,()=>{calls++;return {actors:[rigActor()]};}),sent=[];
  h.mutate(c=>{c.online=true;});
  t.mock.method(globalThis,"fetch",async(_url,opts)=>{
    sent.push(JSON.parse(opts.body));return Response.json({id:"a".repeat(64)},{status:201});
  });
  await h.tap("open");h.select();await h.tap("send");
  assert.equal(calls,0);assert.equal(sent.length,1);assert.deepEqual(sent[0].views[0].landmarks,[]);
});

// The page-memory draft is private feedback, not an indefinitely reusable note.
function typeDraft(h){h.select();h.$("note").value="synthetic observation";h.$("rating").value="4";}
function emptyDraft(h){assert.equal(h.$("note").value,"");assert.equal(h.$("rating").value,"");assert.equal(h.$("tags").children[0].getAttribute("aria-pressed"),"false");}
test("ordinary close and reopen preserves same-frame unsent observations",async t=>{
  const h=host(t);await h.tap("open");typeDraft(h);h.close();await h.tap("open");
  assert.equal(h.$("note").value,"synthetic observation");assert.equal(h.$("rating").value,"4");assert.equal(h.$("tags").children[0].getAttribute("aria-pressed"),"true");
});
test("a different replay with identical frame metadata never inherits a draft",async t=>{
  const h=host(t);await h.tap("open");typeDraft(h);h.close();h.replace();await h.tap("open");emptyDraft(h);
});
test("pagehide clears the draft even after the dialog was closed",async t=>{
  const h=host(t);await h.tap("open");typeDraft(h);h.close();window.emit("pagehide");await h.tap("open");emptyDraft(h);
});
test("closed draft cannot survive its original deadline even if timers were suspended",async t=>{
  const {h}=downloadHost(t);h.mutate(c=>{c.deadline=Date.now()+200;});
  await h.tap("open");typeDraft(h);h.close();t.mock.timers.setTime(Date.now()+201);
  h.mutate(c=>{c.deadline=Date.now()+60000;});await h.tap("open");emptyDraft(h);
});
test("an expired active session does not preserve its private draft",async t=>{
  const {h}=downloadHost(t);h.mutate(c=>{c.deadline=Date.now()+200;});
  await h.tap("open");typeDraft(h);t.mock.timers.tick(200);cleared(h);
  h.mutate(c=>{c.deadline=Date.now()+60000;});await h.tap("open");emptyDraft(h);
});
test("restored draft cannot extend the initial deadline when no replay deadline was supplied",async t=>{
  const {h,created}=downloadHost(t);h.mutate(c=>{c.deadline=undefined;});
  await h.tap("open");typeDraft(h);h.tap("save");const first=JSON.parse(await created[0].blob.text());
  h.close();t.mock.timers.tick(1000);await h.tap("open");h.tap("save");const second=JSON.parse(await created[1].blob.text());
  assert.equal(second.expires,first.expires);assert.equal(second.note,first.note);
});

// A saved observation describes the original rendering, not just its tick.
for(const [name,mutate] of [
  ["quality",c=>{c.quality="low";}],
  ["reduced motion",c=>{c.reduced=true;}],
  ["blood setting",c=>{c.blood=false;}]
]){
  test(`closed draft cannot migrate across changed ${name}`,async t=>{
    const h=host(t);await h.tap("open");typeDraft(h);h.close();
    h.mutate(mutate);await h.tap("open");
    emptyDraft(h);assert.equal(h.$("panel").open,true);
  });
}
test("a retired replay cannot restore an abandoned observation if its object returns",async t=>{
  const h=host(t);await h.tap("open");typeDraft(h);
  let original;h.mutate(c=>{original=c;});h.retire();
  // Admission must discard private feedback, not convert it into a draft.
  await h.tap("more");cleared(h);
  h.restoreCurrent(original);await h.tap("open");emptyDraft(h);
});

test("explicit replay exit discards an open observation instead of drafting it",async t=>{
  const h=host(t);await h.tap("open");typeDraft(h);h.close(false);
  await h.tap("open");emptyDraft(h);
});
test("explicit replay exit discards an already-closed observation draft",async t=>{
  const h=host(t);await h.tap("open");typeDraft(h);h.close();h.close(false);
  await h.tap("open");emptyDraft(h);
});
test("native closure of a still-current replay preserves a valid observation draft",async t=>{
  const h=host(t);await h.tap("open");typeDraft(h);
  h.$("panel").close();h.$("panel").emit("close");await h.tap("open");
  assert.equal(h.$("note").value,"synthetic observation");
  assert.equal(h.$("rating").value,"4");
  assert.equal(h.$("tags").children[0].getAttribute("aria-pressed"),"true");
});
