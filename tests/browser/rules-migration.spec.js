import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/rules-migration.spec.js
// A genuine saved tape and ordinary desk controls switch rendering graphs
// without reloading the document or replacing the user's canvas.
import {test,expect} from "@playwright/test";
import {createMatch,step,cleanInput,currentRules} from "../../src/simulation.js";
import art from "../../src/data/visuals.json" with {type:"json"};
import {REPLAY_RETENTION_MS} from "../../src/replay-tape.js";

function savedMatTape(rules) {
  const m=createMatch({rules,mode:"training",drill:"mat",ids:["chad","dale"],venue:"dome",seed:32030});
  const neutral=cleanInput({},rules),punch=cleanInput({act:"punch"},rules);
  // The idle lead-in is part of the recording. It gives the ordinary 1x
  // playback a visible pre-contact pose without altering the browser clock.
  const changes=[[0,neutral],[90,punch],[91,neutral]];
  let command=neutral,index=0;
  while(m.phase==="live" && m.tick<360) {
    if(changes[index]?.[0]===m.tick)command=changes[index++][1];
    step(m,{0:command});
  }
  expect(m.result?.method).toBe("Drill complete");
  expect(m.events.some(event=>event.move==="elbow_drop" && event.outcome==="hit")).toBe(true);
  return {v:rules,options:m.options,changes};
}

// Observe actual Three renderers. Each wrapper calls its original exactly
// once and preserves its receiver, arguments, return value and exceptions.
function observeRenderers({tape,ids}) {
  localStorage.setItem("ringfall2.replay",JSON.stringify(tape));
  const previous=Object.getOwnPropertyDescriptor(window,"__THREE_DEVTOOLS__");
  const hub=window.__THREE_DEVTOOLS__??new EventTarget();
  if(!previous)Object.defineProperty(window,"__THREE_DEVTOOLS__",{value:hub,configurable:true});
  const records=[],errors=[];
  let firstCanvas,losses=0,finished;
  const lost=()=>losses++;
  document.addEventListener("webglcontextlost",lost,true);
  function actors(scene) {
    const found=[];
    for(const root of scene.children) {
      const names=new Set(),bones=new Set();let meshes=0,vertices=0;
      root.traverse(node=>{
        names.add(node.name);
        if(node.isBone)bones.add(node.name);
        if(node.isSkinnedMesh){meshes++;vertices+=node.geometry.attributes.position.count;}
      });
      const id=ids.find(id=>names.has(id));
      if(id && ["pelvis","chest","head","leftHand","rightHand"].every(name=>bones.has(name)))
        found.push({id,meshes,vertices});
    }
    return found;
  }
  function observe(event) {
    const renderer=event.detail;
    if(!renderer?.isWebGLRenderer || renderer.domElement?.id!=="arena")return;
    firstCanvas??=renderer.domElement;
    const row={renderer,render:renderer.render,dispose:renderer.dispose,loop:renderer.setAnimationLoop,
      id:records.length,frames:0,disposed:false,disposals:0,stoppedLoops:0,afterDispose:0,
      actors:[],drawCalls:0,triangles:0,sameCanvas:renderer.domElement===firstCanvas,
      activeAtCreation:records.filter(record=>!record.disposed).length};
    renderer.render=function(...args) {
      if(row.disposed)row.afterDispose++;
      const result=Reflect.apply(row.render,this,args);
      row.frames++;
      row.drawCalls=renderer.info.render.calls;
      row.triangles=renderer.info.render.triangles;
      try { if(row.actors.length!==ids.length && args[0]?.isScene)row.actors=actors(args[0]); }
      catch(error){errors.push(String(error));}
      return result;
    };
    renderer.setAnimationLoop=function(...args) {
      if(args[0]===null)row.stoppedLoops++;
      return Reflect.apply(row.loop,this,args);
    };
    renderer.dispose=function(...args) {
      const result=Reflect.apply(row.dispose,this,args);
      row.disposals++;row.disposed=true;row.framesAtDispose=row.frames;
      return result;
    };
    records.push(row);
  }
  const snapshot=()=>({losses,errors:[...errors],renderers:records.map(row=>({
    id:row.id,frames:row.frames,disposed:row.disposed,disposals:row.disposals,
    stoppedLoops:row.stoppedLoops,afterDispose:row.afterDispose,framesAtDispose:row.framesAtDispose,
    actors:row.actors,drawCalls:row.drawCalls,triangles:row.triangles,
    sameCanvas:row.sameCanvas,activeAtCreation:row.activeAtCreation,
  }))});
  hub.addEventListener("observe",observe);
  window.__rulesMigration={snapshot,finish(){
    if(finished)return finished;
    const active=records.findLast(row=>!row.disposed),gl=active?.renderer.getContext();
    finished={...snapshot(),contextLost:gl?.isContextLost()??null,
      glError:gl?.getError()??null,graphics:document.getElementById("graphics")?.value};
    for(const row of records) {
      row.renderer.render=row.render;
      row.renderer.dispose=row.dispose;
      row.renderer.setAnimationLoop=row.loop;
    }
    hub.removeEventListener("observe",observe);
    document.removeEventListener("webglcontextlost",lost,true);
    if(!previous && window.__THREE_DEVTOOLS__===hub)delete window.__THREE_DEVTOOLS__;
    return finished;
  }};
}

