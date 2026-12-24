import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/visual-action-qualification.spec.js
import {test,expect} from "@playwright/test";
import {moveAt,currentRules} from "../../src/league.js";

for(const [key,act,kind] of [["j","punch","P"],["k","kick","K"]]){
  test("ten deliberate "+act+" edges produce ten distinct presented attempts",async({page},info)=>{
    const errors=[];page.on("pageerror",e=>errors.push(e.message));
    await page.goto("/?visualAudit=1&gameplayEvidence=1");
    await openDeskSection(page,"custom-match");
    await page.locator("[data-mode=training]").click();
    await page.locator("#drill").selectOption("timing");
    await page.locator("#controls").click();
    await page.locator("#graphics").selectOption("performance");
    await page.locator("#entrances").uncheck();
    await page.locator("#close-help").click();
    await page.locator("#start").click();
    await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
    // A deliberate out-of-range attempt must still animate. Avoid ending a
    // finite scoring drill before the ten-press contract can be measured.
    await page.keyboard.down("a");
    try{await expect.poll(async()=>parseFloat(await page.locator("#range").innerText()),{timeout:20000}).toBeGreaterThan(3.2);}
    finally{await page.keyboard.up("a");}
    const report=()=>page.evaluate(()=>window.frwfVisualAudit());
    try{
      // Preserve rapid edges, but only ask for attempts the wrestler can pay for.
      for(let n=0;n<10;n++){
        if(act==="kick" && n===5){
          await expect.poll(async()=>(await report()).rows.filter(r=>r.act===act&&r.status==="started").length,{timeout:15000}).toBe(5);
          const cost=5*moveAt("front_kick",currentRules).staminaCost;
          await expect.poll(()=>page.evaluate(()=>{
            const player=window.frwfGameplayEvidence(true).latest.players[0];
            return player.mode==="ready"?player.stamina:0;
          }),{timeout:20000}).toBeGreaterThanOrEqual(cost);
        }
        await page.keyboard.press(key);
        await page.waitForTimeout(50);
      }
      await expect.poll(async()=>(await report()).rows.filter(r=>r.act===act).length,{timeout:90000}).toBe(10);
      await expect.poll(async()=>(await report()).rows.filter(r=>r.act===act&&r.status==="started"&&r.kind===kind&&r.frames>=2&&r.motion>=.08).length,{timeout:90000}).toBe(10);
      const result=await report();
      const rows=result.rows.filter(r=>r.act===act);
      expect(new Set(rows.map(r=>r.actionInstance)).size).toBe(10);
      expect(result.invalid).toBe(0);
      expect(errors).toEqual([]);
      await expect(page.locator("#overlay")).toBeHidden();
    }finally{
      await info.attach("visual-action-report",{body:JSON.stringify(await report(),null,2),contentType:"application/json"});
      await info.attach("rendered-wrestlers",{body:await page.screenshot(),contentType:"image/png"});
    }
  });
}
test("ten contextual slam requests are not ten guaranteed slams",async({page},info)=>{
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto("/?visualAudit=1");
  await page.locator("#quick").click();
  await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
  const report=()=>page.evaluate(()=>window.frwfVisualAudit());
  try{
    for(let n=0;n<10;n++){await page.keyboard.press("n");await page.waitForTimeout(50);}
    await expect.poll(async()=>(await report()).rows.filter(r=>r.act==="slam").length,{timeout:90000}).toBe(10);
    const result=await report(),rows=result.rows.filter(r=>r.act==="slam");
    expect(rows.filter(r=>r.status==="started").length).toBeLessThan(10);
    expect(new Set(rows.filter(r=>r.status==="started").map(r=>r.actionInstance)).size).toBe(rows.filter(r=>r.status==="started").length);
    expect(result.invalid).toBe(0);expect(errors).toEqual([]);
  }finally{await info.attach("slam-qualification",{body:JSON.stringify(await report(),null,2),contentType:"application/json"});}
});
