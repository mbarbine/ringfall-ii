import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/gamepad-stall.spec.js
import {test,expect} from "@playwright/test";

test("a 60 ms controller pulse starts once during a paint stall and finishes after paint resumes",async({page})=>{
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.addInitScript(()=>{
    window.pad={axes:[0,0],buttons:Array.from({length:12},()=>({pressed:false}))};
    Object.defineProperty(navigator,"getGamepads",{value:()=>[window.pad]});
    const render=requestAnimationFrame.bind(window);
    window.paintProbe={delivered:0,held:0};
    window.requestAnimationFrame=fn=>render(function deliver(time){
      if(window.holdPaint){window.paintProbe.held++;render(deliver);}
      else{window.paintProbe.delivered++;fn(time);}
    });
  });
  try {
    await page.goto("/");
    await openDeskSection(page,"custom-match");
    await page.locator("[data-mode=training]").click();
    if(process.env.FRWF_SOFTWARE_COMPOSITOR==="1") {
      await page.locator("#controls").click();
      await page.locator("#graphics").selectOption("performance");
      await page.locator("#close-help").click();
    }
    await expect(page.locator("#player")).toHaveValue("king");
    await page.locator("#drill").selectOption("throw");
    await page.locator("#start").click();
    await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
    await page.keyboard.down("d");
    try {
      await expect.poll(async()=>parseFloat(await page.locator("#range").innerText()),
        {timeout:30000,intervals:[30,30,40]}).toBeLessThan(1.2);
    } finally {await page.keyboard.up("d");}
    await page.keyboard.press("l");
    await expect(page.locator("#coach")).toContainText("Tie-up secured");
    await page.evaluate(()=>{window.holdPaint=true;});
    await page.waitForFunction(()=>window.paintProbe.held>0,null,{polling:50});
    await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,200)));
    const frames=await page.evaluate(()=>window.paintProbe.delivered);
    await page.evaluate(()=>new Promise(resolve=>{
      window.pad.buttons[3].pressed=true;
      setTimeout(()=>{window.pad.buttons[3].pressed=false;resolve();},60);
    }));
    await expect(page.locator("#feed")).toContainText("Voltage Jackhammer",{timeout:5000});
    expect(await page.evaluate(()=>window.pad.buttons[3].pressed)).toBe(false);
    expect(await page.evaluate(()=>window.paintProbe.delivered)).toBe(frames);
    // Polling must not run an unattended throw behind a frozen picture.
    await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,1200)));
    await expect(page.locator("#fighters-hud .fighter-stats").nth(1)).toContainText("100 HP");
    expect(await page.evaluate(()=>window.paintProbe.delivered)).toBe(frames);
    await page.evaluate(()=>{window.holdPaint=false;});
    await expect.poll(()=>page.evaluate(()=>window.paintProbe.delivered),{timeout:5000}).toBeGreaterThan(frames);
    await expect(page.locator("#fighters-hud .fighter-stats").nth(1)).not.toContainText("100 HP",{timeout:20000});
    expect(errors).toEqual([]);
  } finally {await page.evaluate(()=>{window.holdPaint=false;}).catch(()=>{});}
});
