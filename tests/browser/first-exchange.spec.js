import {openDeskSection} from "./desk-navigation.mjs";
import {test,expect} from "@playwright/test";

test("the match desk teaches one playable exchange and offers a real match on completion",async({page})=>{
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto("/?stats=1");
  await page.locator("#controls").click();
  await page.locator("#graphics").selectOption("performance");
  await page.locator("#frame-stats").check();
  await page.locator("#close-help").click();
  await openDeskSection(page,"practice");
  await page.getByRole("button",{name:"Learn your first exchange"}).click();
  const cue=page.locator("#gym-line");
  const quick=page.locator("#gym-quick");
  await expect(cue).toContainText("Move with the stick",{timeout:60000});
  await expect(quick).toBeHidden();
  await page.keyboard.down("d");
  try{await expect(cue).toContainText("land a Punch or Kick",{timeout:12000});}
  finally{await page.keyboard.up("d");}
  await page.keyboard.press("j");
  await expect(cue).toContainText("Hold Guard",{timeout:12000});
  await page.keyboard.down("i");
  try{await expect(cue).toContainText("tap Grab",{timeout:20000});}
  finally{await page.keyboard.up("i");}
  // The guard contact can still own the pose; allow the regular grab input
  // to be retried after recovery without advancing the checkpoint by timeout.
  await expect.poll(async()=>{
    if(!await quick.isVisible())await page.keyboard.press("l");
    return await quick.isVisible();
  },{timeout:18000,intervals:[350,500,850]}).toBe(true);
  await expect(cue).toContainText("First exchange complete");
  await expect(quick).toBeEnabled();
  await expect(page.locator("#frame-readout")).toContainText(/Press to pose \d+ ms/,{timeout:20000});
  expect(errors).toEqual([]);
});
