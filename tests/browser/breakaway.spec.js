import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/breakaway.spec.js
import {test,expect} from "@playwright/test";

test("Air time accepts keyboard Jump then Punch and Jump then Kick on the fitted rigs",async({page},info)=>{
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",msg=>{if(/shader error|validate_status|error compiling/i.test(msg.text()))errors.push(msg.text());});
  await page.goto("/?mode=training&drill=airborne");
  await openDeskSection(page,"custom-match");
  await page.locator("#start").click();
  await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
  await expect(page.locator("#coach")).toContainText("Jump then Punch");
  await page.keyboard.press("Space");
  await page.keyboard.press("j");
  await expect(page.locator("#coach")).toContainText("Jump then Kick",{timeout:20000});
  await page.screenshot({path:info.outputPath("air-time.jpg")});
  await page.keyboard.press("Space");
  await page.keyboard.press("k");
  await expect(page.locator("#overlay-title")).toHaveText("Drill complete",{timeout:20000});
  expect(errors).toEqual([]);
});
test.describe("escape inputs on the running match clock",()=>{
// A DOM and canvas snapshot per native tap stalled the driver for 600+ ms.
// Keep explicit screenshots, trace events and actual tap spacing.
test.use({trace:{mode:"retain-on-failure",screenshots:false,snapshots:false,sources:true,attachments:true}});
test("Beat the count accepts repeated taps on the primary touch controls",async({browser},info)=>{
  const context=await browser.newContext({hasTouch:true,isMobile:true,viewport:{width:820,height:410}});
  const page=await context.newPage();
  await page.goto("/?mode=training&drill=breakout");
  await openDeskSection(page,"custom-match");
  await page.locator("#start").tap();
  await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
  await expect(page.locator("#match-meter.struggle")).toBeVisible({timeout:60000});
  await expect(page.locator("#meter-name")).toContainText("Kick out");
  const title=page.locator("#overlay-title");
  const points=await Promise.all(["punch","kick"].map(k=>page.locator('[data-control="'+k+'"]').boundingBox()));
  await page.screenshot({path:info.outputPath("escape-touch.jpg")});
  // Direct touchscreen events avoid requiring a settled animation and two
  // rendered frames between taps on software WebGL.
  const taps=[];
  for(let n=0;n<24 && !await page.locator("#overlay").isVisible();n++){
    taps.push(Math.round(performance.now()));
    const {x,y,width,height}=points[n%2];
    await page.touchscreen.tap(x+width/2,y+height/2);
    await page.waitForTimeout(92);
  }
  await info.attach("touch-intervals-ms",{body:JSON.stringify(taps.slice(1).map((t,i)=>t-taps[i])),
    contentType:"application/json"});
  await expect(title).toHaveText("Drill complete",{timeout:12000});
  await context.close();
});

test("paced escape survives a reload and lets a defender break the clutch",async({page},info)=>{
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto("/?mode=training&drill=clutch");
  await page.locator("#controls").click();
  await page.locator("#paced-escape").check();
  await page.locator("#close-help").click();
  await page.reload();
  await expect(page.locator("#paced-escape")).toBeChecked();
  await openDeskSection(page,"custom-match");
  await page.locator("#start").click();
  await expect(page.locator("#match-meter.struggle")).toBeVisible({timeout:60000});
  await expect(page.locator("#meter-name")).toContainText("Break hold");
  await expect(page.locator("#pin-note")).toContainText("Tap now");
  await page.screenshot({path:info.outputPath("clutch.jpg")});
  for(let n=0;n<24 && !await page.locator("#overlay").isVisible();n++){
    await page.keyboard.press("j");
    await page.waitForTimeout(125);
  }
  await expect(page.locator("#overlay-title")).toHaveText("Drill complete",{timeout:12000});
  expect(errors).toEqual([]);
});
});
