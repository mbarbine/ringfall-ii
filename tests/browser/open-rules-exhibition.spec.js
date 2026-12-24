import {openDeskSection} from "./desk-navigation.mjs";
import {test,expect} from "@playwright/test";

test("Open Rules launches a private singles exhibition without touching desk records or replays",async({page})=>{
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto("/");
  await openDeskSection(page,"custom-match");
  const record=page.locator("#record"),replay=page.locator("#last-replay");
  const initialRecord=await record.textContent();
  const replayVisible=await replay.isVisible();
  const savedDesk=()=>page.evaluate(()=>Object.fromEntries(
    ["record","replay","last-replay","matches","bookings","showground"].map(key=>
      [key,localStorage.getItem("ringfall2."+key)])));
  const initialStorage=await savedDesk();
  await openDeskSection(page,"more-play");
  await page.getByRole("button",{name:"Open Rules Exhibition",exact:true}).click();
  await expect(page.locator("#gym-choice")).toHaveValue("open-rules",{timeout:60_000});
  await expect(page.locator("#overlay")).toBeHidden({timeout:60_000});
  await expect(page.locator("#gym-line")).toContainText("No records or replay");
  await expect(page.locator("#gym-watch")).toBeHidden();
  await expect(page.locator("#open-mat-cast")).toBeHidden();
  await expect(page.locator("#replay-strip")).toBeHidden();
  await expect(page.locator("#fighters-hud .fighter-ui")).toHaveCount(2);
  await page.keyboard.press("j");
  await page.getByRole("button",{name:"Back to match desk",exact:true}).click();
  await expect(record).toHaveText(initialRecord);
  if(replayVisible)await expect(replay).toBeVisible();
  else await expect(replay).toBeHidden();
  expect(await savedDesk()).toEqual(initialStorage);
  expect(errors).toEqual([]);
});
