// tests/browser/adrenaline.spec.js
// Earn the boost through the saved-input UI; never rewrite health, clocks or quality.
import {test,expect} from "@playwright/test";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {adrenalineDefaults} from "../../src/adrenaline.js";
import {openDeskSection} from "./desk-navigation.mjs";
import {readSourceIdentity} from "./source-identity.mjs";

const fixtureBytes=readFileSync(new URL("../fixtures/adrenaline-recording.json",import.meta.url));
const fixture=JSON.parse(fixtureBytes);
test.use({viewport:{width:1280,height:800},deviceScaleFactor:1,
  reducedMotion:"no-preference",hasTouch:false,isMobile:false,
  trace:{mode:"retain-on-failure",screenshots:false,snapshots:false}});

const readGame=page=>page.evaluate(()=>window.frwfGameplayEvidence?.("poll")??null);
const readArena=page=>page.evaluate(()=>window.frwfArenaEvidence?.()??null);
const readBadges=page=>page.evaluate(()=>window.__frwfAdrenalineObservations??[]);
function sourceIdentity(){
  return {...readSourceIdentity(),fixtureSha256:createHash("sha256").update(fixtureBytes).digest("hex")};
}
function assertQuality(arena){
  expect(arena).toMatchObject({rules:39,quality:"cinema",effectiveQuality:"cinema",reduced:false});
  expect(arena.camera.cssViewport).toEqual({width:1280,height:800});
  expect(arena.camera.drawingBuffer).toEqual({width:1600,height:1000});
  expect(arena.render).toMatchObject({pixelRatio:1.25,qualityCap:2,shadows:true});
  expect(arena.render.calls).toBeGreaterThan(0);
  expect(arena.render.triangles).toBeGreaterThan(0);
}
async function settingsPanel(page){
  await page.locator("#controls").click();
  const panel=page.locator("#adrenaline-settings");
  if(await panel.getAttribute("open")===null)await panel.locator(":scope > summary").click();
  return panel;
}

test("a naturally earned saved-replay boost has a visible countdown, exact expiry and continuing full-quality combat",async({page},info)=>{
  const errors=[],observations={source:sourceIdentity(),fixture:fixture.provenance,browser:page.context().browser().version(),
    scope:"Actual saved-input replay at High detail, original resolution and 1× speed; no authority or clock writes. Saved replays are excluded from live-play evidence, so this journey uses arena render/authority clocks and the visible HUD."};
  page.on("pageerror",error=>errors.push(error.message));
  await page.addInitScript(recording=>{
    localStorage.setItem("ringfall2.replay",JSON.stringify(recording));
    window.__frwfAdrenalineObservations=[];
    document.addEventListener("DOMContentLoaded",()=>{
      const hud=document.getElementById("fighters-hud");
      let previous="";
      const observer=new MutationObserver(()=>{
        const badges=Array.from(hud.querySelectorAll(".adrenaline-badge"),(badge,slot)=>({slot,hidden:badge.hidden,
          text:badge.textContent,label:badge.getAttribute("aria-label")}));
        const signature=JSON.stringify(badges);
        if(signature===previous)return;
        previous=signature;
        const game=window.frwfGameplayEvidence?.("poll");
        window.__frwfAdrenalineObservations.push({at:performance.now(),tick:game?.graphics?.tick??null,
          clock:document.getElementById("clock")?.textContent,badges});
        if(window.__frwfAdrenalineObservations.length>64)window.__frwfAdrenalineObservations.shift();
      });
      observer.observe(hud,{subtree:true,childList:true,characterData:true,attributes:true,
        attributeFilter:["hidden","aria-label"]});
    },{once:true});
  },fixture.recording);
  try{
    await page.goto("/?gameplayEvidence=1");
    await expect(page.locator("#desk-startup")).toBeHidden();
    await page.locator("#controls").click();
    await page.locator("#graphics").selectOption("cinema");
    await page.locator("#motion-reduced").uncheck();
    await page.locator("#close-help").click();
    await openDeskSection(page,"custom-match");
    await expect(page.locator("#last-replay")).toBeVisible();
    await page.locator("#last-replay").click();
    await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
    await expect.poll(async()=>(await readArena(page))?.render?.frame??0,{timeout:20000}).toBeGreaterThan(1);
    observations.openingArena=await readArena(page);assertQuality(observations.openingArena);
    await expect(page.locator("#pace")).toHaveText("1×");
    const firstClock=await page.locator("#clock").innerText();
    const badge=page.locator("#fighters-hud .fighter-ui").nth(0).locator(".adrenaline-badge");
    await expect(badge).toBeVisible({timeout:90000});
    observations.activationArena=await readArena(page);assertQuality(observations.activationArena);
    expect(observations.activationArena.authorityTick).toBeGreaterThanOrEqual(2270);
    expect(observations.activationArena.authorityTick).toBeLessThan(2870);
    await expect(page.locator("#fighters-hud .fighter-stats").nth(0)).toHaveText(/^(?:[0-9]|1[0-9]|2[0-5]) HP/);
    const opponentHealth=Number((await page.locator("#fighters-hud .fighter-stats").nth(1).innerText()).match(/^(\d+) HP/)[1]);
    expect(opponentHealth).toBeGreaterThanOrEqual(50);
    await expect(page.locator("#clock")).not.toHaveText(firstClock);
    await expect(badge).toHaveText(/^Adrenaline · (?:10|[1-9])s$/);
    const firstSeconds=Number((await badge.innerText()).match(/(\d+)s$/)[1]);
    const screenshot=info.outputPath("earned-adrenaline-countdown.png");
    await page.screenshot({path:screenshot,timeout:10000});
    await info.attach("earned-adrenaline-countdown",{path:screenshot,contentType:"image/png"});
    await expect(badge).toBeVisible();
    await expect.poll(async()=>{
      const samples=await readBadges(page);
      return samples.some(sample=>sample.badges[0] && !sample.badges[0].hidden &&
        Number(sample.badges[0].text.match(/(\d+)s$/)?.[1])<firstSeconds);
    },{timeout:15000,intervals:[100,250,500]}).toBe(true);
    await expect.poll(async()=>(await readArena(page))?.authorityTick??0,
      {timeout:20000,intervals:[100,250,500]}).toBeGreaterThanOrEqual(2870);
    await expect(badge).toBeHidden();
    observations.expiryArena=await readArena(page);
    expect(Number(await page.locator("#fighters-hud .stam").nth(0).getAttribute("aria-valuenow"))).toBeLessThan(30);
    const expiryTick=observations.expiryArena.authorityTick,expiryFrames=observations.expiryArena.render.frame;
    await expect.poll(async()=>(await readArena(page))?.authorityTick??0,
      {timeout:15000,intervals:[100,250,500]}).toBeGreaterThan(expiryTick+30);
    observations.afterArena=await readArena(page);assertQuality(observations.afterArena);
    expect(observations.afterArena.render.frame).toBeGreaterThan(expiryFrames);
    observations.afterDiagnostics=await readGame(page);
    expect(observations.afterDiagnostics.faults).toEqual([]);
    const samples=await readBadges(page);
    let visible=false,activations=0;
    for(const sample of samples){
      const next=!!sample.badges[0] && !sample.badges[0].hidden;
      if(next && !visible)activations++;
      visible=next;
    }
    expect(activations).toBe(1);
    expect(errors).toEqual([]);
  }finally{
    observations.errors=errors;
    observations.final=await readGame(page).catch(()=>null);
    observations.finalArena=await readArena(page).catch(()=>null);
    observations.badges=await readBadges(page).catch(()=>[]);
    await info.attach("adrenaline-replay-receipt",{body:JSON.stringify(observations,null,2),contentType:"application/json"});
  }
});

