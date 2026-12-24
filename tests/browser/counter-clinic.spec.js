import {openDeskSection} from "./desk-navigation.mjs";
import {expect,test} from "@playwright/test";

test("the Counter clinic teaches actual defensive openings and two different replies",async({page})=>{
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto("/");
  await page.locator("#controls").click();
  await page.locator("#graphics").selectOption("performance");
  await page.locator("#close-help").click();
  await openDeskSection(page,"practice");
  await page.getByRole("button",{name:"Practice counters"}).click();
  const cue=page.locator("#gym-line"),quick=page.locator("#gym-quick");
  await expect(cue).toContainText("Round 1/2",{timeout:60000});
  await expect(quick).toBeHidden();
  for(const [action,r,reached] of [["Punch",1,"Round 2/2"],["Kick",2,"Both counters landed"]]){
    const key=action==="Punch"?"j":"k";
    await expect.poll(async()=>{
      const current=await cue.innerText();
      if(current.includes(reached))return true;
      if(current.includes("Round "+r+"/2") && current.includes("Opening!")){
        await page.keyboard.up("i");
        await page.keyboard.press(key);
      }else await page.keyboard.down("i");
      return false;
    },{timeout:45000,intervals:[100,170,230]}).toBe(true);
    await page.keyboard.up("i");
  }
  await expect(quick).toBeEnabled();
  expect(errors).toEqual([]);
});
