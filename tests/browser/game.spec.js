import {openDeskSection} from "./desk-navigation.mjs";
import { test, expect } from "@playwright/test";
async function training(page, drill, url="/") {
  await page.goto(url);
  await openDeskSection(page,"custom-match");
  await page.locator("[data-mode=training]").click();
  if(process.env.FRWF_SOFTWARE_COMPOSITOR==="1") {
    await page.locator("#controls").click();
    await page.locator("#graphics").selectOption("performance");
    await page.locator("#close-help").click();
  }
  await page.locator("#drill").selectOption(drill);
  if(drill==="throw")await page.locator("#player").selectOption("chad");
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
  test.setTimeout(240000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await training(page, "throw");
  await approach(page);
  await page.keyboard.press("l");
  await expect(page.locator("#drill option:checked")).toHaveText("Clinch to cover");
  await expect(page.locator("#coach")).toContainText("Tie-up secured", {
    timeout: 10000,
  });
  await expect(page.locator("#coach")).toContainText("Throw or Action");
  await page.keyboard.press("y");
  // Distinguish a missed command from a slow SwiftShader landing.
  await expect(page.locator("#feed")).toContainText("Gorilla Press Slam", {timeout:15000});
  await expect(
    page.locator("#fighters-hud .fighter-stats").nth(1),
  ).not.toContainText("100 HP", { timeout: 30000 });
  await page.keyboard.press("e");
  await expect(page.locator("#overlay-title")).toHaveText("Drill complete", {
    timeout: 30000,
  });
  await page
    .getByRole("button", { name: "Impact replay", exact: true })
    .click();
  await expect(page.locator("#replay-strip")).toBeVisible();
  await expect(page.locator("#replay-name")).not.toHaveText("");
  await page.getByRole("button", { name: "Back to result" }).click();
  await expect(page.locator("#overlay-title")).toHaveText("Drill complete");
  await page.getByRole("button", { name: "Watch replay" }).click();
  await expect(page.locator("#game")).not.toHaveAttribute("data-floor","");
  await expect(page.locator("#game")).not.toHaveAttribute("data-clutch","");
  await expect(page.locator("#overlay-kicker")).toHaveText("REPLAY · FINAL", {
    timeout: 80000,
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
}, info) => {
  test.setTimeout(350000);
  await page.goto("/");
  await page.locator("#quick").click();
  await expect(page.locator("#overlay")).toBeHidden({ timeout: 60000 });
  for (let i = 0; i < 170 && (await page.locator("#overlay").isHidden()); i++) {
    await page.keyboard.press(i % 4 === 0 ? "k" : "j");
    await page.waitForTimeout(320);
  }
  // A one-fall bout can now outlast the initial flurry of inputs. Enforce
  // progress on the visible clock while the CPU finishes the same match.
  const clock = page.locator("#clock");
  const started = Date.now();
  while (await page.locator("#overlay").isHidden()) {
    const value = await clock.textContent();
    expect(Date.now()-started, "No finish, clock " + value).toBeLessThan(210000);
    await expect.poll(async () =>
      await page.locator("#overlay").isVisible() || (await clock.textContent()) !== value,
      {timeout:18000, message:"Clock frozen at " + value}
    ).toBe(true);
  }
  await expect(page.locator("#overlay-title")).toContainText(/wins|Time expired/);
  await expect(page.locator("#overlay-text")).toContainText("hits");
  const original=page.viewportSize();
  for(const size of [{width:320,height:568},{width:812,height:375},{width:390,height:700}]){
    await page.setViewportSize(size);
    await expect(page.getByRole("button",{name:"Review in Motion Lab"})).toBeInViewport({ratio:1});
    for(const button of await page.locator("#overlay-actions > button").all())
      await expect(button).toBeInViewport({ratio:1});
  }
  if(original)await page.setViewportSize(original);
  await page.locator("#overlay-actions summary").click();
  await page.getByRole("button",{name:"Timeline",exact:true}).click();
  await expect(page.locator("#overlay-title")).toHaveText("Turning points");
  await expect(page.locator("#overlay-text")).toContainText(/\d+:\d{2}/);
  await expect(page.getByRole("button",{name:"Same seed",exact:true})).toBeVisible();
  await page.screenshot({path:info.outputPath("timeline.jpg")});
  await page.getByRole("button",{name:"Back to result",exact:true}).click();
  await page.getByRole("button", { name: "Rematch" }).click();
  await expect(page.locator("#overlay")).toBeHidden({ timeout: 30000 });
});
test("mobile match desk, archive, and both heritage unlock codes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator("#player option")).toHaveCount(21);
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
  await expect(page.locator("#player option")).toHaveCount(25);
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
  await openDeskSection(page,"custom-match");
  await page.locator("[data-mode=ground]").click();
  await page.locator("#start").click();
  await expect(page.locator("#ground-map")).toBeVisible({ timeout: 60000 });
  await page.keyboard.down("w");
  try {
    await expect(page.locator("#coach")).toContainText("Action to challenge", {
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
  await page.locator("[data-mode=ground]").click();
  await page.locator("#start").click();
  await expect(page.locator("#coach")).toContainText("FRWF Arena", {
    timeout: 30000,
  });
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

test("the move list, title circuit and alternate match rules are reachable from the desk", async ({
  page,
}) => {
  await page.goto("/");
  await openDeskSection(page,"custom-match");
  await page.locator("#player").selectOption("sonny");
  await page.getByRole("button", { name: "Move list", exact: true }).click();
  await expect(page.locator("#move-list")).toBeVisible();
  await expect(page.locator("#move-title")).toContainText("SIXXSHOT");
  await expect(page.locator("#move-tables table")).toHaveCount(4);
  const ground=page.getByRole("table",{name:/Ground combat/});
  await expect(ground.locator("tbody tr")).toHaveCount(11);
  await expect(page.locator("#move-tables")).toContainText("Answer a plain block or miss with a fast hit for Riposte");
  await expect(ground.locator("tbody td")).toHaveText([
    "Punch","Jumping elbow drop · 13 stamina",
    "Kick","Jumping leg drop · 15 stamina",
    "Guard + Kick","Flying head plunge · 18 stamina",
    "Guard + Punch","Mount (pounce) · 14 stamina",
    "Mounted Punch / Kick","Head strike / body hook on the next beat",
    "Local singles · Throw beside a downed rival","Neutral for hammerfist, left or right for heel stomp, up or down for double fist",
    "Local Open Rules · Slam beside a downed opponent","Stomp, knee drop, seated kick or rolling elbow by direction",
    "Open Rules · mounted Slam / Headbutt","Elbow / headbutt when the strike is available",
    "Guard + Grab after a mounted block","Bridge to your feet for 9 stamina",
    "Grab near their head","Hair drag · 12 stamina",
    "Ringside Grab beside their boots","Apron pull-out · 14 stamina"
  ]);
  await expect(page.locator("#move-tables > p").filter({hasText:"Dodge or Action early"}))
    .toContainText("Hold Guard against an impact. Grab during a drag, or between mounted punches, to escape.");
  await expect(page.locator("#move-tables > p").filter({hasText:"Dodge or Action early"}))
    .toContainText("Jump / Pin covers when a pin is legal. Otherwise Jump can mount");
  const rack=page.getByRole("table",{name:/Shoulder carry/});
  await expect(rack.locator("tbody tr")).toHaveCount(4);
  await expect(rack.locator("tbody td")).toHaveText([
    "Punch","Dome Powerbomb","Gorilla Press Slam",
    "Kick","Avalanche Powerslam","Voltage Jackhammer",
    "Grab","Sidewinder Toss","Dome Olympic Slam",
    "Action","Valley Driver","Arc Suplex"
  ]);
  await expect(page.locator("#move-tables")).toContainText(
    "CYCLONE ROUNDHOUSE",
  );
  await page.locator("#close-moves").click();
  await page.locator("[data-mode=circuit]").click();
  await expect(page.locator("#setup-message")).toContainText("Bout 1 of 5");
  await page.locator("#start").click();
  await expect(page.locator("#overlay")).toBeHidden({ timeout: 60000 });
  await expect(page.locator("#venue-name")).toHaveText("Backyard Fight Pit");
  await expect(page.locator("#fighters-hud")).toContainText("BILL");
  await page.keyboard.press("Escape");
  await page
    .locator("#overlay-actions")
    .getByRole("button", { name: "Match desk" })
    .click();
  await page.locator("[data-mode=singles]").click();
  await page.locator("#format").selectOption("best-of-three");
  await page.locator("#start").click();
  await expect(page.locator("#fighters-hud")).toContainText("0 FALLS", {
    timeout: 60000,
  });
});

test("a published wrestler loads from a share link and fights a backstage Brawl", async ({
  page,
  browser,
}) => {
  await page.goto("/");
  await openDeskSection(page,"custom-match");
  await page.locator("#open-creator").click();
  await page.locator("#ring-name").fill("Road Test Ace");
  await page.locator("#base-rig").selectOption("chad");
  await page.locator("#custom-motion").selectOption("sonny");
  await page.getByRole("button", { name: "Publish & select wrestler" }).click();
  await expect(page.locator("#creator-status")).toContainText(
    "published and selected",
  );
  const link = await page.locator("#share-fighter").getAttribute("href");
  const other = await browser.newContext();
  try {
    const guest = await other.newPage();
    await guest.goto(link);
    await expect(guest.locator("#player option:checked")).toContainText(
      "Road Test Ace",
    );
    await openDeskSection(guest,"custom-match");
    await guest.locator("[data-mode=brawl]").click();
    await guest.locator("#start").click();
    await expect(guest.locator("#venue-name")).toHaveText(
      "Backstage Fight Club",
      { timeout: 60000 },
    );
    await expect(guest.locator("#fighters-hud h3").first()).toHaveText(
      "Road Test Ace",
    );
    // The HUD appears before the fitted bodies finish loading on a cold client.
    await expect(guest.locator("#overlay")).toBeHidden({timeout:60000});
    const clock=guest.locator("#clock");
    await expect(clock).not.toHaveText(await clock.innerText(),{timeout:20000});
  } finally {
    await other.close();
  }
});

test("corner advice opens its real practice drill and the desk selects a responsive venue image", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const requests = [];
  page.on("response", (r) => {
    if (r.ok() && r.url().includes("/optimized/")) requests.push(r.url());
  });
  await page.goto("/");
  await expect
    .poll(() =>
      requests.some(
        (url) => url.includes("-640.") && /\.(avif|webp)$/.test(url),
      ),
    )
    .toBe(true);
  await openDeskSection(page,"custom-match");
  await page.getByRole("button", { name: "Move list", exact: true }).click();
  await page.getByRole("button", { name: "Corner coach", exact: true }).click();
  await page.locator("#corner-lesson").selectOption("brawl");
  await expect(page.locator("#corner-source")).toHaveText("Playbook");
  await expect(page.locator("#corner-note")).toContainText("highlighted beats");
  await page.getByRole("button", { name: "Practice this drill" }).click();
  await expect(page.locator("#overlay")).toBeHidden({ timeout: 60000 });
  await expect(page.locator("#coach")).toContainText("to rise");
});

test("a player can call a turnbuckle whip, land the rush and cover through normal controls", async ({
  page,
}) => {
  await training(page, "corner");
  await approach(page);
  await page.keyboard.press("l");
  await expect(page.locator("#coach")).toContainText("Tie-up secured", {timeout:15000});
  await page.keyboard.press("r");
  await expect(page.locator("#coach")).toContainText(
    "Commit to the corner splash",
    { timeout: 20000 },
  );
  await page.keyboard.press("j");
  await expect(
    page.locator("#fighters-hud .fighter-stats").nth(1),
  ).not.toContainText("100 HP", { timeout: 20000 });
  await expect(page.locator("#coach")).toContainText("ACTION NOW · Cover", { timeout: 20000 });
  await page.keyboard.press("e");
  await expect(page.locator("#overlay-title")).toHaveText("Drill complete", { timeout: 30000 });
  await page
    .getByRole("button", { name: "Impact replay", exact: true })
    .click();
  await expect(page.locator("#replay-name")).toContainText(
    /corner|turnbuckle/i,
  );
});

test("the defensive practice partner can be slipped on the visible dodge cue", async ({
  page,
}) => {
  await training(page, "slip", "/?gameplayEvidence=1");
  // Long assertion polling intervals can land at the very end of the cue.
  // React to the painted coach, and preserve when it was seen and acted on.
  const cue=await page.waitForFunction(()=>{
    const coach=document.querySelector("#coach");
    if(!coach?.textContent.includes("DODGE NOW")||!coach.getClientRects().length||
       getComputedStyle(coach).visibility!=="visible")return false;
    const live=window.frwfGameplayEvidence("poll").latest;
    return {text:coach.textContent,tick:live.tick,mode:live.players[0].mode};
  },null,{polling:"raf",timeout:30000});
  await page.keyboard.press("q");
  const seen=await cue.jsonValue();
  expect(seen.text).toContain("DODGE NOW");
  expect(seen.mode).toBe("cornered");
  // The pad impact plays out after the tap. Use the same wall-clock
  // allowance as the incoming rush on software-rendered Chromium.
  await expect(page.locator("#overlay-title")).toHaveText("Drill complete", {
    timeout: 30000,
  });
  const events=await page.evaluate(()=>window.frwfGameplayEvidence("poll").events);
  const reversal=events.find(e=>e.type==="reversal"&&e.slot===0&&e.t>seen.tick);
  const crash=events.find(e=>e.type==="pad-crash"&&e.slot===1&&e.contact?.outcome==="slip");
  expect(reversal?.t).toBeGreaterThan(seen.tick);
  expect(crash?.t).toBeGreaterThanOrEqual(reversal.t);
});

test("Tornado Tag fields the chosen partners and a saved Gauntlet corner books its real sprint", async ({
  page,
}, info) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() === "error" && /shader|WebGLProgram/i.test(msg.text()))
      errors.push(msg.text());
  });
  await page.goto("/");
  await openDeskSection(page,"custom-match");
  await page.getByRole("button", { name: /Tornado Tag/ }).click();
  await page.locator("#partner").selectOption("thomas");
  const partner = await page.locator("#partner option:checked").innerText();
  await page.locator("#start").click();
  await expect(page.locator("#fighters-hud h3")).toHaveCount(4, {
    timeout: 60000,
  });
  await expect(page.locator("#fighters-hud h3").nth(2)).toHaveText(partner);
  await expect(page.locator("#fighters-hud .hud-tag").nth(3)).toContainText(
    "BLUE CORNER",
  );
  await page.keyboard.press("Escape");
  await page
    .locator("#overlay-actions")
    .getByRole("button", { name: "Match desk" })
    .click();
  await page.evaluate(() =>
    localStorage.setItem(
      "ringfall2.gauntlets",
      JSON.stringify({
        chad: {
          stage: 1,
          corner: true,
          hp: 43,
          hype: 30,
          best: 1,
          wear: [0.35, 0],
        },
      }),
    ),
  );
  await page.reload();
  await openDeskSection(page,"custom-match");
  await page.getByRole("button", { name: /Midnight Gauntlet/ }).click();
  await page.locator("#player").selectOption("chad");
  await page.locator("#start").click();
  await expect(page.locator("#overlay-title")).toHaveText("Your corner");
  // Capture both carried values on the first visible HUD frame. Waiting
  // for a later locator poll can read Sonny's first hit instead. The
  // observer has no knowledge of the expected HP, hype or venue.
  const [opening] = await Promise.all([
    page.waitForFunction(() => {
      const stats = document.querySelector("#fighters-hud .fighter-stats");
      if (!document.querySelector("#overlay")?.hidden || !stats?.getClientRects().length ||
          getComputedStyle(stats).visibility !== "visible") return false;
      return {
        stats: stats.textContent,
        venue: document.querySelector("#venue-name")?.textContent,
        time: performance.now(),
      };
    }, null, { polling: "raf", timeout: 60000 }),
    page.getByRole("button", { name: /Dome sprint/ }).click(),
  ]);
  const frame = await opening.jsonValue();
  await opening.dispose();
  await info.attach("sprint-opening", { body: JSON.stringify(frame), contentType: "application/json" });
  await expect(page.locator("#overlay")).toBeHidden({ timeout: 60000 });
  await expect(page.locator("#venue-name")).toContainText("Turkey Dome");
  expect(frame.venue).toContain("Turkey Dome");
  expect(frame.stats).toMatch(/^51 HP\s*·\s*62 HYPE\b/);
  expect(errors).toEqual([]);
});

