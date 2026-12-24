import {openDeskSection} from "./desk-navigation.mjs";
import {test,expect} from "@playwright/test";

test("the showground tracks real walking distance, then the gate opens the real bout",async({page})=>{
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto("/?mode=ground");
  await page.locator("#controls").click();
  await page.locator("#graphics").selectOption("performance");
  await page.locator("#close-help").click();
  await openDeskSection(page,"custom-match");
  await page.locator("#start").click();
  const coach=page.locator("#coach"),map=page.locator("#ground-map");
  await expect(coach).toContainText(/FRWF Arena · 9 m on foot/,{timeout:60000});
  const size=await map.boundingBox();
  await map.click({position:{x:size.width*0.70,y:size.height*0.24}});
  await expect(coach).toContainText(/Training Hall · \d+ m on foot/);
  await map.click({position:{x:size.width*0.50,y:size.height*0.26}});
  await expect(coach).toContainText(/FRWF Arena · 9 m on foot/);
  await page.keyboard.down("w");
  try {await expect(coach).toContainText("Action to challenge",{timeout:60000});}
  finally {await page.keyboard.up("w");}
  await page.keyboard.press("e");
  await expect(page.locator("#ground-map")).toHaveCount(0,{timeout:60000});
  await expect(page.locator("#venue-name")).toHaveText("FRWF Arena",{timeout:60000});
  await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
  await expect(page.locator("#hud")).toBeVisible();
  expect(errors).toEqual([]);
});
