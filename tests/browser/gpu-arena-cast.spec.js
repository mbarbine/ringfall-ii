import {test,expect} from "@playwright/test";
import {readFile} from "node:fs/promises";
import {royals,royalPortraits} from "../../src/royal-card.js";

const fixtureA={name:"Violet Comet",base:"chelsea",motion:"mondo",build:"ironman",color:"#be1243",trim:"#c6e4fb"};
const fixtureB={name:"Orbit Seventeen",base:"chelsea",motion:"vex",build:"flyer",color:"#524773",trim:"#ffcb69"};
async function open(page){
 const errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 page.on("request",request=>{
  if(/\/api\/wrestlers|violet|comet|orbit%20seventeen|seventeen/i.test(request.url()))errors.push("Unexpected wrestler request");
 });
 await page.goto("/gpu-arena.html");
 await expect(page.locator("#arena-settings")).not.toHaveAttribute("inert","");
 await expect(page.locator("#player")).toHaveValue("chad");
 await expect(page.locator("#rival")).toHaveValue("dale");
 return errors;
}
async function draft(page,key,design){
 await page.locator("#"+key).selectOption("custom");
 for(const [field,value] of Object.entries(design)){
  const control=page.locator("#"+key+"-"+field);
  if(["base","motion","build"].includes(field))await control.selectOption(value);
  else await control.fill(value);
 }
}
async function report(page){
 const [download]=await Promise.all([page.waitForEvent("download"),page.locator("#export").click()]);
 return JSON.parse(await readFile(await download.path(),"utf8"));
}
async function start(page,backend){
 await page.locator("#backend").selectOption(backend);
 await page.locator("#profile").selectOption("performance");
 await page.locator("#mute").check();
 await page.locator("#start").click();
 await expect(page.locator("#view canvas")).toBeVisible({timeout:90_000});
 await expect(page.locator("#readout")).toHaveText(/Tick (?:[4-9]\d|\d{3,})$/,{timeout:60_000});
 await page.locator("#pause").click();
 await expect(page.locator("#mode")).toHaveText("Paused");
 await expect(page.locator("#player")).toBeDisabled();
}
async function requireNative(page){
 const available=await page.evaluate(async()=>!!(await navigator.gpu?.requestAdapter()));
 test.skip(!available&&process.env.FRWF_REQUIRE_WEBGPU!=="1","No WebGPU adapter on this runner.");
 expect(available).toBe(true);
}
function checkCast(data,backend,kinds){
 expect(data.backend).toBe(backend);
 expect(data.presentation.cast).toEqual(kinds.map((kind,slot)=>({slot,id:data.card.ids[slot],kind,matched:true})));
 expect(data.presentation.submitted.tick).toBe(data.cut?.tick??data.tick);
 expect(data.presentation.submitted.triangles).toBeGreaterThan(1000);
}
function privateReport(data,api){
 checkCast(data,api,["custom","custom"]);
 expect(data.privateSeats).toEqual([true,true]);
 expect(data.card.ids).toEqual(["chelsea","chelsea"]);
 expect(data.card.designs).toEqual([null,null]);
 expect(JSON.stringify(data)).not.toMatch(/violet|comet|seventeen|#be1243|#c6e4fb|#524773|#ffcb69/i);
 for(const key of ["board","boardLine","boardLines","apron","apronLines","ribbons","ribbonLines","signs"])
  expect(data.presentation.arena).not.toHaveProperty(key);
}

test("narrow offline editor blocks invalid names and keeps two independent drafts",async({page,context})=>{
 await page.setViewportSize({width:320,height:700});
 const errors=await open(page);
 await context.setOffline(true);
 await page.getByRole("combobox",{name:"Player",exact:true}).selectOption("custom");
 await page.getByRole("group",{name:"Local player"}).getByRole("textbox",{name:"Ring name"}).fill("<invalid>");
 await page.locator("#start").click();
 await expect(page.locator("#player-name")).toBeFocused();
 await expect(page.locator("#player-name")).toHaveAttribute("aria-invalid","true");
 await expect(page.locator("#player-error")).toBeVisible();
 await expect(page.locator("#view canvas")).toHaveCount(0);
 await draft(page,"player",{...fixtureA,name:"W".repeat(30)});
 await draft(page,"rival",fixtureB);
 await expect(page.locator("#left-name")).toHaveText("W".repeat(30));
 await expect(page.locator("#right-name")).toHaveText(fixtureB.name);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.locator("#player").selectOption("king");
 await expect(page.locator("#player-custom")).toBeHidden();
 await page.locator("#player").selectOption("custom");
 await expect(page.locator("#player-name")).toHaveValue("W".repeat(30));
 await page.getByRole("button",{name:"Clear player draft"}).click();
 await expect(page.locator("#player")).toHaveValue("chad");
 await expect(page.locator("#player")).toBeFocused();
 await expect(page.locator("#player-name")).toHaveValue("");
 await expect(page.locator("#rival-name")).toHaveValue(fixtureB.name);
 expect(errors).toEqual([]);
 await context.setOffline(false);
 await page.reload();
 await expect(page.locator("#rival")).toHaveValue("dale");
 await expect(page.locator("#rival-name")).toHaveValue("");
});

for(const backend of ["auto","webgpu"])test(backend+" fits distinct local outfits on one base without exporting names",async({page})=>{
 const api=backend==="auto"?"WebGL":"WebGPU";
 if(backend==="auto")await page.addInitScript(()=>Object.defineProperty(navigator,"gpu",{value:undefined,configurable:true}));
 const errors=await open(page);
 if(backend==="webgpu")await requireNative(page);
 await draft(page,"player",{...fixtureA,name:"  Violet    Comet  "});
 await draft(page,"rival",fixtureB);
 await expect(page.locator("#left-name")).toHaveText(fixtureA.name);
 await expect(page.locator("#left-portrait")).toHaveAttribute("src","/archive/chelsea-whiplash.png");
 await start(page,backend);
 await expect(page.locator("#p-name")).toHaveText(fixtureA.name);
 await expect(page.locator("#r-name")).toHaveText(fixtureB.name);
 const live=await report(page);privateReport(live,api);
 if(backend==="auto"){
  expect(live.fallback).toBeTruthy();
  await page.locator("#view canvas").evaluate(canvas=>{
   const loss=canvas.getContext("webgl2").getExtension("WEBGL_lose_context");
   if(!loss)throw Error("Missing WebGL loss extension");
   loss.loseContext();
  });
  await expect(page.locator("#status")).toContainText("WebGL restored at tick "+live.tick,{timeout:90_000});
  await expect(page.locator("#mode")).toHaveText("Paused");
  const restored=await report(page);privateReport(restored,api);
  expect(restored.tick).toBe(live.tick);expect(restored.inputChanges).toEqual(live.inputChanges);
 }else expect(live.fallback).toBeNull();
 await page.locator("#review").click();
 await expect(page.locator("#film")).toBeVisible();
 await page.locator("#highlight").selectOption("");
 await page.locator("#scrub").fill(String(Math.max(live.tick-17,0)));
 const replay=await report(page);privateReport(replay,api);
 expect(replay.cut.verifiedThrough).toBe(live.tick);
 await page.locator("#end").click();
 await page.locator("#rival-clear").click();
 privateReport(await report(page),api);
 await expect(page.locator("#player-name")).toHaveValue("  Violet    Comet  ");
 expect(errors).toEqual([]);
});

for(const backend of ["webgl","webgpu"])test(backend+" fits both touring originals and retains their role in reverse review",async({page},info)=>{
 const errors=await open(page);
 if(backend==="webgpu")await requireNative(page);
 for(const [seat,side,key] of [["player","left","king"],["rival","right","queen"]]){
  await page.locator("#"+seat).selectOption(key);
  const image=page.locator("#"+side+"-portrait");
  await expect(image).toHaveAttribute("src",royalPortraits[key].url);
  await expect.poll(()=>image.evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator("#"+side+"-name")).toHaveText(royals[key].name);
 }
 await start(page,backend);
 const api=backend==="webgpu"?"WebGPU":"WebGL";
 const live=await report(page);checkCast(live,api,["king","queen"]);
 expect(live.card.ids).toEqual(["atlas","chelsea"]);
 expect(live.card.designs).toEqual([royals.king,royals.queen]);
 expect(live.fallback).toBeNull();
 await page.locator("#review").click();
 await page.locator("#highlight").selectOption("");
 await page.locator("#lens").selectOption("2");
 const cut=await report(page);checkCast(cut,api,["king","queen"]);
 expect(cut.cut.angle).toBe("2");expect(cut.cut.verifiedThrough).toBe(live.tick);
 const [file]=await Promise.all([page.waitForEvent("download"),page.locator("#photo").click()]);
 const body=await readFile(await file.path());
 expect(body.subarray(1,4).toString("ascii")).toBe("PNG");
 await info.attach(backend+"-touring-replay",{body,contentType:"image/png"});
 await page.locator("#end").click();
 expect(errors).toEqual([]);
});