test("the backstage practice drill accepts a player-steered shoulder carry and a powerbomb through a real table", async ({
  page,
}, info) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await training(page, "wreckage");
  await page.keyboard.press("l");
  await expect(page.locator("#coach")).toContainText("Lift");
  await page.keyboard.press("f");
  await expect(page.locator("#coach")).toContainText("Carry");
  await expect(page.locator("#more-moves")).toHaveAttribute("aria-expanded","false");
  await expect(page.locator("#calls button:visible")).toHaveText([
    "Dome Powerbomb","Avalanche Powerslam","Sidewinder Toss","Valley Driver",
  ]);
  await page.keyboard.down("w");
  try {
    await expect(page.locator("#coach")).toContainText("Aim: Table", {
      timeout: 20000,
    });
  } finally {
    await page.keyboard.up("w");
  }
  await page.locator("#calls").getByRole("button",{name:"Dome Powerbomb",exact:true}).click();
  await expect(page.locator("#overlay-title")).toHaveText("Drill complete", {
    timeout: 30000,
  });
  await page.getByRole("button", { name: "Impact replay" }).click();
  await expect(page.locator("#replay-name")).toHaveText("Through the table");
  await info.attach("table-carry-impact",{body:await page.screenshot({timeout:10000}),contentType:"image/png"});
  expect(errors).toEqual([]);
});

