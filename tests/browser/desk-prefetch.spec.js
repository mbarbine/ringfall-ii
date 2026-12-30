import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/desk-prefetch.spec.js
// Observe real desk requests and original asset reuse before any WebGL context is created.
import {test,expect} from "@playwright/test";
import art from "../../src/data/visuals.json" with {type:"json"};
import {royals} from "../../src/royal-card.js";

const pathOf=url=>new URL(url).pathname;
const sourcePaths=id=>[...new Set(Object.values(art.fighters[id]))];
function observe(page) {
  const requests=[],complete=new Set(),errors=[];
  page.on("request",request=>requests.push(pathOf(request.url())));
  page.on("requestfinished",request=>{
    const response=request.response();
    response.then(value=>{if(value?.ok())complete.add(pathOf(request.url()));}).catch(()=>{});
  });
  page.on("pageerror",error=>errors.push(error.message));
  return {requests,complete,errors};
}
async function prepare(page) {
  await page.addInitScript(()=>{
    localStorage.setItem("ringfall2.settings",JSON.stringify({graphics:"cinema",entrances:false}));
    const original=HTMLCanvasElement.prototype.getContext;
    let requests=0;
    Object.defineProperty(window,"deskWebGLRequests",{get:()=>requests});
    HTMLCanvasElement.prototype.getContext=function(kind,...args) {
      if(kind==="webgl"||kind==="webgl2"||kind==="experimental-webgl")requests++;
      return original.call(this,kind,...args);
    };
  });
}
async function warmed(log,ids) {
  for(const path of [...new Set(ids.flatMap(sourcePaths))])
    await expect.poll(()=>log.complete.has(path),{timeout:45000,message:"Desk did not warm "+path}).toBe(true);
}
async function originalQuality(page) {
  await page.locator("#controls").click();
  await expect(page.locator("#graphics")).toHaveValue("cinema");
  await page.locator("#close-help").click();
}

test("landing warms the resolved royal cast without opening WebGL or changing quality",async({page},info)=>{
  const log=observe(page);await prepare(page);
  await page.goto("/");
  await expect(page.locator("#desk-startup")).toBeHidden();
  await expect(page.locator("#player")).toHaveValue("king");
  await expect(page.locator("#opponent")).toHaveValue("queen");
  await warmed(log,[royals.king.base,royals.queen.base]);
  await expect(page.locator("#game")).toBeHidden();
  expect(await page.evaluate(()=>window.deskWebGLRequests)).toBe(0);
  await originalQuality(page);
  expect(log.errors).toEqual([]);
  await info.attach("desk-prefetch",{body:JSON.stringify({cast:[royals.king.base,royals.queen.base],
    requests:log.requests,completed:[...log.complete],webGLContexts:0,graphics:"cinema"},null,2),contentType:"application/json"});
});

test("changed selections warm the original assets and Start reuses them at High detail",async({page},info)=>{
  const log=observe(page);await prepare(page);
  await page.goto("/");
  await expect(page.locator("#desk-startup")).toBeHidden();
  await openDeskSection(page,"custom-match");
  await page.locator("#player").selectOption("chad");
  await page.locator("#opponent").selectOption("dale");
  await warmed(log,["chad","dale"]);
  expect(await page.evaluate(()=>window.deskWebGLRequests)).toBe(0);
  const before=new Map(["chad","dale"].map(id=>[id,log.requests.filter(path=>path===art.fighters[id].model).length]));
  for(const count of before.values())expect(count).toBe(1);
  await page.locator("#start").click();
  await expect(page.locator("#arena")).toBeVisible({timeout:60000});
  await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
  for(const id of ["chad","dale"])
    expect(log.requests.filter(path=>path===art.fighters[id].model).length).toBe(before.get(id));
  await page.keyboard.press("k");
  await expect(page.locator("#clock")).not.toHaveText("5:00",{timeout:20000});
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("ringfall2.settings")).graphics)).toBe("cinema");
  expect(log.errors).toEqual([]);
  await info.attach("prefetch-start-reuse",{body:JSON.stringify({requests:log.requests,
    graphics:"cinema",cast:["chad","dale"]},null,2),contentType:"application/json"});
});

