import {test,expect} from "@playwright/test";
import {readFile} from "node:fs/promises";

const arena="/gpu-arena.html";
const download=async(page,id)=>{
 const [file]=await Promise.all([page.waitForEvent("download"),page.locator("#"+id).click()]);
 return readFile(await file.path());
};
const report=async page=>JSON.parse((await download(page,"export")).toString("utf8"));
async function book(page,backend,profile){
 const errors=[];
 page.on("pageerror",error=>errors.push(error.message));
 await page.goto(arena);
 await expect(page.locator("#arena-settings")).not.toHaveAttribute("inert","");
 await page.locator("#backend").selectOption(backend);
 await page.locator("#profile").selectOption(profile);
 await page.locator("#start").click();
 await expect(page.locator("#view canvas")).toBeVisible({timeout:90_000});
 return errors;
}
function submitted(receipt){
 const {presentation:p}=receipt;
 expect(p.submitted.triangles).toBeGreaterThan(1000);
 expect(p.submitted.drawCalls).toBeGreaterThan(5);
 expect(p.submitted.tick).toBe(p.arena.authorityTick);
 expect(p.arena.cinema.current).toBe(true);
 expect(p.arena.cinema.owner).toBe("arena");
 expect(p.arena.cinema.renderFrame).toBeGreaterThan(p.arena.cinema.renderBefore);
 expect(p.arena.official).toBeTruthy();
 expect(p.arena.camera.actors).toHaveLength(2);
 for(const actor of p.arena.camera.actors){
  expect(actor.landmarks).toHaveLength(6);
  for(const point of actor.landmarks)expect(point.ndc.every(Number.isFinite)).toBe(true);
 }
}
async function renderTicks(page,info,name,count,fps=30){
 const frames=page.locator("#frames");
 const supported=await page.evaluate(()=>typeof VideoFrame==="function"&&typeof VideoEncoder==="function"&&
  typeof VideoEncoder.isConfigSupported==="function");
 if(!supported){
  await expect(frames).toBeHidden();
  expect(process.env.FRWF_REQUIRE_FRAME_EXPORT).not.toBe("1");
  return false;
 }
 await expect(frames).toBeVisible();
 const status=page.locator("#film-status"),progress=page.locator("#frame-progress");
 const [file]=await Promise.all([
  page.waitForEvent("download",{timeout:90000}),frames.click()
 ]);
 await expect(status).toHaveText("Saved all "+count+" frames as silent WebM.");
 await expect(progress).toBeHidden();
 expect(file.suggestedFilename()).toMatch(new RegExp("-"+count+"-frames\\.webm$"));
 const bytes=await readFile(await file.path());
 expect(bytes.readUInt32BE(0)).toBe(0x1a45dfa3);
 expect(bytes.length).toBeGreaterThan(12000);
 await info.attach(name+".webm",{body:bytes,contentType:"video/webm"});
 // Ask the browser's normal media reader to seek independently. A valid
 // container header alone cannot demonstrate that the canvas was visible.
 const playback=await page.evaluate(async text=>{
  const raw=Uint8Array.from(atob(text),c=>c.charCodeAt(0));
  const url=URL.createObjectURL(new Blob([raw],{type:"video/webm"}));
  const video=document.createElement("video"),canvas=document.createElement("canvas");
  canvas.width=72;canvas.height=40;
  const g=canvas.getContext("2d",{willReadFrequently:true});
  function wait(event){
   return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error("Media timeout at "+event)),10000);
    video.onerror=()=>{clearTimeout(timer);reject(Error("Media decode failed at "+event));};
    video["on"+event]=()=>{clearTimeout(timer);resolve();};
   });
  }
  try{
   const ready=wait("loadeddata");video.muted=true;video.preload="auto";video.src=url;await ready;
   const samples=[];
   for(const part of [.08,.52,.94]){
    const seek=wait("seeked");video.currentTime=part*video.duration;await seek;
    g.drawImage(video,0,0,72,40);
    const pixels=g.getImageData(0,0,72,40).data;
    let min=255,max=0,sum=0;
    for(let i=0;i<pixels.length;i+=4){
     const value=pixels[i]*.21+pixels[i+1]*.72+pixels[i+2]*.07;
     min=Math.min(min,value);max=Math.max(max,value);sum+=value;
    }
    samples.push({time:video.currentTime,range:max-min,sum:Math.round(sum)});
   }
   return {width:video.videoWidth,height:video.videoHeight,duration:video.duration,samples};
  }finally{video.removeAttribute("src");video.load();URL.revokeObjectURL(url);}
 },bytes.toString("base64"));
 await info.attach(name+"-decode",{body:JSON.stringify(playback),contentType:"application/json"});
 expect(playback.width).toBeGreaterThan(300);
 expect(playback.width*9).toBe(playback.height*16);
 expect(Math.abs(playback.duration-count/fps)).toBeLessThan(.002);
 expect(playback.samples.every(r=>r.range>30)).toBe(true);
 expect(new Set(playback.samples.map(row=>row.sum)).size).toBeGreaterThan(1);
 return true;
}