test("a qualified showground wrestler can select a map route and enter the Federation Cup from its marquee", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  await page.goto("/?mode=ground");
  await page.evaluate(() =>
    localStorage.setItem(
      "ringfall2.showground",
      JSON.stringify({
        chad: {
          wins: [],
          spots: ["dome", "backstage", "underground", "turkey_dome", "yard"],
          last: "cup",
          cups: 1,
        },
      }),
    ),
  );
  await page.reload();
  await openDeskSection(page,"custom-match");
  await page.locator("#player").selectOption("chad");
  await page.locator("#start").click();
  await expect(page.locator("#coach")).toContainText("Action to challenge", {
    timeout: 60000,
  });
  await expect(page.locator("#coach")).toContainText("1 cup won");
  const map = page.locator("#ground-map"),
    size = await map.boundingBox();
  await map.click({ position: { x: size.width * 0.5, y: size.height * 0.26 } });
  await page.keyboard.press("e");
  await expect(page.locator("#venue-name")).toHaveText(
    "Federation Cup · FRWF Arena",
    { timeout: 60000 },
  );
  await expect(page.locator(".fighter-stats").first()).toContainText("0 FALLS");
  await expect(page.locator("#fighters-hud h3").nth(1)).toContainText(/mondo/i);
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("ringfall2.showground")).chad.track,
    ),
  ).toBe("dome");
  expect(errors).toEqual([]);
});

