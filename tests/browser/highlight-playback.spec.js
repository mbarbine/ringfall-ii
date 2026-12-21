import { test, expect } from "@playwright/test";

test("recorded exhibition highlight rewinds, plays, pauses, and hands back the controls",async({page})=>{
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto("/exhibition.html?live=0&a=chad&b=dale&seed=87&rules=19&tick=18000");
  await expect(page.locator("#pause")).toBeEnabled({timeout:60000});
  const picker=page.locator("#moments");
  await expect(picker).toBeEnabled();
  const timeline=page.locator("#seek");
  const recorded=Number(await timeline.getAttribute("max"));
  const options=await picker.locator("option").evaluateAll(rows=>rows.slice(1).map(x=>Number(x.value)));
  const early=options.find(t=>t>120 && t+54<recorded);
  expect(early).toBeDefined();
  await picker.selectOption(String(early));
  const call=page.locator("#call");
  await expect(call).toHaveText(/^Replay · /);
  // Software rendering can deliver fewer paints than a physical GPU.
  // Qualification is the exact tick, not wall time on the CI renderer.
  await expect(call).toHaveAttribute("data-highlight-phase","end",{timeout:60000});
  await expect(page.locator("#pause")).toHaveText("Resume");
  await expect(timeline).toHaveValue(String(early+54));
  await expect(timeline).toHaveAttribute("max",String(recorded));
  await page.locator("#prev").click();
  await expect(timeline).toHaveValue(String(early+53));
  // A one-tick step stays within the clip. A free seek leaves chapter playback.
  await expect(call).toHaveAttribute("data-highlight-phase","aftermath");
  await timeline.press("Home");
  await expect(timeline).toHaveValue("0");
  await expect(call).not.toHaveAttribute("data-highlight-phase",/.+/);
  expect(errors).toEqual([]);
});
