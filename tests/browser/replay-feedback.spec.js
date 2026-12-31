// tests/browser/replay-feedback.spec.js
import {test,expect} from "@playwright/test";
import {readFile} from "node:fs/promises";
import {validReport} from "../../src/replay-report.js";

test("phone replay captures actual angles, not the browser UI, and returns paused",async({page})=>{
  await page.setViewportSize({width:375,height:700});
  const sent=[];
  await page.route("**/api/replay-feedback",async route=>{
    sent.push(route.request().postDataJSON());
    await route.fulfill({status:201,json:{id:"a".repeat(64)}});
  });
  await page.goto("/?film=punch&frame=20&angle=reverse");
  const open=page.locator("#feedback-open");
  await expect(open).toBeVisible({timeout:60000});
  await page.locator("#film-rate").selectOption(".125");
  await open.click();
  await expect(page.locator("#feedback-context")).toContainText("F 20 · Reverse");
  await expect(page.locator("#feedback-views img")).toHaveCount(1);
  await page.locator("#feedback-more").click();
  await expect(page.locator("#feedback-views img")).toHaveCount(7,{timeout:30000});
  await page.locator('[data-tag="fake"]').click();
  await page.locator("#feedback-extra summary").click();
  await page.locator('[data-tag="overlap"]').click();
  await page.locator("#feedback-rating").fill("2.5");
  const download=page.waitForEvent("download");
  await page.locator("#feedback-save").click();
  const report=JSON.parse(await readFile(await (await download).path(),"utf8"));
  expect(validReport(report)).toBe(true);
  expect(report.tags).toEqual(["fake","overlap"]);
  expect(report.outcome).toBe("hit");
  expect(new Set(report.views.map(v=>v.image)).size).toBeGreaterThanOrEqual(4);
  expect(sent).toHaveLength(0);
  await page.locator("#feedback-send").click();
  await expect(page.locator("#feedback-status")).toContainText("Received");
  expect(sent).toEqual([report]);
  await page.keyboard.press("Escape");
  await expect(page.locator("#feedback-panel")).toBeHidden();
  await expect(page.locator("#film-play")).toHaveText("Play");
  await expect(page.locator("#film-angle")).toHaveText("Reverse");
  await expect(page.locator("#film-frame")).toHaveText("F 20");
  await expect(page.locator("#film-rate")).toHaveValue(".125");
  await page.locator("#film-next").click();
  await expect(page.locator("#film-frame")).toHaveText("F 21");
});