test("leaving the guest page awards the remaining online wrestler a forfeit", async ({
  browser,
  baseURL,
  page: host,
}) => {
  const context = await browser.newContext({ baseURL });
  try {
    const guest = await context.newPage();
    await host.goto("/?mode=online");
    await openDeskSection(host,"custom-match");
    await host.locator("#player").selectOption("chad");
  await host.locator("#start").click();
    await expect(host.locator("#overlay-title")).toHaveText(
      "Waiting for opponent",
    );
    const invite = await host.locator("#overlay-text").innerText();
    await guest.goto(invite);
    await expect(guest.locator("#hud")).toBeVisible({ timeout: 60000 });
    await expect(host.locator("#hud")).toBeVisible({ timeout: 60000 });
    await expect(host.locator("#overlay")).toBeHidden({ timeout: 60000 });
    await expect(guest.locator("#overlay")).toBeHidden({ timeout: 60000 });
    await guest.goto("/?mode=ground");
    await expect(host.locator("#overlay-kicker")).toHaveText("Forfeit", {
      timeout: 10000,
    });
    await expect(host.locator("#overlay-title")).toContainText(/chad.*wins/i);
  } finally {
    await context.close();
  }
});

test("a remapped Action closes the switch drill", async ({page})=>{
  await page.goto("/");
  await page.locator("#controls").click();
  await page.locator("#graphics").selectOption("performance");
  await page.locator("#help summary").filter({hasText:"Remap action keys"}).click();
  await page.locator("#bindings button").filter({hasText:"Action"}).click();
  await page.keyboard.press("b");
  await page.locator("#close-help").click();
  await training(page,"switch");
  await page.keyboard.press("l");
  await expect(page.locator("#coach")).toContainText("Dodge to switch",{timeout:10000});
  await page.keyboard.press("q");
  await expect(page.locator("#coach")).toContainText("Rear control",{timeout:10000});
  await page.keyboard.press("b");
  await expect(page.locator("#overlay-title")).toHaveText("Drill complete",{timeout:20000});
});

test("the season booking plays a skippable entrance before round one",async ({page})=>{
  await page.goto("/?mode=season");
  await openDeskSection(page,"custom-match");
  await page.locator("#start").click();
  await expect(page.locator("#overlay-title")).toHaveText("Choose your opponent");
  await page.locator("#overlay-actions button").first().click();
  await expect(page.locator("#intro")).toBeVisible({timeout:60000});
  await page.locator("#skip-intro").click();
  await page.keyboard.press("Escape");
  await expect(page.locator("#overlay-title")).toHaveText("Paused");
});

test("the gym's third mat starts a defensive hold and retains a path home",async ({page})=>{
  await page.goto("/?mode=ground");
  await page.evaluate(()=>localStorage.setItem("ringfall2.showground",JSON.stringify({chad:{track:"gym",last:"gym/iron"}})));
  await page.reload();
  await openDeskSection(page,"custom-match");
  await page.locator("#player").selectOption("chad");
  await page.locator("#start").click();
  await expect(page.locator("#coach")).toContainText("Beat the hold",{timeout:60000});
  await page.keyboard.press("e");
  await expect(page.locator("#match-meter")).toBeVisible({timeout:60000});
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button",{name:/Return to showground/i})).toBeVisible();
});

test("tag lobby and ranked search can be canceled from the desk",async ({page})=>{
  await page.goto("/?mode=online-tag");
  await openDeskSection(page,"custom-match");
  await page.locator("#start").click();
  await expect(page.locator("#overlay-kicker")).toContainText("1/4 joined",{timeout:30000});
  await page.locator("#overlay-actions button").last().click();
  await page.locator("[data-mode=ranked]").click();
  await page.locator("#start").click();
  await expect(page.locator("#overlay-title")).toHaveText("Finding a rival",{timeout:30000});
  await page.locator("#overlay-actions button").last().click();
  await expect(page.locator("#start")).toBeVisible();
});

test("touch and gamepad can each complete the switch drill",async ({browser,baseURL})=>{
  test.setTimeout(180000);
  const ctx=await browser.newContext({baseURL,viewport:{width:390,height:844},hasTouch:true});
  try{
    const p=await ctx.newPage();
    await p.addInitScript(()=>{
      const pad={axes:[0,0],buttons:Array.from({length:12},()=>({pressed:false}))};
      Object.defineProperty(navigator,"getGamepads",{value:()=>[pad]});
    });
    for(const device of ["touch","pad"]){
      await training(p,"switch");
      for(const [command,index,cue] of [["grapple",2,"Dodge to switch"],["dodge",4,"Rear control"],["action",3,null]]){
        if(device==="touch") {
          if(command==="dodge") {
            await expect(p.locator('[data-control="dodge"]')).toBeHidden();
            await p.locator("#more-moves").tap();
          }
          const group=command==="dodge"?"#moves-tray":".buttons";
          await p.locator(group+' button:visible[data-control="'+command+'"]').tap();
          if(command==="dodge")await expect(p.locator("#moves-tray")).toBeHidden();
        }
        else await p.evaluate(i=>{navigator.getGamepads()[0].buttons[i].pressed=true;},index);
        if(cue)await expect(p.locator("#coach")).toContainText(cue,{timeout:14000});
        else await expect(p.locator("#overlay-title")).toHaveText("Drill complete",{timeout:30000});
        if(device==="pad")await p.evaluate(i=>{navigator.getGamepads()[0].buttons[i].pressed=false;},index);
      }
    }
  }finally{await ctx.close();}
});

