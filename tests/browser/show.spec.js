// tests/browser/show.spec.js
import { test, expect } from "@playwright/test";
import { measureBout } from "../../src/card-lab.js";

const ready=page=>expect(page.locator("#pause")).toBeEnabled({timeout:60000});
const state=page=>page.evaluate(()=>({
  seed:new URL(location.href).searchParams.get("seed"),
  ids:["a","b"].map(key=>new URL(location.href).searchParams.get(key)),
  tick:Number(document.getElementById("seek").value),
}));

test("explicit Live off survives an absent seed and a completed match",async({page})=>{
  let calls=0;
  await page.route("**/api/show",route=>{calls++;return route.fulfill({status:503,body:"offline"});});
  await page.goto("/exhibition.html?live=0&tick=21600");
  await ready(page);
  await expect(page.locator("#live")).toHaveAttribute("aria-pressed","false");
  const before=await state(page);
  await page.waitForTimeout(5600);
  expect((await state(page)).seed).toBe(before.seed);
  expect(calls).toBe(0);
  await expect(page.locator("#source")).toHaveText("Seed replay");
});

test("continuous play survives an unavailable worker and books a rested pairing",async({page})=>{
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.addInitScript(()=>{
    window.Worker=class {constructor(){throw Error("Worker unavailable in this browser");}};
    window.requestAnimationFrame=callback=>setTimeout(()=>callback(performance.now()),1500);
    window.cancelAnimationFrame=clearTimeout;
  });
  await page.goto("/exhibition.html?live=1&a=chad&b=dale&seed=87&rules=19&tick=18000");
  await ready(page);
  await expect.poll(async()=>new URL(page.url()).searchParams.get("seed"),{timeout:30000}).not.toBe("87");
  await ready(page);
  const current=await state(page);
  expect(current.ids.every(id=>!["chad","dale"].includes(id))).toBe(true);
  const history=await page.evaluate(()=>JSON.parse(localStorage.getItem("ringfall2.ringside.20")));
  const first=history.find(entry=>entry.seed===87);
  expect(first.pattern).toBe(measureBout(first).pattern);
  await expect(page.locator("#source")).toContainText("Local continuous show");
  await expect(page.locator("#live")).toHaveAttribute("aria-pressed","true");
  expect(errors).toEqual([]);
});

test("a federation card joins the current tick, shares exact rules, and yields to replay controls",async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,"clipboard",{value:{writeText:text=>{window.shared=text;}}});
    localStorage.setItem("ringfall2.settings",JSON.stringify({reduced:true}));
  });
  await page.route("**/api/show",route=>{
    const now=Date.now();
    return route.fulfill({json:{now,rules:20,current:{ids:["chad","dale"],venue:"dome",seed:19117,
      format:"standard",difficulty:"hard",rules:20,strategy:"counter",start:now-18000,end:now+150000},next:null}});
  });
  await page.goto("/exhibition.html");
  await ready(page);
  await expect(page.locator("#source")).toHaveText("Federation broadcast");
  expect((await state(page)).tick).toBeGreaterThanOrEqual(1080);
  await page.locator("#view-angle").click();
  await expect(page.locator("#source")).toHaveText("Federation broadcast");
  await page.locator("#share").click();
  const shared=new URL(await page.evaluate(()=>window.shared));
  expect(shared.searchParams.get("strategy")).toBe("counter");
  expect(shared.searchParams.get("rules")).toBe("20");
  expect(shared.searchParams.get("live")).toBe("0");
  expect(shared.searchParams.has("broadcast")).toBe(false);
  await page.locator("#pause").click();
  await expect(page.locator("#source")).toContainText("Local continuous show");
  const paused=await state(page);
  await page.waitForTimeout(250);
  expect((await state(page)).tick).toBe(paused.tick);
  for(const [width,height] of [[320,630],[744,345]]){
    await page.setViewportSize({width,height});
    const layout=await page.evaluate(()=>({
      width:document.documentElement.scrollWidth,
      missed:[...document.querySelectorAll("header > *, #timeline > *, #tools button:not([hidden]), #source")]
        .filter(element=>{const r=element.getBoundingClientRect();return r.left<0 || r.right>innerWidth+.5 || r.bottom>innerHeight+.5;})
        .map(element=>element.id||element.tagName),
    }));
    expect(layout.width).toBe(width);
    expect(layout.missed).toEqual([]);
  }
  await page.locator("#replay").click();
  expect((await state(page)).tick).toBeLessThan(120);
});

test("rapid Next clicks commit only one new card",async({page})=>{
  await page.goto("/exhibition.html?live=0&a=chad&b=dale&seed=87&rules=19");
  await ready(page);
  await expect.poll(async()=>(await state(page)).tick).toBeGreaterThan(12);
  await page.evaluate(()=>{document.getElementById("next").click();document.getElementById("next").click();});
  await expect.poll(async()=>new URL(page.url()).searchParams.get("seed"),{timeout:60000}).not.toBe("87");
  await ready(page);
  const history=await page.evaluate(()=>JSON.parse(localStorage.getItem("ringfall2.ringside.20")));
  expect(history.length).toBe(1);
  expect(history[0].seed).toBe(87);
  expect((await state(page)).ids.every(id=>!["chad","dale"].includes(id))).toBe(true);
});

test("the federation broadcast advances across a real finish without replaying the old card",async({page})=>{
  await page.addInitScript(()=>{
    window.requestAnimationFrame=callback=>setTimeout(()=>callback(performance.now()),1500);
    window.cancelAnimationFrame=clearTimeout;
  });
  const first={ids:["chad","dale"],seed:87,venue:"dome",format:"standard",rules:19,difficulty:"hard"};
  const second={...first,ids:["atlas","beer_bandit_bill"],seed:91,venue:"yard"};
  const duration=measureBout(first).ticks/60*1000;
  const nextDuration=measureBout(second).ticks/60*1000;
  let boundary;
  await page.route("**/api/show",route=>{
    const now=Date.now();
    boundary??=now+12000;
    const current={...first,start:boundary-duration-5000,end:boundary};
    const next={...second,start:boundary,end:boundary+nextDuration+5000};
    return route.fulfill({json:{now,rules:19,current:now<boundary?current:next,next:now<boundary?next:null}});
  });
  await page.goto("/exhibition.html");
  await ready(page);
  await expect(page.locator("#source")).toHaveText("Federation broadcast");
  expect((await state(page)).seed).toBe("87");
  await expect.poll(async()=>new URL(page.url()).searchParams.get("seed"),{timeout:35000}).toBe("91");
  await ready(page);
  await expect(page.locator("#source")).toHaveText("Federation broadcast");
  expect((await state(page)).ids).toEqual(second.ids);
});

test("invalid remote cards fall back to a playable local continuous show",async({page})=>{
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.route("**/api/show",route=>route.fulfill({json:{now:Date.now(),current:{
    ids:["not-a-fighter","dale"],venue:"dome",seed:42,rules:20,start:Date.now()-1000,end:Date.now()+60000,
  }}}));
  await page.goto("/exhibition.html");
  await ready(page);
  await expect(page.locator("#source")).toContainText("Local continuous show");
  await expect(page.locator("#live")).toHaveAttribute("aria-pressed","true");
  await expect.poll(async()=>(await state(page)).tick).toBeGreaterThan(12);
  expect(errors).toEqual([]);
});
