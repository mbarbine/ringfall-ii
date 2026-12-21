import {expect,test} from "@playwright/test";

test.use({viewport:{width:640,height:360}});
// Use a single keyboard press per choice. Repeating until health drops would
// hide a lost shortcut or a stale mapping left over from the pounce.
test("Open mat keeps Elbow and Headbutt shortcuts in sync through a hold and release",async({page})=>{
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.addInitScript(()=>localStorage.setItem("ringfall2.settings",JSON.stringify({graphics:"performance"})));
  await page.goto("/?gym=free-mount");
  const coach=page.locator("#coach"),feed=page.locator("#feed"),calls=page.locator("#calls");
  const opponent=page.locator("#fighters-hud .fighter-stats").nth(1);
  const health=async()=>Number((await opponent.textContent()).match(/([\d.]+)\s*HP/)?.[1]);
  await expect(page.locator("#gym-choice")).toHaveValue("free-mount",{timeout:60_000});
  await expect(page.locator("#overlay")).toBeHidden({timeout:60_000});
  await expect(coach).toContainText("to mount");
  await page.keyboard.down("i");
  try{await page.keyboard.press("j");}finally{await page.keyboard.up("i");}
  const ready=()=>expect(coach).toContainText("Grab to hold",{timeout:15_000});
  await ready();
  for(const [key,name] of [["3","Elbow"],["4","Headbutt"]]){
    const option=calls.locator('[data-control="call'+key+'"]');
    await expect(option).toHaveText(name);
    await expect(option).toHaveAttribute("aria-keyshortcuts",key);
    const hp=await health();
    expect(Number.isFinite(hp)).toBe(true);
    await page.keyboard.press(key);
    await expect(feed).toContainText("Mounted "+name.toLowerCase(),{timeout:15_000});
    await ready();
    expect(await health()).toBeLessThan(hp);
    if(key==="3"){
      await page.keyboard.press("l");
      await expect(coach).toContainText("Grab to release",{timeout:10_000});
      await expect(calls).toBeHidden();
      await page.keyboard.press("l");
      await expect(feed).toContainText("Hold released",{timeout:10_000});
      await ready();
    }
  }
  await page.keyboard.press("q");
  await expect(feed).toContainText("Dismounted",{timeout:10_000});
  expect(errors).toEqual([]);
});
