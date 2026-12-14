// tests/browser/ultra.spec.js
import {test,expect} from "@playwright/test";
test("the desk defaults to the touring pair and settings survive reload",async({page})=>{
  await page.goto("/");
  await expect(page.locator("#player")).toHaveValue("king");
  await expect(page.locator("#opponent")).toHaveValue("queen");
  const theme=page.locator("#theme");
  for(let i=0;i<5;i++)await theme.click();
  await expect(page.locator("#studio")).toBeHidden();
  await theme.click();
  await expect(page.locator("#studio")).toBeVisible();
  await page.locator("#dial-hands").press("Home");
  await page.locator("#kit-choice").selectOption("classic");
  await page.locator("#surge-choice").uncheck();
  await page.locator("#studio-done").click();
  await page.reload();
  await expect(page.locator("#dial-hands")).toHaveValue("0.65");
  await expect(page.locator("#kit-choice")).toHaveValue("classic");
  await expect(page.locator("#surge-choice")).not.toBeChecked();
});
test("the film room renders all nine shots with working frame controls",async({page},info)=>{
  const errors=[];
  page.on("pageerror",err=>{errors.push(err.message);console.log(err.message)});
  page.on("console",ev=>{if(ev.type()==="error" && /shader|webgl|uncaught/i.test(ev.text())){
    errors.push(ev.text());console.log(ev.text().slice(0,900));
  }});
  await page.goto("/?film=dale");
  for(const [scene,tick] of [["dale",87],["mondo",105],["drag",37],["punch",21],["wear",64],["kick",23],["surge",46],["king",128],["queen",113]]){
    if(scene!=="dale")await page.locator("#film-scene").selectOption(scene);
    await expect(page.locator("#film-play")).toBeVisible({timeout:45000});
    await page.locator("#film-scrub").fill(String(tick));
    await expect(page.locator("#film-frame")).toHaveText("F "+tick);
    await page.locator("#film-next").click();
    await expect(page.locator("#film-frame")).toHaveText("F "+(tick+1));
    await page.locator("#film-back").click();
    await expect(page.locator("#film-frame")).toHaveText("F "+tick);
    await page.locator("#film-angle").click();
    await expect(page.locator("#film-angle")).toHaveText("Side");
    if(scene==="surge"){
      // A stopped shot must recover its detail even on a slow compositor.
      const pixels=()=>page.locator("#arena").evaluate(c=>c.width/c.clientWidth);
      await expect.poll(pixels).toBeGreaterThanOrEqual(.99);
      const size=page.viewportSize();
      await page.setViewportSize({width:size.width-30,height:size.height});
      await expect.poll(()=>page.locator("#arena").evaluate(c=>c.width)).toBe(size.width-30);
      await expect(page.locator("#film-frame")).toHaveText("F 46");
      await page.setViewportSize(size);
      await expect.poll(pixels).toBeGreaterThanOrEqual(.99);
    }
    await page.keyboard.press("F2");
    await expect(page.locator("#film-tools")).toBeHidden();
    await page.screenshot({path:info.outputPath(scene+".png")});
    await page.keyboard.press("F2");
    if(scene==="kick"){
      await page.locator("#film-audio").click();
      await expect(page.locator("#film-audio")).toHaveText("Sound on");
      await page.locator("#film-angle").click();
      await expect(page.locator("#film-angle")).toHaveText("Reverse");
    }
    expect(errors).toEqual([]);
  }
  await page.locator("#exit-highlight").click();
  await expect(page.locator("#desk")).toBeVisible();
});
test("a royal quick card reaches the opening bell with both wrestlers",async({page},info)=>{
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",e=>{if(e.type()==="error" && /shader|webgl/i.test(e.text()))errors.push(e.text())});
  await page.goto("/?quick=royal");
  await expect(page.locator("#overlay")).toBeHidden({timeout:45000});
  await expect(page.locator("#fighters-hud")).toContainText(/King of England/i);
  await expect(page.locator("#fighters-hud")).toContainText(/Queen of England/i);
  await expect(page.locator("#intro")).toBeHidden({timeout:45000});
  await expect(page.locator("#seed-book summary span")).toContainText("1 recent");
  await page.screenshot({path:info.outputPath("royal.png")});
  await page.keyboard.down("Shift");
  await page.keyboard.press("e");
  await page.keyboard.up("Shift");
  await expect(page.locator("#clock")).not.toHaveText("0:00",{timeout:30000});
  await page.goto("/");
  await page.locator("#seed-book summary").click();
  await page.locator('[data-book="pin"]').click();
  await expect(page.locator("#seed-book summary span")).toContainText("1 pinned");
  const card=await page.locator("#seed-book select").inputValue();
  await page.reload();
  await expect(page.locator("#seed-book summary span")).toContainText("1 pinned");
  await expect(page.locator("#seed-book select")).toHaveValue(card);
  expect(errors).toEqual([]);
});