async function waitForExchange(page){
 await expect(page.locator("#readout")).toHaveText(/Tick (?:[4-9]\d|\d{3,})$/,{timeout:60_000});
 await page.locator("#pause").click();
 await expect(page.locator("#mode")).toHaveText("Paused");
}

test("WebGL first keyboard Kick, full-pair and free camera cuts, PNG and exact return to live tick",async({page},info)=>{
 await page.setViewportSize({width:1280,height:800});
 const errors=await book(page,"webgl","cinematic");
 await page.locator("#view").focus();await page.keyboard.press("k");
 await waitForExchange(page);
 const before=await report(page);
 submitted(before);
 expect(before.backend).toBe("WebGL");expect(before.profile).toBe("cinematic");
 expect(before.physicalInput.rows.some(row=>row.physicalAct==="kick"&&row.receipt)).toBe(true);
 expect(before.presentation.arena.camera.drawingBuffer.width).toBe(before.viewport[0]);
 await page.locator("#review").click();
 await expect(page.locator("#film")).toBeVisible();
 await expect(page.locator("#film-status")).toContainText("Verified through tick "+before.tick);
 await page.locator("#highlight").selectOption("");
 await expect(page.locator("#lens option:disabled")).toHaveCount(0);
 await page.locator("#uncut").click();
 await page.locator("#lens").selectOption("2");
 const reverse=await report(page);submitted(reverse);
 expect(reverse.cut.angle).toBe("2");expect(reverse.cut.verifiedThrough).toBe(before.tick);
 expect(reverse.cut.event).toBeNull();
 await page.locator("#lens").selectOption("3");
 const crane=await report(page);submitted(crane);
 expect(crane.presentation.arena.camera.position).not.toEqual(reverse.presentation.arena.camera.position);
 await page.locator("#lens").selectOption("orbit");
 await page.locator("#yaw").fill("74");
 await page.locator("#scrub").fill(String(Math.max(1,before.tick-12)));
 await page.locator("#in").click();await page.locator("#forward").click();
 const cut=await report(page);submitted(cut);
 expect(cut.tick).toBe(before.tick);
 expect(cut.cut.tick).toBe(cut.cut.from+1);
 expect(cut.presentation.projection.mode).toBe("orbit");
 const png=await download(page,"photo");
 expect(png.subarray(1,4).toString("ascii")).toBe("PNG");
 expect(png.length).toBeGreaterThan(20_000);
 await info.attach("free-camera",{body:png,contentType:"image/png"});
 await page.locator("#review").click();
 const returned=await report(page);submitted(returned);
 expect(returned.tick).toBe(before.tick);expect(returned.cut).toBeNull();
 expect(returned.events).toEqual(before.events);expect(returned.inputChanges).toEqual(before.inputChanges);
 await page.locator("#pause").click();
 await expect.poll(async()=>Number((await page.locator("#readout").textContent()).split("Tick ").at(-1))).toBeGreaterThan(before.tick);
 await page.locator("#end").click();await expect(page.locator("#view canvas")).toHaveCount(0);
 expect(errors).toEqual([]);
});

test.describe("narrow touch display",()=>{
 test.use({hasTouch:true,viewport:{width:390,height:844},reducedMotion:"reduce"});
 test("Auto falls back on unavailable WebGPU, first touch Kick, mute and paused blood change",async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,"gpu",{value:undefined,configurable:true}));
  const errors=await book(page,"auto","performance");
  await page.locator('[data-control="KeyK"]').tap();
  await page.locator("#mute").check();
  await waitForExchange(page);
  await page.locator("#blood").uncheck();
  const data=await report(page);submitted(data);
  expect(data.backend).toBe("WebGL");expect(data.fallback).toBeTruthy();
  expect(data.physicalInput.rows.some(row=>row.physicalAct==="kick"&&row.receipt)).toBe(true);
  expect(data.muted).toBe(true);expect(data.presentation.blood).toBe(false);
  expect(data.presentation.arena.reduced).toBe(true);expect(data.presentation.projection).toBeNull();
  expect(data.presentation.shadowSize).toBe(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.locator("#end").click();expect(errors).toEqual([]);
 });
});

