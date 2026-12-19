// tests/browser/quick-match-opening.spec.js
import {test,expect} from "@playwright/test";

for(const device of ["keyboard","touch"]){
  test("quick match "+device+" opening remains live past the reported five-second stall",async({browser,baseURL})=>{
    const touch=device==="touch";
    const context=await browser.newContext({baseURL,hasTouch:touch,isMobile:touch,
      viewport:touch?{width:390,height:844}:{width:960,height:540}});
    try{
      const page=await context.newPage(),errors=[];
      page.on("pageerror",e=>errors.push(e.message));
      await page.goto("/");
      await expect(page.locator(".hero-actions").getByRole("button")).toHaveCount(1);
      await expect(page.locator(".hero-actions").getByRole("link")).toHaveCount(2);
      await page.locator("#controls").click();
      await page.locator("#graphics").selectOption("performance");
      await page.locator("#entrances").uncheck();
      await page.locator("#close-help").click();
      await page.locator("#format").selectOption("brawl");
      await page.locator("#difficulty").selectOption("hard");
      await page.locator("#venue").selectOption("backstage");
      await page.locator("#quick").click();
      await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
      await expect(page.locator("#intro")).toBeHidden();
      const clock=page.locator("#clock");
      await expect(clock).not.toHaveText("5:00",{timeout:18000});
      const seconds=async()=>{const [m,s]=(await clock.innerText()).split(":").map(Number);return m*60+s;};
      for(let batch=0;batch<4;batch++){
        const before=await seconds();
        for(let i=0;i<8;i++){
          if(touch)await page.locator('.buttons [data-control="'+(i%2?"punch":"kick")+'"]').tap();
          else await page.keyboard.press(i%2?"j":"k");
          await page.waitForTimeout(250);
        }
        await expect.poll(seconds,{timeout:18000,message:"Combat clock stalled"}).toBeLessThan(before);
        await expect(page.locator("#overlay")).toBeHidden();
      }
      await expect.poll(seconds,{timeout:18000}).toBeLessThan(294);
      expect(errors).toEqual([]);
    } finally{await context.close();}
  });
}
