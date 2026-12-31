// tests/pwa-secondary.test.js
// Exercise entrypoint lifecycle ownership with DOM/renderer doubles, not visual qualification.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFile} from "node:fs/promises";
import {MessageChannel} from "node:worker_threads";
import {createPwaController} from "../src/pwa.js";
import {syncDeskPwa} from "../src/desk-navigation.js";
import {profiles,selectProfile,ArenaPacing} from "../src/gpu-arena-quality.js";
import {ArenaCues} from "../src/gpu-arena-cues.js";
import {mountArenaCast} from "../src/gpu-arena-cast-ui.js";
import {diagnosticReport} from "../src/gpu-arena-cast.js";

const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no});return {promise,resolve,reject};};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
class Node {
  constructor(){this.listeners=new Map();this.attributes=new Map();this.children=[];this.disabled=false;this.inert=false;this.value="";this.checked=false;this.clientWidth=960;this.textContent="";}
  addEventListener(type,callback){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(callback);}
  removeEventListener(type,callback){this.listeners.get(type)?.delete(callback);}
  async emit(type,event={}){const handlers=[...(this.listeners.get(type)??[])];if(this["on"+type])handlers.push(this["on"+type]);return Promise.all(handlers.map(callback=>callback({type,target:this,...event})));}
  append(child){this.children.push(child)}
  replaceChildren(...children){this.children=children}
  remove(){this.removed=true}
  setAttribute(name,value){this.attributes.set(name,String(value));if(name==="href")this.href=String(value)}
  getAttribute(name){return name==="href"?this.href??null:this.attributes.get(name)??null}
  removeAttribute(name){this.attributes.delete(name);if(name==="href")delete this.href}
  focus(){}
  click(){this.clicked=true}
  get selectedOptions(){return this.children.filter(child=>child.value===this.value)}
}

async function exhibitionLaunchFixture({holdAdmission=false}={}) {
  const html=await readFile(new URL("../exhibition.html",import.meta.url),"utf8");
  const nodes=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(([,id])=>[id,new Node()]));
  const main=new Node(),footer=new Node(),document=new Node();document.hidden=false;
  document.getElementById=id=>nodes.get(id)??null;
  document.querySelector=selector=>selector==="main"?main:selector==="footer"?footer:null;
  document.querySelectorAll=()=>[];
  const window=new Node(),worker=new Node(),serviceWorker=new Node(),registration=new Node();
  let consumer,admit,controller,options,starts=0,forcedBusy=false,onRefresh;
  const navigations=[],timers=new Map();let timerId=0;
  window.isSecureContext=true;
  window.location={origin:"https://frwf2.ja1.io",href:"https://frwf2.ja1.io/exhibition.html",assign:url=>navigations.push(url),reload(){}};
  window.matchMedia=()=>Object.assign(new Node(),{matches:false});
  window.launchQueue={setConsumer:fn=>{consumer=fn;}};
  worker.state="activated";
  worker.postMessage=(message,[port])=>{
    const reply=()=>{port.postMessage({ok:true,build:"fixture-build",admission:{ready:true,compatible:true},
      status:{ready:false,completed:1,total:3,bytes:10,totalBytes:30,downloading:false}});port.close();};
    if(message.admission&&holdAdmission)admit=reply;else reply();
  };
  serviceWorker.controller=worker;
  registration.active=worker;registration.waiting=null;registration.installing=null;
  serviceWorker.getRegistration=async()=>registration;
  const env={window,document,navigator:{serviceWorker,onLine:true},MessageChannel,
    setTimeout:(fn,ms)=>{const id=++timerId;timers.set(id,{fn,ms});return id;},clearTimeout:id=>timers.delete(id)};
  const source=await readFile(new URL("../src/exhibition.js",import.meta.url),"utf8");
  const prefix=source.slice(0,source.indexOf("const $ =")).replace(/^import .*;\n/gm,"").replaceAll("import.meta.env.PROD","true");
  const context=vm.createContext({document,location:window.location,start:()=>starts++,createPwaController:value=>{
    options=value;controller=createPwaController({...value,env,onState:state=>value.onState({...state,busy:forcedBusy||state.busy})});
    return {...controller,snapshot:()=>({...controller.snapshot(),busy:forcedBusy||controller.snapshot().busy}),
      refresh:()=>{onRefresh?.();controller.refresh();}};
  }});
  vm.runInContext(prefix,context,{filename:"exhibition-launch-entry.js"});
  vm.runInContext(source.slice(source.lastIndexOf("pwa.whenReady(")),context);
  await tick();await tick();await tick();
  return {nodes,html,main,footer,navigations,get starts(){return starts},get options(){return options},controller,
    receive:targetURL=>consumer({targetURL}),
    async admit(){holdAdmission=false;admit();await tick();await tick();},
    async changeController(){serviceWorker.controller=Object.assign(new Node(),{state:"activated"});await serviceWorker.emit("controllerchange");},
    blockDuringRefresh(){onRefresh=()=>{forcedBusy=true;};},
    async click(id,type="click",event={}){let prevented=false;const node=nodes.get(id);assert(node,`${id} must exist in the real HTML`);
      await node.emit(type,{...event,preventDefault:()=>{prevented=true}});
      if(!prevented&&node.href)navigations.push(node.href);return prevented;},
  };
}