test("watch the selected duo's demonstration then take control",async ({page})=>{
  await page.goto("/?mode=training&drill=switch");
  await openDeskSection(page,"custom-match");
  await page.locator("#watch-switch").click();
  await expect(page.locator("#replay-strip")).toBeVisible({timeout:70000});
  await page.locator("#exit-highlight").click();
  await page.getByRole("button",{name:"Try the switch"}).click();
  await expect(page.locator("#overlay")).toBeHidden({timeout:30000});
  await page.keyboard.press("l");
  await expect(page.locator("#coach")).toContainText("Dodge to switch",{timeout:10000});
});

test("a fast hook keeps its direction through keyup and the timing drill reports contact", async ({ page }) => {
  await page.goto("/?stats=1");
  await page.locator("#controls").click();
  await page.locator("#frame-stats").check();
  await page.locator("#close-help").click();
  await training(page, "timing", "/?stats=1");
  await expect(page.locator("#frame-stats")).toBeChecked();
  async function tapHook(direction) {
    // Both keys are released before the browser can run another simulation tick.
    await page.evaluate((key) => {
      for (const [type, code] of [
        ["keydown", key], ["keydown", "KeyJ"], ["keyup", "KeyJ"], ["keyup", key],
      ]) window.dispatchEvent(new KeyboardEvent(type, { code }));
    }, direction);
  }
  await tapHook("KeyA");
  await expect(page.locator("#feed")).toContainText("Out of reach · Left Hook", { timeout: 15000 });
  const coach = page.locator("#coach");
  await expect(coach).toContainText("Left Hook missed", { timeout: 15000 });
  await approach(page);
  for (const [i, side] of ["Right", "Left", "Right"].entries()) {
    await tapHook(side === "Right" ? "KeyD" : "KeyA");
    if (i === 2) break;
    await expect(coach).toContainText((i + 1) + "/3 · " + side + " Hook landed", { timeout: 15000 });
    await expect(page.locator("#feed")).toHaveText("", { timeout: 15000 });
    if (parseFloat(await page.locator("#range").innerText()) >= 1.2) await approach(page);
  }
  await expect(page.locator("#overlay-title")).toHaveText("Drill complete", { timeout: 15000 });
  await expect(page.locator("#overlay-text")).toContainText("Median to contact 9 ticks (150 ms in game) · Misses 1");
  await expect(page.locator("#frame-readout")).toContainText("Input queue");
  await page.getByRole("button", { name: "Rematch" }).click();
  await expect(coach).toContainText("Land three punches", { timeout: 30000 });
});

test("spectator card pauses, replays its seed and draws another pair without XR", async ({ page }) => {
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(() => Object.defineProperty(navigator, "xr", { value: undefined }));
  await page.goto("/");
  await openDeskSection(page,"custom-match");
  await page.locator("#watch-card").click();
  await expect(page.locator("#pause")).toBeEnabled({ timeout: 60000 });
  await expect(page.locator("#tabletop")).toBeHidden();
  await expect(page.locator("#time")).not.toHaveText("0:00", { timeout: 30000 });
  await page.locator("#pause").click();
  await expect(page.locator("#call")).toHaveText("Paused");
  const card = page.url();
  const t = Number(await page.locator("#seek").inputValue());
  expect(t).toBeGreaterThan(0);
  await page.locator("#prev").click();
  await expect(page.locator("#seek")).toHaveValue(String(t-1));
  await page.locator("#step").click();
  await expect(page.locator("#seek")).toHaveValue(String(t));
  for (const label of ["Other corner", "Ringside", "Close-up"]) {
    await page.locator("#camera").click();
    await expect(page.locator("#camera")).toHaveText(label);
    await expect(page.locator("#seek")).toHaveValue(String(t));
  }
  await page.locator("#speed").click();
  await expect(page.locator("#speed")).toHaveText("0.5×");
  await page.locator("#audio").click();
  await expect(page.locator("#audio")).toHaveText("Sound on");
  await page.locator("#replay").click();
  await expect(page.locator("#pause")).toHaveText("Pause");
  expect(page.url()).toBe(card);
  await page.locator("#next").click();
  await expect(page.locator("#pause")).toBeEnabled({ timeout: 60000 });
  expect(page.url()).not.toBe(card);
  expect(errors).toEqual([]);
});

test("sprint, rebound, brake, leave and return at the ropes with keyboard and pad", async ({page})=>{
  await page.addInitScript(()=>{
    window.pad = { axes:[0,0], buttons:Array.from({length:16},()=>({pressed:false})) };
    Object.defineProperty(navigator,"getGamepads",{value:()=>[window.pad]});
  });
  await training(page,"throw");
  const coach=page.locator("#coach");
  await page.keyboard.down("Shift");
  await page.keyboard.down("a");
  await expect(coach).toContainText("Off the ropes",{timeout:30000});
  await page.keyboard.up("a");
  await page.keyboard.up("Shift");
  await page.keyboard.down("i");
  await page.keyboard.up("i");
  await page.keyboard.down("a");
  await expect(coach).toContainText("At the ropes",{timeout:30000});
  await page.keyboard.press("e");
  await page.keyboard.up("a");
  await expect(coach).toContainText("Ringside",{timeout:30000});
  await page.evaluate(()=>window.pad.buttons[3].pressed=true);
  await expect(coach).toContainText(/Sliding back in|At the ropes/,{timeout:20000});
  await page.evaluate(()=>{window.pad.buttons[3].pressed=false;window.pad.axes[1]=-1;window.pad.buttons[10].pressed=true;});
  await expect(coach).toContainText("Off the ropes",{timeout:30000});
});

