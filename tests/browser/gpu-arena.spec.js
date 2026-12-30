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
 await page.locator("#end").click();expect(errors).toEqual([]);
});
