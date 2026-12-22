// tests/browser/match-entry-regression.spec.js
import {test,expect} from "@playwright/test";
// Slow software rendering gets more observation time, with the same clock target.
const completionTimeout=process.env.FRWF_SOFTWARE_COMPOSITOR==="1"?60000:18000;

for(const id of ["quick","start","first-exchange","gym","open-rules-exhibition"]){
  test("match launcher #"+id+" opens a real rendered card",async({page})=>{
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    await page.goto("/");
    await page.locator("#controls").click();
    await page.locator("#graphics").selectOption("performance");
    await page.locator("#entrances").uncheck();
    await page.locator("#close-help").click();
    await page.locator("#"+id).click();
    await expect(page.locator("#game")).toBeVisible({timeout:60000});
    await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
    await expect(page.locator("#arena")).toBeVisible();
    if(id==="quick"){
      await expect(page.locator("#clock")).not.toHaveText("5:00",{timeout:18000});
      for(let n=0;n<20;n++){
        await page.keyboard.press(n%3?"k":"j");
        await page.waitForTimeout(320);
      }
      await expect.poll(async()=>{
        const [min,sec]=(await page.locator("#clock").innerText()).split(":").map(Number);
        return min*60+sec;
      },{timeout:completionTimeout}).toBeLessThan(294);
      await expect(page.locator("#overlay")).toBeHidden();
    }
    expect(errors).toEqual([]);
  });
}