test("native WebGPU submits the real crowd, referee, skin, contact shadows, clothing and HDR lens",async({page},info)=>{
 await page.goto(arena);
 const available=await page.evaluate(async()=>!!(await navigator.gpu?.requestAdapter()));
 test.skip(!available&&process.env.FRWF_REQUIRE_WEBGPU!=="1","No native WebGPU adapter on this runner.");
 expect(available).toBe(true);
 const errors=await book(page,"webgpu","cinematic");
 await page.locator("#view").focus();await page.keyboard.press("k");
 await waitForExchange(page);
 const data=await report(page);submitted(data);
 expect(data.backend).toBe("WebGPU");expect(data.fallback).toBeNull();
 expect(data.presentation.film).toBe(true);expect(data.presentation.probe).toBe(true);
 const counts=data.presentation.nativeMaterials;
 expect(counts.athletes).toBeGreaterThanOrEqual(2);expect(counts.officials).toBeGreaterThan(0);
 expect(counts.crowd).toBeGreaterThan(0);expect(counts.shadows).toBeGreaterThanOrEqual(2);
 expect(counts.cloth).toBeGreaterThan(0);
 await page.locator("#review").click();
 const image=await download(page,"photo");
 expect(image.length).toBeGreaterThan(20_000);
 await info.attach("native-replay",{body:image,contentType:"image/png"});
 await page.locator("#highlight").selectOption("");
 const at=data.tick-8;
 await page.locator("#scrub").fill(String(at));
 await page.locator("#shot-editor summary").click();
 await page.locator("#split-shot").click();
 await page.locator("#lens").selectOption("3");
 await page.locator("#back").click();
 await expect(page.locator("#lens")).toHaveValue("1");
 await page.locator("#forward").click();
 const edited=await report(page);
 submitted(edited);
 expect(edited.tick).toBe(data.tick);
 expect(edited.cut.shots.map(s=>s.angle)).toEqual(["1","3"]);
 expect(edited.cut.tick).toBe(at);
 expect(edited.cut.angle).toBe("3");
 await page.locator("#scrub").fill(String(at-12));
 await page.locator("#in").click();
 await page.locator("#rate").selectOption(".25");
 await renderTicks(page,info,"native-frames",21,15);
 const preserved=await report(page);
 expect(preserved.tick).toBe(data.tick);
 expect(preserved.events).toEqual(data.events);
 expect(preserved.cut.shots.map(s=>s.angle)).toEqual(["1","3"]);
 await page.locator("#end").click();expect(errors).toEqual([]);
});