test("a keyboard tie-up flows into an arm drag and a settled cover", async ({page}, testInfo) => {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  // Observe delivered frames separately from queued input, so a failed landing
  // identifies whether presentation resumed or the simulation stopped advancing.
  await page.addInitScript(() => {
    const render = window.requestAnimationFrame.bind(window);
    window.paintProbe = { delivered: 0, held: 0, lastDeliveredAt: 0 };
    window.requestAnimationFrame = fn => render(function deliver(time) {
      if (window.holdPaint) {
        window.paintProbe.held++;
        render(deliver);
      } else {
        window.paintProbe.delivered++;
        window.paintProbe.lastDeliveredAt = performance.now();
        fn(time);
      }
    });
  });
  try {
    await training(page,"throw");
    await approach(page);
    await page.keyboard.press("l");
    await expect(page.locator("#coach")).toContainText("Tie-up secured");
    await page.evaluate(() => { window.holdPaint = true; });
    await page.waitForFunction(() => window.paintProbe.held > 0, null, {polling:50,timeout:15000});
    const frozenFrames = await page.evaluate(() => window.paintProbe.delivered);
    await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 200)));
    await page.keyboard.down("i");
    await page.keyboard.down("w");
    await page.keyboard.press("e");
    await page.keyboard.up("w");
    await page.keyboard.up("i");
    await expect(page.locator("#feed")).toContainText("Prism Arm Drag");
    expect(await page.evaluate(() => window.paintProbe.delivered)).toBe(frozenFrames);
    // A consumed command can start the throw; it must not finish offscreen.
    await expect(page.locator("#fighters-hud .fighter-stats").nth(1)).toContainText("100 HP");
    expect(errors).toEqual([]);
    await page.evaluate(() => { window.holdPaint = false; });
    await expect.poll(() => page.evaluate(() => window.paintProbe.delivered), {
      timeout:5000, message:"The animation loop did not resume after releasing the held paint",
    }).toBeGreaterThan(frozenFrames);
    await expect(page.locator("#fighters-hud .fighter-stats").nth(1)).not.toContainText("100 HP",{timeout:20000});
    await page.keyboard.press("e");
    await expect(page.locator("#overlay-title")).toHaveText("Drill complete", {timeout:30000});
    expect(errors).toEqual([]);
  } catch (error) {
    const state = await page.evaluate(() => ({
      hidden: document.hidden, holdPaint: window.holdPaint, frames: window.paintProbe,
      now: performance.now(),
      hud: Object.fromEntries(["clock","coach","feed","range","fighters-hud","overlay-title"]
        .map(id => [id, document.getElementById(id)?.textContent])),
    }));
    await testInfo.attach("stalled-paint-state", {
      body: JSON.stringify({...state, errors}, null, 2), contentType:"application/json",
    });
    throw error;
  } finally {
    await page.evaluate(() => { window.holdPaint = false; }).catch(() => {});
  }
});

test("a phone waits for input, fits the HUD on rotation and accepts two independent thumbs", async ({browser,baseURL})=>{
  const context=await browser.newContext({baseURL,viewport:{width:355,height:603},isMobile:true,hasTouch:true});
  try {
    const page=await context.newPage(),errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto("/");
    await openDeskSection(page,"custom-match");
    await page.locator("#player").selectOption("chad");
    await page.locator("#opponent").selectOption("dale");
    await page.locator("#venue").selectOption("backstage");
    await page.locator("#start").tap();
    await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
    const opening="Step in · Punch or Kick to leap into range";
    await expect(page.locator("#coach")).toContainText(opening);
    for (const [width,height] of [[355,603],[744,331],[320,510],[390,844]]) {
      await page.setViewportSize({width,height});
      await expect(page.locator(".buttons button:visible")).toHaveCount(6);
      const issues=await page.evaluate(()=>{
        const boxes=[...document.querySelectorAll(".buttons button:not([hidden]),#stick,#pause,#more-moves,.fighter-ui,.clock")];
        const result=[];
        for(const [i,item] of boxes.entries()){
          const b=item.getBoundingClientRect();
          if (b.x<0 || b.y<0 || b.right>innerWidth+.01 || b.bottom>innerHeight+.01 ||
              (item.tagName==="BUTTON" && Math.min(b.width,b.height)<43.99)) result.push("size "+item.outerHTML.slice(0,55));
          for(const other of boxes.slice(0,i)){
            const a=other.getBoundingClientRect();
            if(b.right>a.left && b.left<a.right && b.top<a.bottom && b.bottom>a.top)
              result.push("collision "+item.textContent+" / "+other.textContent);
          }
        }
        return result;
      });
      expect(issues).toEqual([]);
    }
    await expect(page.locator("#clock")).toHaveText("5:00");
    await page.locator("#more-moves").tap();
    await page.locator("#view-angle").tap();
    await expect(page.locator("#view-angle")).toHaveText("Cam · Apron");
    await page.locator("#pace").tap();
    await expect(page.locator("#pace")).toHaveText("0.7×");
    await page.locator("#more-moves").tap();
    const cd = await context.newCDPSession(page);
    const point = async (id,selector,offset=0) => {
      const b=await page.locator(selector).boundingBox();
      return {id,x:b.x+b.width*(.5+offset),y:b.y+b.height/2};
    };
    const drag = await point(1,"#stick",.47), punch=await point(2,'[data-control="punch"]');
    const touch = (type,...touchPoints)=>cd.send("Input.dispatchTouchEvent",{type,touchPoints});
    await touch("touchStart",drag);
    await expect(page.locator("#stick")).toHaveClass(/running/);
    await touch("touchStart",drag,punch);
    await expect(page.locator('[data-control="punch"]')).toHaveClass(/held/);
    await touch("touchEnd",punch);
    await expect(page.locator("#stick")).toHaveClass(/running/);
    await touch("touchCancel");
    await expect(page.locator(".touch .held,.touch .tracking")).toHaveCount(0);
    await expect(page.locator("#coach")).not.toContainText(opening);
    await page.locator("#pause").tap();
    await expect(page.locator("#overlay-title")).toHaveText("Paused");
    expect(errors).toEqual([]);
  } finally { await context.close(); }
});

test("a five-minute Iron Man link books the full clock and a readable score on a small phone", async ({browser,baseURL})=>{
  const context = await browser.newContext({baseURL, viewport:{width:320,height:510},isMobile:true,hasTouch:true});
  try {
    const page = await context.newPage();
    await page.goto("/?format=ironman-5");
    await expect(page.locator("#format")).toHaveValue("ironman-5");
    await openDeskSection(page,"custom-match");
    await page.locator("#start").tap();
    await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
    await expect(page.locator("#clock")).toHaveText("5:00");
    await expect(page.locator("#tally")).toHaveText("0–0");
    await expect(page.locator("#tally")).toBeVisible();
    const overlap = await page.evaluate(()=>{
      const scores = [...document.querySelectorAll("#tally,.clock,#combat-learning-status:not([hidden])")]
        .map(el=>el.getBoundingClientRect());
      return [...document.querySelectorAll(".fighter-ui")].some(el=>{
        const rect=el.getBoundingClientRect();
        return scores.some(score=>rect.right>score.left && rect.left<score.right);
      });
    });
    expect(overlap).toBe(false);
  } finally { await context.close(); }
});

