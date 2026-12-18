import {expect,test} from "@playwright/test";

test("Open mat practice accepts repeated deliberate contacts, hold and dismount from the actual browser entry",async({page})=>{
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto("/?gym=free-mount");
  const chooser=page.locator("#gym-choice"),coach=page.locator("#coach"),feed=page.locator("#feed");
  await expect(chooser).toHaveValue("free-mount",{timeout:60_000});
  await expect(page.locator("#gym-watch")).toBeHidden();
  await expect(page.locator("#overlay")).toBeHidden({timeout:60_000});
  await expect(coach).toContainText("to mount");
  await page.keyboard.down("i");
  try { await page.keyboard.press("j"); }
  finally { await page.keyboard.up("i"); }
  await expect(coach).toContainText("Grab to hold");
  const opponent=page.locator("#fighters-hud .fighter-stats").nth(1);
  const health=async()=>Number((await opponent.textContent()).match(/([\d.]+)\s*HP/)?.[1]);
  const hp=await health();
  expect(Number.isFinite(hp)).toBe(true);
  // The old mount ended in 104 ticks. An idle hold must last beyond that
  // without inventing attacks, then remain responsive to deliberate input.
  await page.waitForTimeout(2000);
  await expect(coach).toContainText("Grab to hold");
  expect(await health()).toBe(hp);
  for(const key of ["j","j","j","b"]){
    const before=await health();
    await expect.poll(async()=>{
      const after=await health();
      if(after>=before)await page.keyboard.press(key);
      return after;
    },{timeout:10_000,intervals:[300,500,750]}).toBeLessThan(before);
  }
  await expect(feed).toContainText("Mounted smack");
  await expect.poll(async()=>{
    const text=await coach.innerText();
    if(!text.includes("Grab to release"))await page.keyboard.press("l");
    return text;
  },{timeout:10_000,intervals:[350,600]}).toContain("Grab to release");
  await page.keyboard.press("q");
  await expect(feed).toContainText("Dismounted");
  await expect(coach).toContainText("to mount");
  expect(errors).toEqual([]);
});