async function exhibitionControlFixture() {
  const source=await readFile(new URL("../src/exhibition.js",import.meta.url),"utf8");
  const html=await readFile(new URL("../exhibition.html",import.meta.url),"utf8");
  const nodes=new Map(),controls=[];
  const regions=["main","footer","aside"].map(name=>({name,start:html.indexOf("<"+name),end:html.indexOf("</"+name+">")}));
  for(const match of html.matchAll(/<([a-z]+)\b([^>]*)>/g)) {
    const id=match[2].match(/\bid="([^"]+)"/)?.[1];if(!id)continue;
    const node=new Node();node.tagName=match[1];node.disabled=/\bdisabled(?:\s|$)/.test(match[2]);
    node.owner=regions.find(region=>match.index>region.start&&match.index<region.end)?.name;
    nodes.set(id,node);if(["button","input","select"].includes(node.tagName))controls.push(node);
  }
  // Resolve tag and ancestor selectors against the regions in the actual entry HTML.
  const document={hidden:false,getElementById:id=>nodes.get(id),querySelectorAll:selector=>controls.filter(node=>
    selector.split(",").some(part=>{const words=part.trim().split(/\s+/);
      return words.at(-1)===node.tagName&&(words.length===1||words.length===2&&words[0]===node.owner);}))};
  const context=vm.createContext({document,$:id=>nodes.get(id)});
  const helper=source.match(/^const showControls=.*;$/m)?.[0];if(helper)vm.runInContext(helper,context);
  const book=source.slice(source.indexOf("async function book("),source.indexOf("\nfunction time("));
  const capture=source.slice(source.indexOf('$("export-video").onclick=async()=>'),source.indexOf("\nsupportsAR("));
  const ownership=source.slice(source.indexOf("  if(videoCapture){",source.indexOf("function update()")),source.indexOf("\n}\nfunction clearHighlight("));
  return {nodes,controls,context,book,capture,ownership};
}