test("a shared moment reconstructs a live fan entrance and resets on replay", async ({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,"clipboard",{value:{writeText:s=>{window.shared=s;}}});
    localStorage.setItem("ringfall2.settings",JSON.stringify({reduced:true}));
  });
  await page.goto("/exhibition.html?a=chad&b=dale&seed=4&venue=dome&rules=11&tick=1710");
  await expect(page.locator("#pause")).toBeEnabled({timeout:60000});
  await page.locator("#pause").click();
  const tick=Number(await page.locator("#seek").inputValue());
  expect(tick).toBeGreaterThanOrEqual(1710);
  await expect(page.locator("#moments")).toContainText("A fan jumps the rail");
  // Long highlight names used to set a minimum track width larger than
  // a narrow phone, clipping both the seed and the right half of the scene.
  for (const [width,height] of [[320,630],[390,763],[744,345]]) {
    await page.setViewportSize({width,height});
    const layout=await page.evaluate(()=>{
      const box=id=>document.getElementById(id).getBoundingClientRect();
      const visible=[...document.querySelectorAll("header > *, #timeline > *, #tools button:not([hidden])")];
      return {
        width:document.documentElement.scrollWidth,
        canvas:box("view").width,
        missed:visible.filter(el=>{
          const r=el.getBoundingClientRect();
          return r.left<0 || r.right>innerWidth+.5 || r.bottom>innerHeight+.5;
        }).map(el=>el.id||el.tagName),
        seek:box("seek").width
      };
    });
    expect(layout.width).toBe(width);
    expect(layout.canvas).toBe(width);
    expect(layout.missed).toEqual([]);
    expect(layout.seek).toBeGreaterThanOrEqual(44);
  }
  await page.setViewportSize({width:390,height:763});
  const pauseSlot=await page.locator("#pause").boundingBox();
  await page.locator("#camera").click();
  await expect(page.locator("#camera")).toHaveText("Other corner");
  expect(await page.locator("#pause").boundingBox()).toEqual(pauseSlot);
  await page.locator("#share").click();
  const url=new URL(await page.evaluate(()=>window.shared));
  expect(url.searchParams.get("tick")).toBe(String(tick));
  expect(url.searchParams.get("rules")).toBe("11");
  await page.locator("#replay").click();
  expect(new URL(page.url()).searchParams.has("tick")).toBe(false);
  expect(Number(await page.locator("#seek").inputValue())).toBeLessThan(1710);
});

test("the Fight Lab pairs a playable hard match with its exact CPU film",async({page})=>{
  await page.setViewportSize({width:390,height:768});
  await page.goto("/");
  await openDeskSection(page,"custom-match");
  await expect(page.locator("#bill-play")).toBeVisible({timeout:30000});
  const b=(await (await page.request.get("/api/fight-lab")).json()).match;
  const href=new URL(await page.locator("#bill-film").getAttribute("href"),page.url());
  for(const [key,value] of Object.entries({seed:b.seed,rules:b.rules,tick:b.moment,a:b.ids[0],b:b.ids[1],venue:b.venue}))
    expect(href.searchParams.get(key)).toBe(String(value));
  const box=await page.locator("#bill-play").boundingBox();
  expect(box.x+box.width).toBeLessThanOrEqual(390);
  await page.locator("#bill-play").click();
  await expect(page.locator("#game")).toBeVisible({timeout:60000});
  await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
  if (await page.locator("#skip-intro").isVisible()) await page.locator("#skip-intro").click();
  await page.locator('[data-control="punch"]').click();
  await expect(page.locator("#clock")).toHaveText(/^[0-4]:[0-5][0-9]$/, {timeout:60000});
});

test("take over the featured finish on a phone with the original damage and clock",async({page})=>{
  await page.setViewportSize({width:375,height:730});
  await page.goto("/");
  await openDeskSection(page,"custom-match");
  await expect(page.locator("#bill-turn")).toBeVisible({timeout:30000});
  const {match}=await (await page.request.get("/api/fight-lab")).json();
  const box=await page.locator("#bill-turn").boundingBox();
  expect(box.x+box.width).toBeLessThanOrEqual(375);
  await page.locator("#bill-turn").click();
  await expect(page.locator("#overlay-title")).toContainText("Take over as",{timeout:65000});
  for(const hp of match.point.hp)await expect(page.locator("#overlay-text")).toContainText(hp+" HP");
  const clock=await page.locator("#clock").textContent();
  expect(clock).not.toEqual("5:00");
  await page.getByRole("button",{name:"Take control"}).click();
  await page.locator('[data-control="punch"]').click();
  await expect(page.locator("#clock")).not.toHaveText(clock,{timeout:20000});
});

test.describe("touch counters",()=>{
  test.use({hasTouch:true});
  for (const high of [false,true]) test(high ? "a second thumb steers the parry into a high crescent" :
    "parry lesson responds to a real guard tap and a kick on the new opening",async({page})=>{
    await page.setViewportSize({width:390,height:780});
    await training(page,"parry");
    const pad=k=>page.locator('.buttons [data-primary][data-control="'+k+'"]');
    const targets={guard:await pad("guard").boundingBox(),kick:await pad("kick").boundingBox()};
    const stick=await page.locator("#stick").boundingBox();
    const session=high ? await page.context().newCDPSession(page) : null;
    const tap=async k=>{
      const box=targets[k];
      await page.touchscreen.tap(box.x+box.width*.5,box.y+box.height*.5);
    };
    // Observe the actual target before the next animation frame can
    // replace it. A direction change should be visible on pointerdown.
    if (high) await page.evaluate(()=>{
      document.addEventListener("pointerdown",e=>{
        if (!e.target.closest("#stick")) return;
        window.stickCue=[
          document.querySelector("#game").dataset.parry,
          document.querySelector('[data-control="kick"]').textContent,
          document.querySelector("#coach").textContent
        ];
      });
    });
    // Use the visible clock-driven cues, even on a slow software GPU.
    for(let i=0;i<4;i++) {
      await page.locator('#game[data-parry="catch"]').waitFor({timeout:30000});
      await tap("guard");
      const outcome=await page.waitForFunction(()=> {
        const phase=document.querySelector("#game").dataset.parry;
        const kick=document.querySelector('[data-control="kick"]').textContent;
        return phase==="reply" && kick==="Sweep" ? "reply" : !phase ? "miss" : null;
      },null,{timeout:20000,polling:16});
      if(await outcome.jsonValue()==="reply"){
        if(high) {
          const left={id:1,x:stick.x+stick.width*.5,y:stick.y+stick.height*.17};
          const right={id:2,x:targets.kick.x+targets.kick.width*.5,y:targets.kick.y+targets.kick.height*.5};
          const touch=(type,touchPoints)=>session.send("Input.dispatchTouchEvent",{type,touchPoints});
          await touch("touchStart",[left]);
          await touch("touchStart",[left,right]);
          await touch("touchEnd",[]);
          expect(await page.evaluate(()=>window.stickCue)).toEqual([
            "reply","High",expect.stringContaining("Crescent")
          ]);
        } else await tap("kick");
        break;
      }
    }
    await expect(page.locator("#overlay-title")).toHaveText("Drill complete",{timeout:30000});
  });
});