// Inspect the actual durable handoff. A successful migration removes
// the old storage key. Neither replay nor a subsequent drill may replace
// the original commands or restart the retention interval.
async function retainedTape(page) {
  const result=await page.evaluate(()=>new Promise((resolve,reject)=>{
    const request=indexedDB.open("ringfall2-replays");
    request.onupgradeneeded=()=>request.transaction.abort();
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result;
      try{
        const tx=db.transaction("tapes","readonly");
        const read=tx.objectStore("tapes").get("legacy-last");
        tx.oncomplete=()=>resolve({saved:read.result,old:localStorage.getItem("ringfall2.replay")});
        tx.onabort=()=>reject(tx.error??Error("Unable to read migrated replay"));
      }catch(error){reject(error);}
      finally{db.close();}
    };
  }));
  expect(result.old).toBeNull();
  expect(result.saved).toBeDefined();
  return result.saved;
}

async function renderedStage(page,index) {
  await expect.poll(()=>page.evaluate(index=>{
    const row=window.__rulesMigration.snapshot().renderers[index];
    return !!row && row.frames>=4 && row.actors.length===2 && row.drawCalls>0 && row.triangles>0;
  },index),{timeout:30000,message:"The actual production rigs must draw on the selected renderer"}).toBe(true);
  const state=await page.evaluate(()=>window.__rulesMigration.snapshot());
  expect(state.renderers).toHaveLength(index+1);
  expect(state.losses).toBe(0);
  expect(state.errors).toEqual([]);
  for(const [i,row] of state.renderers.entries()) {
    expect(row.sameCanvas).toBe(true);
    expect(row.activeAtCreation).toBe(0);
    expect(row.afterDispose).toBe(0);
    expect(row.actors.map(actor=>actor.id).sort()).toEqual(["chad","dale"]);
    for(const actor of row.actors){expect(actor.meshes).toBeGreaterThan(0);expect(actor.vertices).toBeGreaterThan(100);}
    if(i<index) {
      expect(row.disposals).toBe(1);
      expect(row.stoppedLoops).toBeGreaterThanOrEqual(1);
      expect(row.frames).toBe(row.framesAtDispose);
    } else {expect(row.disposed).toBe(false);expect(row.disposals).toBe(0);}
  }
}

for(const rules of [30,31,32,37,38])test(`saved rules${rules}, current rules39 and saved rules${rules} reuse one canvas with clean renderer handoffs`,async({page},testInfo)=>{
  expect(currentRules).toBe(39);
  const tape=savedMatTape(rules),errors=[],loadedModels=new Set();
  const models=tape.options.ids.map(id=>art.fighters[id].model);
  page.on("pageerror",error=>errors.push(error.message));
  page.on("console",message=>{
    if(message.type()==="error" && /WebGL|GL_INVALID|shader|THREE\./i.test(message.text()))errors.push(message.text());
  });
  page.on("response",response=>{
    const path=new URL(response.url()).pathname;
    if(models.includes(path) && response.ok())loadedModels.add(path);
  });
  await page.addInitScript(observeRenderers,{tape,ids:tape.options.ids});
  let report;
  try {
    await page.goto("/");
    const canvas=await page.locator("#arena").elementHandle();
    await openDeskSection(page,"custom-match");
    await page.getByRole("button",{name:"Last replay",exact:true}).click();
    await expect(page.locator("#overlay-kicker")).toHaveText("REPLAY · FINAL",{timeout:60000});
    await expect(page.locator("#overlay-title")).toHaveText("Drill complete");
    await renderedStage(page,0);
    const saved=await retainedTape(page);
    expect(Number.isSafeInteger(saved.createdAt)).toBe(true);
    expect(saved).toEqual({...tape,schema:1,kind:"legacy-replay",id:"legacy-last",highlights:[],
      createdAt:saved.createdAt,expiresAt:saved.createdAt+REPLAY_RETENTION_MS});
    await page.locator("#overlay-actions").getByRole("button",{name:"Match desk",exact:true}).click();

    await page.locator("[data-mode=training]").click();
    await page.locator("#player").selectOption("chad");
    await page.locator("#opponent").selectOption("dale");
    await page.locator("#drill").selectOption("inside");
    await page.locator("#start").click();
    await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
    await expect(page.locator("#coach")).toContainText("Throw");
    await renderedStage(page,1);
    await page.keyboard.press("Escape");
    await page.locator("#overlay-actions").getByRole("button",{name:"Match desk",exact:true}).click();
    expect(await retainedTape(page)).toEqual(saved);

    await page.getByRole("button",{name:"Last replay",exact:true}).click();
    await expect(page.locator("#overlay-kicker")).toHaveText("REPLAY · FINAL",{timeout:60000});
    await expect(page.locator("#overlay-title")).toHaveText("Drill complete");
    await renderedStage(page,2);
    expect(await retainedTape(page)).toEqual(saved);
    expect(await canvas.evaluate(node=>node===document.getElementById("arena"))).toBe(true);
    expect([...loadedModels].sort()).toEqual([...new Set(models)].sort());
    report=await page.evaluate(()=>window.__rulesMigration.finish());
    expect(report.graphics).toBe("auto");
    expect(report.contextLost).toBe(false);
    expect(report.glError).toBe(0);
    expect(errors).toEqual([]);
  } finally {
    report??=await page.evaluate(()=>window.__rulesMigration?.finish()).catch(error=>({observerUnavailable:String(error)}));
    await testInfo.attach("rules-migration-renderers.json",{
      body:Buffer.from(JSON.stringify({sequence:[rules,39,rules],fixture:tape,models,pageErrors:errors,report},null,2)),
      contentType:"application/json",
    });
  }
});
