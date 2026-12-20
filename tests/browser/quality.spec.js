// tests/browser/quality.spec.js
// Structural proofs for the presentation/input quality plan that do
// not need a started match (this environment cannot load the binary
// model assets, so in-match behaviour is covered by the unit and
// authority suites, and on-device by Michael):
//   - the touch Slip control sits beside Dodge in the tray and in
//     context in the primary cluster, hidden until a carry;
//   - remapping a key re-renders the binding the player is shown;
//   - the fight surface suppresses text selection at desktop widths
//     while dialogs keep it.
import { test, expect } from "@playwright/test";

test("slip controls: beside Dodge in the tray, after Guard in the cluster, hidden by default", async ({ page }) => {
  await page.goto("/");
  const trayOrder = await page.$$eval("#moves-tray > button",
    (els) => els.map((e) => e.id || e.getAttribute("data-control")));
  const dodgeAt = trayOrder.indexOf("dodge");
  expect(dodgeAt).toBeGreaterThan(-1);
  expect(trayOrder[dodgeAt + 1]).toBe("tray-slip");
  await expect(page.locator("#tray-slip")).toBeHidden();
  await expect(page.locator("#tray-slip")).toHaveAttribute("data-control", "grapple");
  await expect(page.locator("#moves-tray")).toBeHidden();

  const cluster = await page.$$eval("#game .buttons > button",
    (els) => els.map((e) => e.id || e.getAttribute("data-control")));
  const guardAt = cluster.indexOf("guard");
  expect(guardAt).toBeGreaterThan(-1);
  expect(cluster[guardAt + 1]).toBe("slip-context");
  await expect(page.locator("#slip-context")).toBeHidden();
  await expect(page.locator("#slip-context")).toHaveAttribute("data-control", "grapple");
  // The first grapple control in the document is still the Grab
  // button, so the shared pad label keeps pointing at Grab.
  const firstGrapple = await page.$eval("[data-control='grapple']",
    (e) => e.getAttribute("data-primary"));
  expect(firstGrapple).toBe("Grab");
});

test("remapping Punch shows the player's key, not the default", async ({ page }) => {
  await page.goto("/");
  await page.locator("#controls").click();
  await page.locator("#help details summary", { hasText: "Remap action keys" }).click();
  const row = page.locator("#bindings button").first();
  await expect(row).toHaveText("Punch · J");
  await row.click();
  await expect(row).toHaveText("Press a key…");
  await page.keyboard.press("g");
  await expect(row).toHaveText("Punch · G");
  await page.locator("#close-help").click();
});

test("fight surface suppresses selection at desktop width; help keeps it", async ({ page }) => {
  await page.goto("/");
  for (const selector of ["#coach", "#hud", "#game canvas", "#match-meter"]) {
    const value = await page.$eval(selector, (el) => getComputedStyle(el).userSelect);
    expect(value, selector).toBe("none");
  }
  await page.locator("#controls").click();
  const helpValue = await page.$eval("#help p", (el) => getComputedStyle(el).userSelect);
  expect(helpValue).not.toBe("none");
  await page.locator("#close-help").click();
});
