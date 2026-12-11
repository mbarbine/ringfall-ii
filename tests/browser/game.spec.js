import { test, expect } from "@playwright/test";
async function training(page, drill) {
  await page.goto("/");
  await page.locator("[data-mode=training]").click();
  await page.locator("#drill").selectOption(drill);
  await page.locator("#start").click();
  await expect(page.locator("#overlay")).toBeHidden({ timeout: 60000 });
  await expect(page.locator("#range")).toContainText("m");
}
async function approach(page) {
  await page.keyboard.down("d");
  try {
    await expect
      .poll(async () => parseFloat(await page.locator("#range").innerText()), {
        timeout: 30000,
        intervals: [30, 30, 40],
      })
      .toBeLessThan(1.2);
  } finally {
    await page.keyboard.up("d");
  }
}
test("grapple training, cover, recorded replay and rematch through the match desk", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await training(page, "throw");
  await approach(page);
  await page.keyboard.press("l");
  await expect(page.locator("#coach")).toContainText("Clinch to cover");
  await expect(page.locator("#coach")).toContainText("Tie-up secured", {
    timeout: 10000,
  });
  await page.keyboard.press("k");
  await expect(
    page.locator("#fighters-hud .fighter-stats").nth(1),
  ).not.toContainText("100 HP", { timeout: 15000 });
  await page.keyboard.press("e");
  await expect(page.locator("#overlay-title")).toHaveText("Drill complete", {
    timeout: 12000,
  });
  await page.getByRole("button", { name: "Watch replay" }).click();
  await expect(page.locator("#overlay-kicker")).toHaveText("REPLAY · FINAL", {
    timeout: 40000,
  });
  await page.getByRole("button", { name: "Rematch" }).click();
  await expect(page.locator("#overlay")).toBeHidden({ timeout: 30000 });
  await expect(
    page.locator("#fighters-hud .fighter-stats").first(),
  ).toContainText("100 HP");
  await page.keyboard.press("Escape");
  await page
    .locator("#overlay-actions")
    .getByRole("button", { name: "Match desk" })
    .click();
  await expect(page.locator("#last-replay")).toBeVisible();
  expect(errors).toEqual([]);
});
test("ordinary singles reaches a result and accepts a rematch", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator("#quick").click();
  await expect(page.locator("#overlay")).toBeHidden({ timeout: 60000 });
  for (let i = 0; i < 170 && (await page.locator("#overlay").isHidden()); i++) {
    await page.keyboard.press(i % 4 === 0 ? "k" : "j");
    await page.waitForTimeout(320);
  }
  await expect(page.locator("#overlay-title")).toContainText(
    /wins|Time expired/,
    { timeout: 75000 },
  );
  await page.getByRole("button", { name: "Rematch" }).click();
  await expect(page.locator("#overlay")).toBeHidden({ timeout: 30000 });
});
test("mobile match desk, archive, and both heritage unlock codes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator("#player option")).toHaveCount(19);
  for (const key of "abacabb") await page.keyboard.press(key);
  for (const key of [
    "ArrowUp",
    "ArrowUp",
    "ArrowDown",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
    "ArrowLeft",
    "ArrowRight",
    "b",
    "a",
  ])
    await page.keyboard.press(key);
  await expect(page.locator("#player option")).toHaveCount(23);
  await page.locator("[data-page=archive]").click();
  await expect(page.locator("#gallery figure")).toHaveCount(14);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("showground entrance starts a real bout and battle royale loads four wrestlers", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  await page.goto("/");
  await page.locator("[data-mode=ground]").click();
  await page.locator("#start").click();
  await expect(page.locator("#ground-map")).toBeVisible({ timeout: 60000 });
  await page.keyboard.down("w");
  try {
    await expect(page.locator("#coach")).toContainText("FRWF Arena", {
      timeout: 30000,
    });
  } finally {
    await page.keyboard.up("w");
  }
  await page.keyboard.press("e");
  await expect(page.locator("#hud")).toBeVisible({ timeout: 30000 });
  await expect(page.locator("#overlay")).toBeHidden({ timeout: 30000 });
  await expect(page.locator("#venue-name")).toHaveText("FRWF Arena");
  await page.keyboard.press("Escape");
  await page
    .locator("#overlay-actions")
    .getByRole("button", { name: "Match desk" })
    .click();
  await page.locator("[data-mode=royale]").click();
  await page.locator("#start").click();
  await expect(page.locator(".fighter-ui")).toHaveCount(4, { timeout: 60000 });
  expect(errors).toEqual([]);
});