test("Controls exposes optional tuning, persists disabled values and restores defaults",async({page},info)=>{
  const errors=[];page.on("pageerror",error=>errors.push(error.message));
  await page.goto("/");
  await expect(page.locator("#desk-startup")).toBeHidden();
  const panel=await settingsPanel(page);
  await expect(page.locator("#adrenaline-enabled")).toBeChecked();
  const tuned={durationSeconds:12.5,healthThreshold:20,fatigueThreshold:80,opponentHealthThreshold:65,triggerWindowSeconds:1.5};
  for(const [key,value] of Object.entries(tuned)){
    const input=page.locator("#adrenaline-"+key);
    await input.fill(String(value));await input.press("Tab");
  }
  await page.locator("#adrenaline-enabled").uncheck();
  for(const key of Object.keys(tuned))await expect(page.locator("#adrenaline-"+key)).toBeDisabled();
  await page.locator("#close-help").click();
  await page.reload();await expect(page.locator("#desk-startup")).toBeHidden();
  await settingsPanel(page);
  await expect(page.locator("#adrenaline-enabled")).not.toBeChecked();
  for(const [key,value] of Object.entries(tuned)){
    await expect(page.locator("#adrenaline-"+key)).toHaveValue(String(value));
    await expect(page.locator("#adrenaline-"+key)).toBeDisabled();
  }
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("ringfall2.settings")).adrenaline);
  expect(saved).toEqual({version:1,enabled:false,...tuned});
  await page.locator("#adrenaline-reset").click();
  await expect(page.locator("#adrenaline-enabled")).toBeChecked();
  for(const key of Object.keys(tuned)){
    await expect(page.locator("#adrenaline-"+key)).toHaveValue(String(adrenalineDefaults[key]));
    await expect(page.locator("#adrenaline-"+key)).toBeEnabled();
  }
  const screenshot=info.outputPath("adrenaline-settings.png");
  await panel.screenshot({path:screenshot,timeout:10000});
  await info.attach("adrenaline-settings",{path:screenshot,contentType:"image/png"});
  await page.locator("#close-help").click();await page.reload();
  await expect(page.locator("#desk-startup")).toBeHidden();await settingsPanel(page);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("ringfall2.settings")).adrenaline)).toEqual(adrenalineDefaults);
  expect(errors).toEqual([]);
  await info.attach("adrenaline-settings-receipt",{body:JSON.stringify({source:sourceIdentity(),saved,
    restored:adrenalineDefaults,errors},null,2),contentType:"application/json"});
});
