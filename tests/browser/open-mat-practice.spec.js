import {openDeskSection} from "./desk-navigation.mjs";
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

test("Open mat practice exposes all partner choices and lets the defender block and escape",async({page})=>{
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto("/?gym=free-mount");
  const mode=page.getByRole("combobox",{name:"Open Mat Practice mode"});
  const speed=page.getByRole("button",{name:"Change gym speed"});
  const coach=page.locator("#coach"),feed=page.locator("#feed");
  await expect(page.locator("#gym-choice")).toHaveValue("free-mount",{timeout:60_000});
  await expect(page.locator("#overlay")).toBeHidden({timeout:60_000});
  await expect(mode).toBeVisible();
  await expect(mode).toHaveValue("passive");
  expect(await mode.locator("option").evaluateAll(options=>options.map(option=>option.value)))
    .toEqual(["passive","guard","escape","defend"]);

  // Quarter speed leaves enough real time for the actual brief coach cues to
  // render even on a slow runner. This still uses normal browser controls.
  await speed.click();
  await speed.click();
  await expect(speed).toHaveText("0.25×");
  await mode.selectOption("defend");
  await expect(page.locator("#gym-line")).toContainText("Hold Guard");
  const fighters=page.locator("#fighters-hud .fighter-stats");
  const health=async()=>Number((await fighters.nth(1).textContent()).match(/([\d.]+)\s*HP/)?.[1]);
  const hp=await health();
  expect(Number.isFinite(hp)).toBe(true);
  await page.keyboard.down("i");
  try {
    // The pounce and first punch both set data-outcome=block. Observe the
    // two distinct contacts so the old pounce cannot satisfy the punch check.
    await expect(feed).toContainText("Guarded · Pounce",{timeout:20_000});
    await expect(coach).toContainText("Strike coming",{timeout:12_000});
    await expect(feed).toContainText("Guarded · Mounted punch",{timeout:10_000});
    await expect(feed).toHaveAttribute("data-outcome","block");
    expect(await health()).toBe(hp);
  } finally {
    await page.keyboard.up("i");
  }

  await expect(coach).toContainText("Escape opening");
  await page.keyboard.press("l");
  await expect(feed).toContainText("Slipped free");
  await expect(coach).toContainText("Defend the mount");
  expect(errors).toEqual([]);
});

test("a pending roster pairing loads together, survives Reset and leaves ordinary Gym cards unchanged",async({page})=>{
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto("/");
  await openDeskSection(page,"practice");
  await page.getByRole("button",{name:"Open Mat Practice",exact:true}).click();
  const gym=page.locator("#gym-choice"), top=page.getByRole("combobox",{name:"Wrestler on top"});
  const bottom=page.getByRole("combobox",{name:"Wrestler underneath"});
  const role=page.getByRole("combobox",{name:"Open Mat Practice mode"});
  const load=page.getByRole("button",{name:"Load pairing",exact:true});
  const card=page.locator("#fighters-hud .fighter-ui");
  await expect(gym).toHaveValue("free-mount",{timeout:60_000});
  await expect(page.locator("#overlay")).toBeHidden({timeout:60_000});
  expect(await top.locator("option").count()).toBeGreaterThanOrEqual(23);
  await expect(load).toBeDisabled();
  const originalTop=await card.nth(0).locator("h3").innerText();
  const topName=await top.locator('option[value="atlas"]').textContent();
  const bottomName=await bottom.locator('option[value="nova"]').textContent();
  await top.selectOption("atlas");
  await bottom.selectOption("nova");
  await expect(load).toBeEnabled();
  await expect(card.nth(0).locator("h3")).toHaveText(originalTop);
  await role.selectOption("defend");
  await load.click();
  await expect(card.nth(0).locator("h3")).toHaveText(topName,{timeout:60_000});
  await expect(card.nth(1).locator("h3")).toHaveText(bottomName,{timeout:60_000});
  await expect(role).toHaveValue("defend");
  await expect(card.nth(1).locator(".hud-tag")).toHaveText("PLAYER 2");
  await expect(load).toBeDisabled();
  await page.getByRole("button",{name:"Reset",exact:true}).click();
  await expect(card.nth(0).locator("h3")).toHaveText(topName);
  await expect(card.nth(1).locator("h3")).toHaveText(bottomName);
  await gym.selectOption("first-exchange");
  await expect(top).toBeHidden({timeout:60_000});
  await expect(card.nth(0).locator("h3")).toHaveText(/CHAD/i,{timeout:60_000});
  expect(errors).toEqual([]);
});