async function fixture(file) {
  const text=await readFile(new URL("../"+file+".html",import.meta.url),"utf8");
  const nodes=new Map([...text.matchAll(/\bid="([^"]+)"/g)].map(([,id])=>[id,new Node()]));
  const document=new Node();document.hidden=false;
  document.getElementById=id=>nodes.get(id)??null;
  document.body={classList:{add(){},remove(){}}};
  for(const node of nodes.values())node.style={};
  document.querySelector=selector=>document.getElementById(selector.slice(1));
  const created=[];
  document.createElement=tag=>{const node=new Node();node.tagName=tag.toUpperCase();created.push(node);return node;};
  const window=new Node(),compile=deferred(),sample=deferred();
  let pwaOptions,locked=false,renderers=0,renders=0,closed=0,enabled;
  const observations=[],downloads=[];
  const pwa={canNavigate:()=>!locked,refresh:()=>observations.push(pwaOptions.isIdle())};
  const attachPwa=options=>{pwaOptions=options;assert(options.mount,"The real entry HTML must contain the PWA mount.");return pwa;};
  class Vector3 {copy(){return this}lerp(){return this}}
  class WebGLRenderer {
    constructor(options){renderers++;assert.equal(options.antialias,true);this.domElement=new Node();this.info={render:{drawCalls:4,triangles:200}};}
    setPixelRatio(value){assert.equal(value,1)}
    setSize(width,height){this.domElement.width=width;this.domElement.height=height;}
    compileAsync(){return compile.promise}
    render(){renders++}
    dispose(){closed++}
  }
  const rendererFixture=()=>({scene:{add(){}},camera:{position:new Vector3(),lookAt(){},updateProjectionMatrix(){}},advance(){},close(){closed++}});
  const url={createObjectURL:()=>{downloads.push({idle:pwaOptions.isIdle(),locked});return "blob:diagnostics"},revokeObjectURL(){}};
  const controls={reset(){},dispose(){},dropped:0};
  const context={document,window,location:{assign(){}},navigator:{gpu:false},console,
    T:{Vector3,WebGLRenderer,ACESFilmicToneMapping:"aces",PlaneGeometry:class{dispose(){}},MeshStandardMaterial:class{dispose(){}},
      Mesh:class{constructor(geometry,material){this.geometry=geometry;this.material=material;this.rotation={};this.position={}}}},
    fixture:rendererFixture,attachPwa,AbortController,Blob,URL:url,
    setTimeout:()=>1,clearTimeout(){},requestAnimationFrame:()=>1,cancelAnimationFrame(){},
    performance:{now:()=>1},matchMedia:()=>({matches:false}),
    AudioContext:class{async resume(){}async close(){}},
    runRenderSample:()=>sample.promise,
    qualifyWebGPU:async()=>({status:"unavailable",reason:"test fixture"}),
    renderLabProfiles:{standard:[960,540]},compareRenderResults:()=>({status:"not-comparable"}),
    FixedClock:class{dropped=0;reset(){}},
    profiles,selectProfile,ArenaPacing,ArenaCues,angles:["Auto"],venues:{dome:{name:"FRWF Arena"}},
    filmDesk:()=>({close(){},stop(){},evidence:()=>null}),ArenaReview:class{},currentRules:39,
    createMatch:options=>({options,version:39,tick:0,players:[{hp:100,mode:"ready"},{hp:100,mode:"ready"}],events:[]}),
    createArenaView:async renderer=>{
      const scene=rendererFixture();
      const actors=Array.from({length:2},()=>({release(){closed++;}}));
      await renderer.compileAsync(scene.scene,scene.camera);
      renderer.render(scene.scene,scene.camera);
      return {draw:()=>renderer.render(scene.scene,scene.camera),resize(){},stats:{viewport:[960,540]},
        evidence:()=>({film:false}),close(){scene.close();for(const actor of actors)actor.release();}};
    },
    mountArenaCast,diagnosticReport,roster:[{id:"chad",name:"Chad"},{id:"dale",name:"Dale"}],
    arenaControls:(_node,active)=>{enabled=active;return controls},
    renderDimensions:()=>[960,540],summarizeFrames:()=>({}),traceSummary:()=>({}),
    soundEvents(){},muteEffects(){},
    addFightFixture:async(_scene,options={})=>({
      match:{options,version:39,tick:0,players:[{hp:100,mode:"ready",x:0,z:0},{hp:100,mode:"ready",x:1,z:1}],events:[]},
      actors:[],draw(){},close(){closed++},
    }),
    stageGpuEquipment:async()=>({draw(){},close(){closed++}}),gpuImpactFX:()=>({draw(){},close(){closed++}}),
    fighterCondition:()=>({reserve:1,caption:"Ready"}),
  };
  nodes.get("profile")&&(nodes.get("profile").value="standard");
  nodes.get("target")&&(nodes.get("target").value="60");
  nodes.get("fixture")&&(nodes.get("fixture").value="deck");
  nodes.get("backend")&&(nodes.get("backend").value="webgl");
  nodes.get("difficulty")&&(nodes.get("difficulty").value="normal");
  let source=await readFile(new URL("../src/"+file+".js",import.meta.url),"utf8");
  source=source.replace(/^import .*;\n/gm,"").replaceAll("import.meta.env.PROD","true");
  vm.runInNewContext(source,context,{filename:file+".js"});
  return {nodes,document,window,compile,sample,observations,downloads,created,
    get options(){return pwaOptions},get renderers(){return renderers},get renders(){return renders},get closed(){return closed},
    enabled:()=>enabled?.(),lock(value){locked=value;pwaOptions.onUpdateLock(value)},
  };
}

test("renderer lab stays busy through loading, cancellation and renderer disposal",async()=>{
  const f=await fixture("render-lab");assert(f.options.isIdle());
  const running=f.nodes.get("start").emit("click");
  await tick();assert.equal(f.renderers,1);assert(!f.options.isIdle());assert(f.options.isPlaying());
  f.compile.resolve();await tick();
  f.lock(true);
  await f.nodes.get("stop").emit("click");assert(!f.options.isIdle(),"cancel must not grant idle before cleanup");
  f.sample.resolve({frames:120});await running;
  assert(f.options.isIdle());assert(!f.options.isPlaying());assert(f.closed>=2);
  const html=await readFile(new URL("../render-lab.html",import.meta.url),"utf8");
  assert.match(html,/<\/div>\s*<button id="stop" disabled>Cancel<\/button>/,
    "Cancel remains reachable outside controls made inert by an unexpected update lock");
  f.lock(false);
  await f.nodes.get("download").emit("click");
  assert.deepEqual(f.downloads,[{idle:false,locked:false}],"export owns its synchronous document work");
});

test("renderer lab update lock blocks programmatic start/export and navigation even if controls are enabled",async()=>{
  const f=await fixture("render-lab");
  f.compile.resolve();f.sample.resolve({frames:120});await f.nodes.get("start").emit("click");
  const count=f.renderers;f.lock(true);assert(f.nodes.get("lab-controls").inert);
  f.nodes.get("start").disabled=false;f.nodes.get("download").disabled=false;
  await f.nodes.get("start").emit("click");await f.nodes.get("download").emit("click");
  assert.equal(f.renderers,count);assert.equal(f.downloads.length,0);
  let prevented=false;
  await f.document.emit("click",{target:{closest:()=>({href:"/"})},preventDefault:()=>{prevented=true}});
  assert(prevented);
});

test("GPU arena remains busy while paused and becomes idle only after explicit end and disposal",async()=>{
  const f=await fixture("gpu-arena");assert(f.options.isIdle());
  const starting=f.nodes.get("start").emit("click");await tick();
  assert(!f.options.isIdle());assert(!f.enabled());
  f.compile.resolve();await starting;
  assert(!f.options.isIdle(),f.nodes.get("status").textContent);assert(f.options.isPlaying());assert(f.enabled());
  await f.nodes.get("pause").emit("click");
  assert(!f.options.isIdle(),"a paused live renderer is not an idle page");assert(!f.options.isPlaying());assert(!f.enabled());
  const before=f.renders;await f.window.emit("resize");assert.equal(f.renders,before+1,"paused resize still submits a frame");
  await f.nodes.get("end").emit("click");
  assert(f.options.isIdle());assert(f.closed>=4);assert(!f.enabled());
  assert.equal(f.nodes.get("export").disabled,false,"ending retains the original diagnostic report");
  await f.nodes.get("export").emit("click");
  assert.deepEqual(f.downloads,[{idle:false,locked:false}]);
  assert(f.options.isIdle());
});

test("GPU arena update lock guards start, controls, export and navigation after idle",async()=>{
  const f=await fixture("gpu-arena");f.compile.resolve();
  await f.nodes.get("start").emit("click");await f.nodes.get("end").emit("click");
  const count=f.renderers;f.lock(true);
  assert(f.nodes.get("arena-settings").inert);assert(f.nodes.get("controls").inert);
  f.nodes.get("start").disabled=false;f.nodes.get("export").disabled=false;
  await f.nodes.get("start").emit("click");await f.nodes.get("export").emit("click");
  assert.equal(f.renderers,count);assert.equal(f.downloads.length,0);assert(!f.enabled());
  let prevented=false;await f.document.emit("click",{target:{closest:()=>({href:"/render-lab.html"})},preventDefault:()=>{prevented=true}});
  assert(prevented);
});

test("GPU arena can end an existing bout after an unexpected update lock",async()=>{
  const f=await fixture("gpu-arena");f.compile.resolve();
  await f.nodes.get("start").emit("click");assert(!f.options.isIdle());
  f.lock(true);assert(!f.enabled());
  await f.nodes.get("end").emit("click");
  assert(f.options.isIdle());assert(f.closed>=4);assert.equal(f.nodes.get("export").disabled,false);
  const html=await readFile(new URL("../gpu-arena.html",import.meta.url),"utf8");
  assert.match(html,/<\/div>\s*<button id="end" disabled>End bout<\/button>/,
    "End bout must remain outside the settings container made inert by an update lock");
});

test("exhibition waits for admission once, then retains busy ownership including paused show work",async()=>{
  const source=await readFile(new URL("../src/exhibition.js",import.meta.url),"utf8");
  const prefix=source.slice(0,source.indexOf("const $ =")).replace(/^import .*;\n/gm,"").replaceAll("import.meta.env.PROD","true");
  const nodes=new Map(),node=id=>{if(!nodes.has(id))nodes.set(id,new Node());return nodes.get(id);};
  let options,admitted,starts=0,refreshes=0,recoveries=0,reloads=0;
  const pwa={whenReady:action=>{admitted=action;},refresh:()=>refreshes++,recoverPending:()=>recoveries++,reload:()=>reloads++};
  const context=vm.createContext({document:{querySelector:node,getElementById:node},
    createPwaController:value=>{options=value;return pwa;},start:()=>starts++});
  vm.runInContext(prefix,context,{filename:"exhibition-pwa-participation.js"});
  vm.runInContext(source.slice(source.lastIndexOf("pwa.whenReady(")),context);
  assert.equal(starts,0);assert(options.isIdle());
  options.onUpdateLock(true);assert(node("main").inert);assert(node("footer").inert);
  options.onState({admission:"checking"});assert.equal(node("pwa-show-status").textContent,"Checking offline work…");
  await node("pwa-show-recover").emit("click");await node("pwa-show-reload").emit("click");
  assert.equal(recoveries,1);assert.equal(reloads,1);
  options.onUpdateLock(false);admitted();assert.equal(starts,1);assert.equal(refreshes,1);assert.equal(options.isIdle(),false);
  assert.equal(node("main").inert,false);assert.equal(node("footer").inert,false);
  const html=await readFile(new URL("../exhibition.html",import.meta.url),"utf8");
  assert.match(html,/aria-labelledby="pwa-session-heading"/);
  assert.match(html,/<a href="\/">Return to the Match desk<\/a>/);
});

test("exhibition retains a received shortcut until an explicit exit and preserves its complete route",async t=>{
  const f=await exhibitionLaunchFixture();t.after(()=>f.controller.dispose());
  assert.equal(f.starts,1);assert.equal(f.options.isIdle(),false);
  const url="https://frwf2.ja1.io/?gym=ten-kicks&source=pwa-shortcut";
  f.receive(url);
  const open=f.nodes.get("pwa-show-open");assert(open,"received-link action must exist in the real HTML");
  assert.equal(f.nodes.get("pwa-show-launch").hidden,false);assert.equal(open.href,url);
  assert.equal(open.getAttribute("aria-disabled"),"false");assert.equal(open.tabIndex,0);
  assert.equal(f.navigations.length,0);assert.equal(f.starts,1);assert.equal(f.options.isIdle(),false);
  assert.match(f.html,/<a href="\/">Return to the Match desk<\/a>/,"ordinary desk exit remains unchanged");
  const aside=f.html.slice(f.html.indexOf("<aside"));
  assert.match(aside,/id="pwa-show-open"/);assert.doesNotMatch(f.html.slice(0,f.html.indexOf("<aside")),/id="pwa-show-open"/);
  assert.equal(await f.click("pwa-show-open","click",{detail:0}),false,"a keyboard-activated link retains native navigation");
  assert.deepEqual(f.navigations,[url]);
});

test("exhibition dismisses stale links, retains later repeated launches and rejects foreign routes",async t=>{
  const f=await exhibitionLaunchFixture();t.after(()=>f.controller.dispose());
  const first="https://frwf2.ja1.io/?quick=1",second="https://frwf2.ja1.io/?quick=tag&seed=25";
  f.receive(first);f.receive("https://elsewhere.example/?quick=1");
  const open=f.nodes.get("pwa-show-open");assert(open);
  assert.equal(open.href,first);assert.equal(f.controller.snapshot().pendingLaunch,first);
  await f.click("pwa-show-dismiss");
  assert.equal(f.controller.snapshot().pendingLaunch,null);assert.equal(f.nodes.get("pwa-show-launch").hidden,true);
  assert.equal(open.getAttribute("href"),null);assert.equal(await f.click("pwa-show-open"),true);
  f.receive(first);assert.equal(open.href,first);f.receive(second);assert.equal(open.href,second);
  assert.equal(f.navigations.length,0);assert.equal(f.starts,1);assert.equal(f.options.isIdle(),false);
  assert.equal(await f.click("pwa-show-open","auxclick",{button:1}),false,"an admitted middle-click retains the current validated target");
  assert.deepEqual(f.navigations,[second]);
});

test("exhibition cannot follow received links before admission or after an unexpected update lock",async t=>{
  const f=await exhibitionLaunchFixture({holdAdmission:true});t.after(()=>f.controller.dispose());
  const url="https://frwf2.ja1.io/?quick=1";f.receive(url);
  const open=f.nodes.get("pwa-show-open");assert(open);
  assert.equal(f.starts,0);assert.equal(open.getAttribute("href"),null);
  assert.equal(open.getAttribute("aria-disabled"),"true");assert.equal(open.tabIndex,-1);
  open.href=url;assert.equal(await f.click("pwa-show-open"),true,"the handler must block a stale or programmatically restored href");
  await f.admit();assert.equal(f.starts,1);assert.equal(open.href,url);
  await f.changeController();assert.equal(f.controller.canNavigate(),false);
  assert.equal(open.getAttribute("href"),null);assert.equal(open.getAttribute("aria-disabled"),"true");
  open.href=url;assert.equal(await f.click("pwa-show-open"),true);assert.equal(f.navigations.length,0);
  open.href=url;assert.equal(await f.click("pwa-show-open","auxclick",{button:1}),true,"middle-click cannot bypass a new update lock");
  assert.equal(f.controller.snapshot().pendingLaunch,url);assert.equal(f.starts,1);
});

test("exhibition refreshes pending maintenance ownership before allowing a received-link exit",async t=>{
  const f=await exhibitionLaunchFixture();t.after(()=>f.controller.dispose());
  f.receive("https://frwf2.ja1.io/?quick=1");
  const open=f.nodes.get("pwa-show-open");assert(open);assert(open.href);
  f.blockDuringRefresh();assert.equal(await f.click("pwa-show-open"),true);
  assert.equal(open.getAttribute("href"),null);assert.equal(open.getAttribute("aria-disabled"),"true");
  assert.equal(f.navigations.length,0);assert.equal(f.options.isIdle(),false);
});

test("exhibition booking disables only show controls and preserves app controls through success and load failure",async()=>{
  for(const outcome of ["success","failure"]) {
    const f=await exhibitionControlFixture(),load=deferred(),arena={async setCard(){}};
    Object.assign(f.context,{videoRequest:0,videoCapture:null,bookId:0,loading:false,failedAt:0,clearChange(){},scout(){},cheers:{pause(){}},
      arenaRuntime:{get:()=>load.promise},options:{rules:39,ids:["chad","dale"],venue:"dome",seed:1,format:"standard"},currentRules:39,
      arena,restart(){},fighters:{chad:{name:"Chad"},dale:{name:"Dale"}},url:new URL("https://frwf2.ja1.io/exhibition.html"),
      continuous:false,shared:false,history:{replaceState(){}},m:{version:39},queueChange(){},nextSync:0,performance:{now:()=>1},
      placement(){},sourceLabel(){},localView(){},changeTimer:null,setTimeout:()=>1});
    const dismiss=f.nodes.get("pwa-show-dismiss"),recover=f.nodes.get("pwa-show-recover"),reload=f.nodes.get("pwa-show-reload");
    dismiss.disabled=false;recover.disabled=false;reload.disabled=true;
    vm.runInContext(f.book,f.context);const booking=f.context.book();
    const during={dismiss:dismiss.disabled,recover:recover.disabled,reload:reload.disabled};
    assert(f.controls.filter(node=>node.owner==="main"||node.owner==="footer").every(node=>node.disabled));
    recover.disabled=true;
    if(outcome==="success")load.resolve(arena);else load.reject(Error("Original model unavailable"));
    await booking;
    assert.deepEqual(during,{dismiss:false,recover:false,reload:true},outcome+": loading must not disable the app's dismiss/recovery controls");
    assert.equal(dismiss.disabled,false,outcome);assert.equal(recover.disabled,true,outcome);assert.equal(reload.disabled,true,outcome);
    if(outcome==="failure")assert.match(f.nodes.get("call").textContent,/Couldn’t load/);
    else assert.equal(f.nodes.get("pause").disabled,false);
  }
});

test("exhibition video capture and cleanup cannot overwrite app-owned control states",async()=>{
  for(const outcome of ["success","failure"]) {
    const f=await exhibitionControlFixture();let finish;
    Object.assign(f.context,{videoCapture:null,videoPreparing:false,highlightClip:{start:5,tick:10},loading:false,table:{session:null},
      requesting:false,advancing:false,videoSupported:()=>true,videoRequest:0,m:{options:{seed:1}},localView(){},pause(){},warmPose(){},
      recordCanvas(_canvas,options){finish=options.onDone;return {cancel(){}};},setTimeout:()=>1,clearTimeout(){}});
    f.context.update=()=>vm.runInContext(f.ownership,f.context);
    f.nodes.get("video-audio").checked=false;
    const dismiss=f.nodes.get("pwa-show-dismiss"),recover=f.nodes.get("pwa-show-recover"),reload=f.nodes.get("pwa-show-reload");
    dismiss.disabled=false;recover.disabled=false;reload.disabled=true;
    vm.runInContext(f.capture,f.context);await f.nodes.get("export-video").onclick();assert(finish);
    const during={dismiss:dismiss.disabled,recover:recover.disabled,reload:reload.disabled};
    assert.equal(f.nodes.get("seek").disabled,true,"recording still owns show transport");
    assert.equal(f.nodes.get("export-video").disabled,false,"recording cancellation stays available");
    recover.disabled=true;reload.disabled=false;
    finish(outcome==="failure"?Error("Encoder stopped"):null,null);
    assert.deepEqual(during,{dismiss:false,recover:false,reload:true},outcome+": capture must leave the PWA aside interactive");
    assert.equal(dismiss.disabled,false,outcome);assert.equal(recover.disabled,true,outcome);assert.equal(reload.disabled,false,outcome);
    assert.equal(f.context.videoCapture,null);
  }
});

async function mainNavigationFixture() {
  const source=await readFile(new URL("../src/main.js",import.meta.url),"utf8");
  const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
  const nodes=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(([,id])=>[id,new Node()]));
  const navigation=[...html.matchAll(/<button\b[^>]*\bdata-page="([^"]+)"[^>]*>/g)].map(([,page])=>{
    const node=new Node();node.dataset={page};return node;
  });
  const document=new Node(),mast=new Node();document.hidden=false;
  for(const node of [...nodes.values(),...navigation])node.classList={remove(){},toggle(){}};
  nodes.get("archive").hidden=true;nodes.get("game").hidden=true;
  document.getElementById=id=>nodes.get(id);
  document.querySelector=selector=>selector===".mast"?mast:null;
  document.querySelectorAll=selector=>selector==="[data-page]"?navigation:
    selector==='[data-page="archive"]'?navigation.filter(node=>node.dataset.page==="archive"):[];
  const window=new Node(),worker=new Node(),serviceWorker=new Node(),registration=new Node();
  window.isSecureContext=true;window.location={origin:"https://frwf2.ja1.io",href:"https://frwf2.ja1.io/"};
  window.matchMedia=()=>Object.assign(new Node(),{matches:false});
  let controller,finishAdmission,finishDownload,archiveLoads=0,nextTimer=0,feedbackCloses=0;
  const timers=new Map(),status={ready:false,completed:1,total:3,bytes:10,totalBytes:30,downloading:false};
  const reply=port=>{port.postMessage({ok:true,build:"fixture-build",admission:{ready:true,compatible:true},status});port.close();};
  worker.state="activated";
  worker.postMessage=(message,[port])=>{
    if(message.admission)finishAdmission=()=>reply(port);
    else if(message.type==="FRWF_PWA_DOWNLOAD")finishDownload=()=>reply(port);
    else reply(port);
  };
  serviceWorker.controller=worker;serviceWorker.getRegistration=async()=>registration;
  registration.active=worker;registration.waiting=null;registration.installing=null;
  const env={window,document,navigator:{serviceWorker,onLine:true},MessageChannel,
    setTimeout:(fn,ms)=>{const id=++nextTimer;timers.set(id,{fn,ms});return id;},clearTimeout:id=>timers.delete(id)};
  const context=vm.createContext({document,$:id=>nodes.get(id),location:window.location,pwa:null,syncDeskPwa,
    screen:"desk",paused:false,showing:null,updateGraphicsNotice(){},
    replayFeedback:{close(){feedbackCloses++;}},
    attachPwa:options=>{assert(options.mount);return controller=createPwaController({...options,env});},
    leave:()=>context.switchPage("desk"),fetch:async()=>{archiveLoads++;return {json:async()=>[]};}});
  const switchPage=source.slice(source.indexOf("function switchPage("),source.indexOf("\nfunction leave("));
  const openArchive=source.slice(source.indexOf("async function openArchive("),source.indexOf("\nObject.entries(venues)"));
  const handlers=source.slice(source.indexOf('for (const b of document.querySelectorAll("[data-page]"))'),source.indexOf('\n$("player").onchange'));
  const startup=source.slice(source.indexOf('$("desk").removeAttribute("inert");'),source.indexOf("if(gameplayEvidence)Object.defineProperty(window,\"frwfPwaEvidence\""))
    .replaceAll("import.meta.env.PROD","true");
  vm.runInContext([switchPage,openArchive,handlers,startup].join("\n"),context,{filename:"main-navigation-entry.js"});
  await tick();await tick();await tick();
  return {nodes,controller,archive:navigation.find(node=>node.dataset.page==="archive"),desk:navigation.find(node=>node.dataset.page==="desk"),
    get screen(){return context.screen},get archiveLoads(){return archiveLoads},
    get feedbackCloses(){return feedbackCloses},
    async admit(){assert(finishAdmission);finishAdmission();await tick();await tick();},
    finishDownload:()=>finishDownload(),
    async lock(purpose){const replies=[];await serviceWorker.emit("message",{source:worker,
      data:{type:"FRWF_PWA_IDLE_QUERY",token:purpose,purpose,lock:true},ports:[{postMessage:value=>replies.push(value),close(){}}]});
      assert.equal(replies[0]?.safe,true);},
    release:token=>serviceWorker.emit("message",{source:worker,data:{type:"FRWF_PWA_UPDATE_RELEASE",token}}),
    commit:()=>serviceWorker.emit("message",{source:worker,data:{type:"FRWF_PWA_UPDATE_COMMIT",token:"activate"}}),
  };
}

