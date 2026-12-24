import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/pursuit.spec.js
import {test,expect} from "@playwright/test";

for(const mobile of [false,true]) {
  test("Follow through teaches a second Action and lands the signature on "+(mobile?"touch":"keyboard"),async({browser,baseURL})=>{
    const context=await browser.newContext({baseURL,hasTouch:mobile,isMobile:mobile,
      viewport:mobile?{width:390,height:844}:{width:960,height:540}});
    try {
      const page=await context.newPage(),errors=[];
      page.on("pageerror",e=>errors.push(e.message));
      page.on("console",m=>{if(m.type()==="error" && /WebGL|shader|THREE\./i.test(m.text()))errors.push(m.text());});
      await page.goto("/?mode=training&drill=pursuit");
      await expect(page.locator("#drill")).toHaveValue("pursuit");
      await openDeskSection(page,"custom-match");
      await page.locator("#start").click();
      await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
      const pad=page.locator('.buttons [data-control="action"]');
      const press=()=>mobile?pad.tap():page.keyboard.press("e");
      await expect(pad).toHaveText("Finish");
      await press();
      await expect(pad).toHaveText("Pursue",{timeout:15000});
      await expect(pad).toHaveClass(/timed/);
      await expect(page.locator("#coach")).toContainText("Tap Action again");
      await press();
      await expect(page.locator("#overlay-title")).toHaveText("Drill complete",{timeout:45000});
      await expect(page.locator(".fighter-stats").nth(1)).not.toContainText("100 HP");
      expect(errors).toEqual([]);
    } finally {await context.close();}
  });
}