test.describe("shoulder controls",()=>{
  test.use({hasTouch:true,viewport:{width:390,height:780}});
  test("Gear lifts and a Guard slide selects the press from the primary pad",async({page})=>{
    await training(page,"wreckage");
    const pad=k=>page.locator('.buttons [data-primary][data-control="'+k+'"]');
    await pad("grapple").tap();
    await expect(pad("action")).toHaveText("Throw",{timeout:12000});
    await page.locator("#more-moves").tap();
    await page.locator('#moves-tray [data-control="prop"]').tap();
    await expect(pad("grapple")).toHaveText("Toss",{timeout:12000});
    const session=await page.context().newCDPSession(page);
    const finger=async(type,k)=>{
      const box=k && await pad(k).boundingBox();
      const touchPoints=box?[{id:1,x:box.x+box.width*.5,y:box.y+box.height*.5}]:[];
      await session.send("Input.dispatchTouchEvent",{type,touchPoints});
    };
    await finger("touchStart","guard");
    await expect(pad("punch")).toHaveText("Press",{timeout:10000});
    await finger("touchMove","punch");
    await finger("touchEnd");
    await expect(page.locator("#feed")).toContainText("Gorilla Press Slam",{timeout:20000});
    await expect(page.locator(".fighter-stats").nth(1)).not.toContainText("100 HP",{timeout:20000});
  });
  test("the carry lesson takes a slip tap on the first open window",async({page})=>{
    await training(page,"escape");
    const slip=page.locator('#slip-context');
    await expect(slip).toBeVisible({timeout:30000});
    const pads=await page.locator('#game .buttons > button:visible').evaluateAll(buttons=>buttons.map(button=>{
      const rect=button.getBoundingClientRect();
      const hit=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
      return {id:button.id||button.dataset.control,row:rect.top,col:rect.left,
        accessible:button.contains(hit)&&rect.width>=44&&rect.height>=44};
    }));
    expect(pads.filter(p=>!p.accessible)).toEqual([]);
    expect(pads.sort((a,b)=>a.row-b.row||a.col-b.col).map(p=>p.id))
      .toEqual(['punch','kick','slip-context','guard','action','jump']);
    expect(new Set(pads.map(p=>p.row)).size).toBe(2);
    const box=await slip.boundingBox();
    await page.locator('#game[data-parry="slip"]').waitFor({timeout:30000});
    await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
    await expect(page.locator("#overlay-title")).toHaveText("Drill complete",{timeout:20000});
  });
});

test("phone strike practice slows locally, alternates hands and feet and restarts at full speed",async({browser,baseURL})=>{
  const context=await browser.newContext({baseURL,viewport:{width:355,height:603},isMobile:true,hasTouch:true});
  try {
    const page=await context.newPage();
    await training(page,"alternate");
    const pace=page.locator("#pace"), coach=page.locator("#coach");
    await expect(pace).toHaveText("1×");
    await pace.tap();
    await expect(pace).toHaveText("0.5×");
    const strike=async key=>page.locator('[data-control="'+key+'"]').tap();
    await strike("punch");
    await expect(coach).toContainText("Kick next 1/4",{timeout:15000});
    await pace.tap();
    await expect(pace).toHaveText("0.75×");
    await expect(page.locator("#feed")).toHaveText("",{timeout:15000});
    await strike("kick");
    await expect(coach).toContainText("Punch next 2/4",{timeout:15000});
    await expect(page.locator("#feed")).toHaveText("",{timeout:15000});
    await strike("punch");
    await expect(coach).toContainText("Kick next 3/4",{timeout:15000});
    await expect(page.locator("#feed")).toHaveText("",{timeout:15000});
    await strike("kick");
    await expect(page.locator("#overlay-title")).toHaveText("Drill complete",{timeout:15000});
    await expect(page.locator("#overlay-text")).toContainText("Median to contact");
    await page.getByRole("button",{name:"Rematch"}).tap();
    await expect(pace).toHaveText("1×",{timeout:30000});
  } finally { await context.close(); }
});

test("phone running practice changes all three controls and counts contact",async({browser,baseURL})=>{
  const context=await browser.newContext({baseURL,viewport:{width:355,height:603},isMobile:true,hasTouch:true});
  try {
    const page=await context.newPage();
    await training(page,"runway");
    const coach=page.locator("#coach");
    await expect(coach).toContainText("Push the stick");
    await page.locator("#pace").tap();
    const cd=await context.newCDPSession(page);
    const touch=(type,...touchPoints)=>cd.send("Input.dispatchTouchEvent",{type,touchPoints});
    const stick=await page.locator("#stick").boundingBox();
    const punch=await page.locator('[data-control="punch"]').boundingBox();
    const run={id:1,x:stick.x+stick.width*.97,y:stick.y+stick.height*.5};
    const tap={id:2,x:punch.x+punch.width*.5,y:punch.y+punch.height*.5};
    await touch("touchStart",run);
    await page.waitForFunction(()=>document.querySelector("#coach").textContent.includes("Tap Line now"));
    const names=await page.locator(".buttons").innerText();
    await touch("touchStart",run,tap);
    await touch("touchEnd");
    for(const name of ["Line","Knee","Spear"])expect(names.toLowerCase()).toContain(name.toLowerCase());
    await expect(coach).toContainText("1/3",{timeout:20000});
    await expect(page.locator('[data-control="punch"]')).toHaveText(/Punch/i);
  } finally { await context.close(); }
});
