// tests/pwa-secondary.test.js
// Exercise entrypoint lifecycle ownership with DOM/renderer doubles, not visual qualification.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFile} from "node:fs/promises";

const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no});return {promise,resolve,reject};};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
class Node {
  constructor(){this.listeners=new Map();this.children=[];this.disabled=false;this.inert=false;this.value="";this.checked=false;this.clientWidth=960;this.textContent="";}
  addEventListener(type,callback){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(callback);}
  removeEventListener(type,callback){this.listeners.get(type)?.delete(callback);}
  async emit(type,event={}){const handlers=[...(this.listeners.get(type)??[])];if(this["on"+type])handlers.push(this["on"+type]);return Promise.all(handlers.map(callback=>callback({type,target:this,...event})));}
  append(child){this.children.push(child)}
  replaceChildren(...children){this.children=children}
  remove(){this.removed=true}
  focus(){}
  click(){this.clicked=true}
  get selectedOptions(){return this.children.filter(child=>child.value===this.value)}
}

async function fixture(file) {
  const text=await readFile(new URL("../"+file+".html",import.meta.url),"utf8");
  const nodes=new Map([...text.matchAll(/\bid="([^"]+)"/g)].map(([,id])=>[id,new Node()]));
  const document=new Node();document.hidden=false;
  document.getElementById=id=>nodes.get(id)??null;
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
    roster:[{id:"chad",name:"Chad"},{id:"dale",name:"Dale"}],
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
  assert(!f.options.isIdle());assert(f.options.isPlaying());assert(f.enabled());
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
