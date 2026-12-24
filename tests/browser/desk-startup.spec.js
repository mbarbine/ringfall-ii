import {openDeskSection} from "./desk-navigation.mjs";
import { test, expect } from "@playwright/test";

const entry = /\/(?:assets\/index-[\w-]+|src\/main)\.js(?:\?.*)?$/;
async function verifyDesk(page) {
  await expect(page.locator("#desk-startup")).toBeHidden();
  await expect(page.locator("#player")).toHaveValue("king");
  await expect(page.locator("#opponent")).toHaveValue("queen");
  for (const id of ["player", "opponent", "partner", "rival-partner"])
    expect(await page.locator("#"+id+" option").count()).toBeGreaterThanOrEqual(21);
  await expect(page.locator("#venue option")).toHaveCount(5);
  await expect(page.locator("#daily-bout")).toHaveText(/^vs .+/);
  for (const id of ["portrait-a", "portrait-b"]) {
    await page.locator("#"+id).evaluate(async el=>{
      const image = new Image();
      image.src = el.style.backgroundImage.slice(5,-2);
      await image.decode();
    });
  }
  await openDeskSection(page,"custom-match");
  await page.locator('[data-mode="tag"]').click();
  await expect(page.locator("#partner")).toBeVisible();
  await page.locator("#player").selectOption("chad");
  await expect(page.locator("#portrait-a")).toHaveAttribute("data-royal", "");
}

test("one missing startup dependency retries with the booking URL and preferences intact",async({page})=>{
  let requests=0;
  await page.route(/\/assets\/preload-helper-[\w-]+\.js$/, route=>
    ++requests===1 ? route.abort() : route.continue());
  await page.addInitScript(()=>{
    if (!location.search.includes("_deskRetry")) localStorage.setItem("ringfall2.ice","true");
  });
  await page.goto("/?mode=brawl#custom-match",{waitUntil:"commit"});
  await expect(page.locator("#daily-bout")).toHaveText(/^vs .+/,{timeout:20000});
  await expect(page).toHaveURL(/\/?\?mode=brawl#custom-match$/);
  await expect(page.locator("html")).toHaveAttribute("data-theme","ice");
  await expect(page.locator('[data-mode="brawl"]')).toHaveClass(/active/);
  expect(requests).toBe(2);
  await verifyDesk(page);
});

test("a persistent 403 stops after one retry and a manual reload restores the desk",async({page})=>{
  let requests=0;
  await page.route(entry, route=>{
    ++requests;
    return route.fulfill({status:403,contentType:"text/html",body:"Challenge"});
  });
  await page.goto("/",{waitUntil:"commit"});
  await expect(page.locator("#desk-startup")).toHaveAttribute("role","alert");
  await expect(page.locator("#startup-message")).toContainText("403");
  await expect(page.locator("#desk")).toHaveAttribute("inert","");
  expect(requests).toBe(2);
  await page.unroute(entry);
  await page.locator("#retry-desk").click();
  await expect(page).toHaveURL("/");
  await verifyDesk(page);
});

test("restricted browser features still allow wrestler selection and a playable match",async({page})=>{
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.addInitScript(()=>{
    delete window.ResizeObserver;
    window.Audio=class {constructor(){throw Error("Audio unavailable");}};
    navigator.getGamepads=()=>{throw new DOMException("Denied","SecurityError");};
  });
  await page.goto("/");
  await verifyDesk(page);
  await openDeskSection(page,"custom-match");
  await page.locator('[data-mode="singles"]').click();
  await page.locator("#controls").click();
  await page.locator("#graphics").selectOption("performance");
  await page.locator("#entrances").uncheck();
  await page.locator("#close-help").click();
  await page.locator("#start").click();
  await expect(page.locator("#arena")).toBeVisible({timeout:60000});
  await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
  await page.keyboard.press("k");
  await expect(page.locator("#clock")).not.toHaveText("5:00",{timeout:20000});
  expect(errors).toEqual([]);
});
