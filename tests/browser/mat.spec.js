import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/mat.spec.js
import { test, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

function observeErrors(page) {
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",message=>{
    if(message.type()==="error"&&/WebGL|GL_INVALID|shader|THREE\./i.test(message.text()))
      errors.push(message.text());
  });
  return errors;
}
async function training(page,drill) {
  await page.goto("/?mode=training&drill="+drill);
  await openDeskSection(page,"custom-match");
  await page.locator("#start").click();
  await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
  await expect(page.locator("#range")).toContainText("m");
}
async function capture(page,name) {
  if(!process.env.FRWF_CAPTURE_DIR)return;
  await mkdir(process.env.FRWF_CAPTURE_DIR,{recursive:true});
  await page.screenshot({path:join(process.env.FRWF_CAPTURE_DIR,name+".png")});
}

test("the mat lesson accepts keyboard elbow and leg drops through impact and recovery",async({page})=>{
  const errors=observeErrors(page);
  for(const [key,name] of [["j","Jumping elbow drop"],["k","Jumping leg drop"]]) {
    await training(page,"mat");
    await expect(page.locator("#coach")).toContainText("Punch elbow");
    await page.keyboard.press(key);
    await expect(page.locator("#feed")).toContainText(name,{timeout:15000});
    await expect(page.locator("#fighters-hud .fighter-stats").nth(1)).not.toContainText("100 HP",{timeout:20000});
    if(key==="j")await capture(page,"ground-elbow-contact");
    await expect(page.locator("#overlay-title")).toHaveText("Drill complete",{timeout:30000});
  }
  expect(errors).toEqual([]);
});

test("the apron lesson pulls a downed wrestler from the ring and completes after landing",async({page})=>{
  const errors=observeErrors(page);
  await training(page,"apron");
  await expect(page.locator("#coach")).toContainText("Grab feet to pull out");
  await page.keyboard.press("l");
  await expect(page.locator("#feed")).toContainText("Apron pull-out",{timeout:15000});
  await capture(page,"ground-apron-pull");
  await expect(page.locator("#fighters-hud .fighter-stats").nth(1)).not.toContainText("100 HP",{timeout:20000});
  await expect(page.locator("#overlay-title")).toHaveText("Drill complete",{timeout:30000});
  expect(errors).toEqual([]);
});

test.describe("mobile ground combat",()=>{
  test.use({hasTouch:true,viewport:{width:390,height:844}});
  test("context labels support a guarded pounce and a separate mounted punch",async({page})=>{
    const errors=observeErrors(page);
    await training(page,"mat");
    const punch=page.locator('[data-control="punch"]');
    await expect(punch).toHaveText("Elbow");
    await expect(page.locator('[data-control="kick"]')).toHaveText("Leg drop");
    const guardBox=await page.locator('[data-control="guard"]').boundingBox();
    const punchBox=await punch.boundingBox();
    const session=await page.context().newCDPSession(page);
    const guard={id:1,x:guardBox.x+guardBox.width/2,y:guardBox.y+guardBox.height/2};
    const hand={id:2,x:punchBox.x+punchBox.width/2,y:punchBox.y+punchBox.height/2};
    try {
      await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[guard]});
      await expect(punch).toHaveText("Mount",{timeout:10000});
      await expect(page.locator('[data-control="kick"]')).toHaveText("Plunge");
      await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[guard,hand]});
      await session.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      await expect(page.locator("#feed")).toContainText("Pounce",{timeout:15000});
      await page.waitForFunction(()=>document.querySelector("#coach").textContent.includes("Punch now"),null,{timeout:20000,polling:20});
      await page.touchscreen.tap(hand.x,hand.y);
      await expect(page.locator("#feed")).toContainText("Mounted strike",{timeout:15000});
      await capture(page,"ground-mounted-mobile");
      await expect(page.locator("#overlay-title")).toHaveText("Drill complete",{timeout:30000});
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      expect(errors).toEqual([]);
    } finally {
      await session.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]}).catch(()=>{});
      await session.detach();
    }
  });
});

test("a mounted body hook registers once from the visible Kick control",async({page})=>{
  const errors=observeErrors(page);
  await training(page,"mat");
  await page.keyboard.down("i");
  try {
    await page.keyboard.press("j");
    await expect(page.locator("#feed")).toContainText("Pounce",{timeout:15000});
  } finally {await page.keyboard.up("i");}
  const button=page.locator('[data-control="kick"]');
  await expect(button).toHaveText("Body hook",{timeout:15000});
  await button.click();
  await expect(page.locator("#feed")).toContainText("Mounted body hook",{timeout:15000});
  await capture(page,"ground-body-hook");
  await expect(page.locator("#overlay-title")).toHaveText("Drill complete",{timeout:30000});
  expect(errors).toEqual([]);
});

test.describe("automatic contextual ground shortcuts",()=>{
 test.use({hasTouch:true,viewport:{width:390,height:844}});
 test("ground offense is visible and executable without opening More",async({page},info)=>{
  const errors=observeErrors(page);
  await training(page,"mat");
  await expect(page.locator("#more-moves")).toHaveAttribute("aria-expanded","false");
  const row=page.locator("#calls");
  await expect(row).toBeVisible();
  await expect(row.locator("button:visible")).toHaveText(["Elbow drop","Leg drop","Head plunge","Mount"]);
  const elbow=row.getByRole("button",{name:"Elbow drop",exact:true});
  await expect(elbow).toBeEnabled();
  await info.attach("ground-shortcuts",{body:await page.screenshot(),contentType:"image/png"});
  await elbow.tap();
  await expect(page.locator("#feed")).toContainText("Jumping elbow drop",{timeout:20000});
  await expect(page.locator("#fighters-hud .fighter-stats").nth(1)).not.toContainText("100 HP",{timeout:20000});
  await expect(page.locator("#overlay-title")).toHaveText("Drill complete",{timeout:30000});
  expect(errors).toEqual([]);
 });
});