test("Online Tag warms both actual partner selections without creating a room or renderer",async({page},info)=>{
  const log=observe(page);await prepare(page);
  await page.goto("/");
  await expect(page.locator("#desk-startup")).toBeHidden();
  await openDeskSection(page,"custom-match");
  await page.locator('[data-mode="online-tag"]').click();
  await expect(page.locator("#partner")).toHaveValue("sonny");
  await expect(page.locator("#rival-partner")).toHaveValue("mondo");
  await warmed(log,[royals.king.base,royals.queen.base,"sonny","mondo"]);
  await page.locator("#partner").selectOption("chad");
  await page.locator("#rival-partner").selectOption("dale");
  await warmed(log,["chad","dale"]);
  expect(await page.evaluate(()=>window.deskWebGLRequests)).toBe(0);
  await expect(page.locator("#game")).toBeHidden();
  await expect(page.locator("#start")).toHaveText("Open four-player room →");
  expect(log.requests.some(path=>path==="/api/rooms")).toBe(false);
  await originalQuality(page);
  expect(log.errors).toEqual([]);
  await info.attach("online-tag-prefetch",{body:JSON.stringify({cast:[royals.king.base,royals.queen.base,"chad","dale"],
    requests:log.requests,completed:[...log.complete],webGLContexts:0},null,2),contentType:"application/json"});
});

test("one failed background model leaves the desk usable and the ordinary Start retries it",async({page})=>{
  const log=observe(page);await prepare(page);
  const model=art.fighters.chad.model;
  let requests=0,failed=0;
  page.on("requestfailed",request=>{if(pathOf(request.url())===model)failed++;});
  await page.route(url=>url.pathname===model,route=>++requests===1?route.abort():route.continue());
  await page.goto("/");
  await expect(page.locator("#desk-startup")).toBeHidden();
  await openDeskSection(page,"custom-match");
  await page.locator("#opponent").selectOption("dale");
  await page.locator("#player").selectOption("chad");
  await expect.poll(()=>failed,{timeout:45000}).toBe(1);
  await originalQuality(page);
  await expect(page.locator("#start")).toBeEnabled();
  expect(requests).toBe(1);
  expect(await page.evaluate(()=>window.deskWebGLRequests)).toBe(0);
  await page.locator("#start").click();
  await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
  await expect(page.locator("#arena")).toBeVisible();
  expect(requests).toBe(2);
  expect(log.errors).toEqual([]);
});

test("a failed optional native Arena import does not poison the following Start",async({page},info)=>{
  const log=observe(page);await prepare(page);
  // Only fail the Arena itself. The evidence and runtime chunks arrive earlier.
  const arenaChunk=/\/(?:assets\/arena-[a-zA-Z0-9_-]{8}\.js|src\/arena\.js)$/;
  let requests=0,failures=0,chunk=null;
  page.on("requestfailed",request=>{if(arenaChunk.test(pathOf(request.url())))failures++;});
  await page.route(url=>arenaChunk.test(url.pathname),route=>{
    requests++;chunk=pathOf(route.request().url());
    return requests===1?route.abort():route.continue();
  });
  await page.goto("/");
  await expect(page.locator("#desk-startup")).toBeHidden();
  await expect.poll(()=>failures,{timeout:45000}).toBe(1);
  await expect(page.locator("#start")).toBeEnabled();
  expect(await page.evaluate(()=>window.deskWebGLRequests)).toBe(0);
  await openDeskSection(page,"custom-match");
  await page.locator("#start").click();
  await page.waitForFunction(()=>document.getElementById("overlay").hidden||
    document.getElementById("overlay-title").textContent==="Unable to start",{},{timeout:60000});
  const outcome=await page.locator("#overlay").isHidden()?"ready":await page.locator("#overlay-title").textContent();
  await info.attach("native-import-retry",{body:JSON.stringify({chunk,requests,failures,outcome,
    errors:log.errors,network:log.requests},null,2),contentType:"application/json"});
  expect(outcome).toBe("ready");
  expect(requests).toBe(2);
  expect(log.errors).toEqual([]);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("ringfall2.settings")).graphics)).toBe("cinema");
});
