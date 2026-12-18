import {test,expect} from "@playwright/test";

test("Replay FX is a keyboard control and remains a local preference during recorded playback",async({page})=>{
  await page.goto("/exhibition.html?live=0&a=chad&b=dale&seed=87&rules=19&tick=18000");
  await expect(page.locator("#pause")).toBeEnabled({timeout:60000});
  const setting=page.getByRole("button",{name:"Replay effects"});
  await expect(setting).toHaveAttribute("aria-pressed","true");
  await setting.focus();
  await page.keyboard.press("Space");
  await expect(setting).toHaveAttribute("aria-pressed","false");
  await expect(page.locator("#source")).toHaveText("Seed replay");
  const picker=page.locator("#moments");
  await expect(picker).toBeEnabled();
  const bound=Number(await page.locator("#seek").getAttribute("max"));
  const ticks=await picker.locator("option").evaluateAll(rows=>rows.slice(1).map(row=>Number(row.value)));
  const contact=ticks.find(t=>t>120 && t+54<bound);
  expect(contact).toBeDefined();
  await picker.selectOption(String(contact));
  await expect(page.locator("#call")).toHaveAttribute("data-highlight-phase","end",{timeout:15000});
  await expect(page.locator("#seek")).toHaveValue(String(contact+54));
  await page.reload();
  await expect(setting).toHaveAttribute("aria-pressed","false");
  await expect(page.locator("#source")).toHaveText("Seed replay");
});