test("main Archive stays disabled while admission is checking even after the worker build is known",async t=>{
  const f=await mainNavigationFixture();t.after(()=>f.controller.dispose());
  assert.equal(f.controller.snapshot().build,"fixture-build");assert.equal(f.controller.snapshot().admission,"checking");
  assert.equal(f.archive.disabled,true,"an Archive click must not look available while its route is blocked");
  assert.equal(f.desk.disabled,false);assert.equal(f.nodes.get("controls").disabled,false);
  const closed=f.feedbackCloses;
  await f.archive.onclick();assert.equal(f.screen,"desk");assert.equal(f.archiveLoads,0,"programmatic clicks still obey admission");
  assert.equal(f.feedbackCloses,closed,"rejected navigation preserves the active feedback view");
  await f.admit();assert.equal(f.controller.snapshot().admission,"ready");assert.equal(f.archive.disabled,false);
  assert.equal(f.screen,"desk","admission does not queue a previously rejected navigation");
  await f.archive.onclick();assert.equal(f.screen,"archive");assert.equal(f.nodes.get("archive").hidden,false);assert.equal(f.archiveLoads,1);
  assert.equal(f.feedbackCloses,closed+1,"leaving gameplay closes the replay feedback view");
});

test("main Archive follows maintenance and committed update locks while retaining desk return and download navigation",async t=>{
  const f=await mainNavigationFixture();t.after(()=>f.controller.dispose());await f.admit();
  for(const purpose of ["clear","activate"]) {
    await f.archive.onclick();assert.equal(f.screen,"archive");
    await f.lock(purpose);assert.equal(f.archive.disabled,true,purpose);assert.equal(f.desk.disabled,false);
    assert.equal(f.screen,"archive","locking does not replace the current page");
    await f.desk.onclick();assert.equal(f.screen,"desk","Match desk remains reachable during maintenance");
    await f.archive.onclick();assert.equal(f.screen,"desk");
    await f.release(purpose);assert.equal(f.archive.disabled,false);assert.equal(f.screen,"desk");
  }
  const download=f.controller.download();assert.equal(f.controller.snapshot().busy,true);assert.equal(f.archive.disabled,false);
  await f.archive.onclick();assert.equal(f.screen,"archive","ordinary offline download permits page navigation");
  f.finishDownload();await download;
  await f.lock("activate");await f.commit();assert.equal(f.controller.snapshot().update,"reload");
  assert.equal(f.archive.disabled,true);await f.desk.onclick();assert.equal(f.screen,"desk");
  await f.archive.onclick();assert.equal(f.screen,"desk","committed updates retain the programmatic navigation guard");
});