test("a three-shot edit keeps its angles on trim, replay, export and return to the exact bout",async({page},info)=>{
 await page.setViewportSize({width:1280,height:820});
 const errors=await book(page,"webgl","cinematic");
 await page.locator("#view").focus();
 await page.keyboard.press("k");
 await expect(page.locator("#readout")).toHaveText(/Tick (?:1[5-9]\d|[2-9]\d\d|\d{4,})$/,{timeout:60000});
 await page.locator("#pause").click();
 const before=await report(page);
 await page.locator("#review").click();
 await page.locator("#highlight").selectOption("");
 await page.locator("#shot-editor summary").click();
 const field=page.locator("#scrub"),split=page.locator("#split-shot"),lens=page.locator("#lens");
 const start=before.tick-144,b=start+48,c=start+96;
 await field.fill(String(start));
 await page.locator("#in").click();
 await expect(split).toBeDisabled();
 await field.fill(String(b));
 await split.click();
 await expect(lens).toBeFocused();
 await lens.selectOption("2");
 await field.fill(String(c));
 await split.click();
 await lens.selectOption("orbit");
 await page.locator("#yaw").fill("-56");
 await page.locator("#distance").fill("4.8");
 const sequence=await report(page);
 submitted(sequence);
 expect(sequence.tick).toBe(before.tick);
 expect(sequence.cut.shots.map(s=>[s.start,s.end,s.angle])).toEqual([
  [start,b-1,"1"],[b,c-1,"2"],[c,before.tick,"orbit"]
 ]);
 expect(sequence.cut.shots[2].orbit).toMatchObject({yaw:-56,distance:4.8});
 await expect(page.locator("#shot-list option")).toHaveCount(3);
 await page.locator("#join-shot").click();
 await expect(lens).toHaveValue("2");
 await page.locator("#undo-shot").click();
 await expect(lens).toHaveValue("orbit");
 await field.fill(String(c-1));
 await expect(lens).toHaveValue("2");
 await page.locator("#out").click();
 await expect(page.locator("#shot-list option")).toHaveCount(2);
 await page.locator("#uncut").click();
 await field.fill(String(start));
 await page.locator("#in").click();
 await page.locator("#shot-list").selectOption(String(c));
 await expect(field).toHaveValue(String(c));
 await expect(page.locator("#yaw")).toHaveValue("-56");
 await page.setViewportSize({width:390,height:844});
 await expect(page.locator("#shot-strip")).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await info.attach("phone-camera-track",{body:await page.locator("#film").screenshot(),contentType:"image/png"});
 await page.setViewportSize({width:1280,height:820});
 await page.locator("#shot-list").selectOption(String(start));
 await page.locator("#rate").selectOption(".5");
 const watch=()=>page.evaluate(()=>{
  window.shotObserver?.disconnect();
  const scrub=document.querySelector("#scrub"),lens=document.querySelector("#lens");
  const log=window.shotLog=[];
  window.shotObserver=new MutationObserver(()=>{
   if(lens.value!==log.at(-1)?.[1])log.push([Number(scrub.value),lens.value]);
  });
  window.shotObserver.observe(scrub,{attributes:true,attributeFilter:["aria-valuetext"]});
 });
 const observed=()=>page.evaluate(()=>window.shotLog);
 const expected=[[start,"1"],[b,"2"],[c,"orbit"]];
 await watch();
 await page.locator("#play").click();
 await expect(field).toHaveValue(String(before.tick),{timeout:25000});
 expect(await observed()).toEqual(expected);
 await expect(page.locator("#play")).toHaveText("Play cut");
 const after=await report(page);
 expect(after.tick).toBe(before.tick);
 expect(after.cut.shots).toEqual(sequence.cut.shots);
 await expect(page.locator("#record")).toBeEnabled();
 await watch();
 const [file]=await Promise.all([page.waitForEvent("download",{timeout:60000}),page.locator("#record").click()]);
 const bytes=await readFile(await file.path());
 const ext=file.suggestedFilename().split(".").at(-1);
 expect(["webm","mp4"]).toContain(ext);
 expect(bytes.length).toBeGreaterThan(12000);
 expect(await observed()).toEqual(expected);
 await info.attach("three-shots."+ext,{body:bytes,contentType:"video/"+ext});
 await info.attach("shot-observations",{body:JSON.stringify({
  backend:sequence.backend,profile:sequence.profile,ids:sequence.card.ids,seed:sequence.card.seed,
  venue:sequence.card.venue,boutTick:before.tick,cut:sequence.cut,observed:await observed(),
  browser:page.context().browser().version(),bytes:bytes.length
 }),contentType:"application/json"});
 await expect(page.locator("#film-status")).toHaveText("Saved silent video.");
 await watch();
 if(await renderTicks(page,info,"every-frame",145)){
  expect(await observed()).toEqual(expected);
  const recorded=await report(page);
  expect(recorded.tick).toBe(before.tick);
  expect(recorded.cut.shots).toEqual(sequence.cut.shots);
  const late=[];
  page.on("download",file=>late.push(file.suggestedFilename()));
  await page.locator("#frames").click();
  await expect(page.locator("#frame-progress")).toBeVisible();
  // The HTML fieldset is disabled through its DOM property. Check its
  // effective descendants as well as the separate cancel control.
  await expect(page.locator("#edit")).toHaveJSProperty("disabled",true);
  await expect(lens).toBeDisabled();
  await expect(field).toBeDisabled();
  await expect(page.locator("#cancel-export")).toBeEnabled();
  await page.locator("#cancel-export").click();
  await expect(page.locator("#film-status")).toHaveText("Export cancelled");
  await expect(page.locator("#edit")).toHaveJSProperty("disabled",false);
  await expect(lens).toBeEnabled();
  await expect(field).toBeEnabled();
  await expect(page.locator("#frame-progress")).toBeHidden();
  expect(late).toEqual([]);
 }
 await page.locator("#review").click();
 const back=await report(page);
 submitted(back);
 expect(back.tick).toBe(before.tick);
 expect(back.events).toEqual(before.events);
 expect(back.receipts).toEqual(before.receipts);
 expect(back.cut).toBeNull();
 await page.locator("#review").click();
 const reopened=await report(page);
 expect(reopened.cut.shots).toHaveLength(1);
 expect(reopened.cut.angle).toBe("1");
 await page.locator("#end").click();
 expect(errors).toEqual([]);
});
