import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/pad.spec.js
import { test, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { controlLayout } from "./context-layout.mjs";

const pad=(page,key)=>page.locator('.buttons [data-primary][data-control="'+key+'"]');
async function training(page,drill) {
  await page.goto("/?mode=training&drill="+drill);
  if(process.env.FRWF_SOFTWARE_COMPOSITOR==="1") {
    await page.locator("#controls").click();
    await page.locator("#graphics").selectOption("performance");
    await page.locator("#close-help").click();
  }
  await openDeskSection(page,"custom-match");
  await page.locator("#start").click();
  await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
  await expect(page.locator("#range")).toContainText("m");
}
async function point(page,key,id) {
  const box=await pad(page,key).boundingBox();
  return {id,x:box.x+box.width/2,y:box.y+box.height/2};
}
async function capture(page,name) {
  if(!process.env.FRWF_CAPTURE_DIR)return;
  await mkdir(process.env.FRWF_CAPTURE_DIR,{recursive:true});
  await page.screenshot({path:join(process.env.FRWF_CAPTURE_DIR,name+".png")});
}

test("desktop mouse uses the same six primaries and lands the labelled elbow",async({page})=>{
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.setViewportSize({width:1280,height:800});
  await training(page,"mat");
  await expect(page.locator(".buttons button:visible")).toHaveCount(6);
  expect(await page.locator(".buttons button:visible").evaluateAll(nodes=>nodes.map(n=>n.dataset.control)))
    .toEqual(["punch","kick","grapple","guard","action","jump"]);
  await expect(pad(page,"jump")).toHaveAttribute("data-command","jump");
  await expect(pad(page,"punch")).toHaveAccessibleName("Punch · Elbow");
  await expect(pad(page,"punch")).toHaveAttribute("aria-keyshortcuts","J");
  await capture(page,"combat-pad-desktop");
  await pad(page,"punch").click();
  await expect(page.locator("#feed")).toContainText("Jumping elbow drop",{timeout:20000});
  await expect(page.locator(".fighter-stats").nth(1)).not.toContainText("100 HP",{timeout:20000});
  await expect(page.locator("#overlay-title")).toHaveText("Drill complete",{timeout:30000});
  expect(errors).toEqual([]);
});

test("Jump stays on the primary pad and the real authority turns it into a pin after a mouse throw",async({page})=>{
  await training(page,"throw");
  await expect(page.locator("#player")).toHaveValue("king");
  const stick=await page.locator("#stick").boundingBox();
  await page.mouse.move(stick.x+stick.width/2,stick.y+stick.height/2);
  await page.mouse.down();
  await page.mouse.move(stick.x+stick.width*.91,stick.y+stick.height/2);
  try {
    await expect.poll(async()=>parseFloat(await page.locator("#range").textContent()),{timeout:30000,intervals:[30,50,100]})
      .toBeLessThan(1.2);
  } finally {await page.mouse.up();}
  await pad(page,"grapple").click();
  await expect(page.locator("#coach")).toContainText("Tie-up secured",{timeout:15000});
  await pad(page,"action").click();
  await expect(page.locator("#feed")).toContainText("Voltage Jackhammer",{timeout:15000});
  await expect(pad(page,"jump")).toHaveText("Pin",{timeout:30000});
  await expect(pad(page,"action")).toHaveText("Cover");
  await expect(pad(page,"jump")).toHaveAttribute("data-command","jump");
  await expect(page.locator("#moves-tray")).toBeHidden();
  await pad(page,"jump").click();
  await expect(page.locator("#overlay-title")).toHaveText("Drill complete",{timeout:30000});
});

test("phone and tablet retain reachable primaries through rotation and keep Dodge secondary",async({browser,baseURL})=>{
  const context=await browser.newContext({baseURL,hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
  try {
    const page=await context.newPage();
    await training(page,"mat");
    for(const [width,height] of [[390,844],[320,510],[844,390],[1024,768]]) {
      await page.setViewportSize({width,height});
      await expect(page.locator(".buttons button:visible")).toHaveCount(6);
      await expect(page.locator("#more-moves")).toHaveAttribute("aria-expanded","false");
      await expect(page.locator("#calls")).toBeVisible();
      await expect(page.locator("#calls button:visible")).toHaveCount(4);
      await expect.poll(async()=>(await controlLayout(page)).issues,{timeout:15000}).toEqual([]);
      await page.locator("#more-moves").tap();
      await expect(page.locator('#moves-tray [data-control="headbutt"]')).toBeVisible();
      await expect(page.locator('#moves-tray [data-control="throw"]')).toBeVisible();
      await expect.poll(async()=>(await controlLayout(page)).issues,{timeout:15000}).toEqual([]);
      await page.locator("#more-moves").tap();
      if(width===390)await capture(page,"combat-pad-phone");
      if(width===844)await capture(page,"combat-pad-landscape");
    }
    await page.locator("#more-moves").tap();
    await expect(page.locator('#moves-tray [data-control="dodge"]')).toBeVisible();
    await expect(pad(page,"jump")).toBeVisible();
    await expect(page.locator('[data-control="jump"]')).toHaveCount(1);
    await page.locator("#more-moves").tap();
    await expect(page.locator("#moves-tray")).toBeHidden();
  } finally {await context.close();}
});

test("a held Guard plus a second thumb selects Mount, and a cancelled slide cannot leave Guard stuck",async({browser,baseURL})=>{
  const context=await browser.newContext({baseURL,hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
  try {
    const page=await context.newPage();
    await training(page,"mat");
    const session=await context.newCDPSession(page);
    const guard=await point(page,"guard",1),hand=await point(page,"punch",2);
    await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[guard]});
    await expect(pad(page,"punch")).toHaveText("Mount",{timeout:10000});
    await session.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{...guard,x:hand.x,y:hand.y}]});
    await session.send("Input.dispatchTouchEvent",{type:"touchCancel",touchPoints:[]});
    await expect(page.locator(".touch .held,.touch .tracking")).toHaveCount(0);
    await expect(pad(page,"guard")).toHaveAttribute("aria-pressed","false",{timeout:10000});
    await expect(pad(page,"punch")).toHaveText("Elbow");
    await expect(page.locator(".fighter-stats").nth(1)).toContainText("100 HP");
    await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[guard]});
    await expect(pad(page,"punch")).toHaveAccessibleName("Punch · Mount",{timeout:10000});
    await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[guard,hand]});
    await session.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await expect(page.locator("#feed")).toContainText("Pounce",{timeout:20000});
    await page.waitForFunction(()=>document.querySelector("#coach").textContent.includes("Punch now"),null,{timeout:20000,polling:20});
    await page.touchscreen.tap(hand.x,hand.y);
    await expect(page.locator("#feed")).toContainText("Mounted strike",{timeout:20000});
    await expect(page.locator(".fighter-stats").nth(1)).not.toContainText("100 HP",{timeout:20000});
    await session.detach();
  } finally {await context.close();}
});

test("More Headbutt and Throw dispatch separate live attacks from the same grip",async({page})=>{
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  for(const act of ["headbutt","throw"]) {
    await training(page,"inside");
    await pad(page,"grapple").click();
    await expect(page.locator("#coach")).toContainText("Link three",{timeout:15000});
    await page.locator("#more-moves").click();
    await page.locator('#moves-tray [data-control="'+act+'"]').click();
    const hits=page.locator('#fighters-hud .live-score').first().locator('[data-stat="hits"] strong');
    await expect(hits).toHaveText("1",{timeout:25000});
    if(act==="headbutt")await expect(page.locator("#feed")).toContainText(/headbutt/i);
    else await expect(page.locator('#fighters-hud .live-score').nth(1).locator('[data-stat="falls"] strong'))
      .toHaveText("1",{timeout:25000});
    await expect(page.locator("#fighters-hud .fighter-stats").nth(1)).not.toContainText("100 HP");
  }
  expect(errors).toEqual([]);
});