test("the real main entry retains every cold URL route until admission without changing route precedence",async()=>{
  const source=await readFile(new URL("../src/main.js",import.meta.url),"utf8");
  const at=source.indexOf("pwa.whenReady(()=>{",source.indexOf("pwa=attachPwa("));
  const dispatch=source.slice(at,source.indexOf("deskPrefetch=createDeskPrefetch",at));
  const room="12345678-1234-1234-1234-123456789abc";
  for(const [search,expected] of [["?quick=1","quick"],["?quick=tag","quick"],["?gym=lesson","play"],
    ["?room="+room+"&quick=1","online"],["?film=scene","reel"],["?quick=royal","play"],
    ["?quick=rush","play"],["?wild=levels","play"],["?wild=1","wild"],["",null]]) {
    const calls=[];let ready;
    vm.runInNewContext(dispatch,{pwa:{whenReady:action=>{ready=action;}},location:{search},URLSearchParams,
      gymLessons:[{id:"lesson"}],scenes:["scene"],layouts:["tag"],
      online:value=>calls.push(["online",value]),play:value=>calls.push(["play",value]),
      gymOptions:lesson=>({lesson:lesson.id}),openReel:value=>calls.push(["reel",value]),
      card:()=>({format:"singles"}),blockParty:card=>({...card,royal:true}),wildCard:()=>calls.push(["wild"]),
      quickMatch:value=>calls.push(["quick",value])},{filename:"main-cold-route.js"});
    assert.equal(calls.length,0,search);assert(ready);ready();
    assert.equal(calls.length,expected?1:0,search);if(expected)assert.equal(calls[0][0],expected,search);
    if(search==="?gym=lesson")assert.equal(calls[0][1].lesson,"lesson");
    if(search==="?quick=rush")assert.equal(calls[0][1].opening,"rush");
    if(search==="?wild=levels")assert.equal(calls[0][1].contract,"levels");
  }
});
