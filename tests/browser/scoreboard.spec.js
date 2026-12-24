import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/scoreboard.spec.js
import {test,expect} from "@playwright/test";
test("Inside three plays from keyboard through the final scoreboard and the replay",async({page})=>{
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto("/?mode=training&drill=inside");
  await openDeskSection(page,"custom-match");
  await page.locator("#start").click();
  await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
  const board=page.locator("#fighters-hud .live-score");
  await expect(board).toHaveCount(2);
  const hits=board.first().locator("[data-stat=hits] strong");
  await page.keyboard.press("l");
  await expect(page.locator("#coach")).toContainText("Link three",{timeout:15000});
  for(let i=1;i<=3;i++){
    await page.keyboard.press(i===2?"k":"j");
    await expect(hits).toHaveText(String(i),{timeout:15000});
  }
  await page.keyboard.press("y");
  await expect(page.locator("#overlay-title")).toHaveText("Drill complete",{timeout:30000});
  await expect(page.locator("#scorecard tbody td")).toHaveText(["4","0","0","0","1","0"]);
  await page.getByRole("button",{name:"Watch replay",exact:true}).click();
  await expect(hits).toHaveText("0",{timeout:20000});
  await expect(page.locator("#overlay-kicker")).toHaveText("REPLAY · FINAL",{timeout:60000});
  await expect(page.locator("#scorecard tbody td")).toHaveText(["4","0","0","0","1","0"]);
  expect(errors).toEqual([]);
});

test("daily card opens on touch with visible live goals and both score lines clear of the clock",async({browser})=>{
  const context=await browser.newContext({hasTouch:true,isMobile:true,viewport:{width:375,height:740}});
  const page=await context.newPage();
  await page.goto("/");
  await openDeskSection(page,"custom-match");
  await page.locator("#daily-play").tap();
  await expect(page.locator("#daily-live")).toBeVisible({timeout:60000});
  await expect(page.locator("#daily-live")).toContainText("blocks");
  await expect(page.locator(".live-score")).toHaveCount(2);
  for(const [width,height] of [[375,740],[740,375],[820,1100]]) {
    await page.setViewportSize({width,height});
    const clock=await page.locator("#clock").boundingBox();
    const left=await page.locator(".live-score").first().boundingBox();
    const right=await page.locator(".live-score").last().boundingBox();
    expect(left.x+left.width).toBeLessThan(clock.x);
    expect(right.x).toBeGreaterThan(clock.x+clock.width);
    expect(await page.locator(".live-score").first().evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
  }
  await context.close();
});

test("spectator totals reflect the displayed recording tick",async({page})=>{
  await page.goto("/exhibition.html?live=0&a=chad&b=dale&rules=23&venue=dome&seed=43&tick=18000");
  await expect(page.locator("#pause")).toBeEnabled({timeout:60000});
  const hits=page.locator(".live-score [data-stat=hits] strong");
  expect((await hits.allTextContents()).some(x=>Number(x)>0)).toBeTruthy();
  await page.locator("#seek").evaluate(el=>{
    el.value=0;el.dispatchEvent(new Event("input",{bubbles:true}));
  });
  await expect(hits).toHaveText(["0","0"]);
});
