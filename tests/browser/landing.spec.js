// tests/browser/landing.spec.js
// Public landing controls with native browser input. Room transport is explicitly mocked; local/server parity is a separate suite.
import {test,expect} from "@playwright/test";
import {openDeskSection} from "./desk-navigation.mjs";
import {readSourceIdentity} from "./source-identity.mjs";
import {currentRules} from "../../src/league.js";
import {bookingHash} from "../../src/seed-book.js";

const code="12345678-1234-4234-abcd-123456789abc";
const modes=["singles","brawl","circuit","gauntlet","royale","tag","training","ground","walk","season","online-tag","ranked","online"];
test.use({viewport:{width:1280,height:900},reducedMotion:"no-preference"});

async function ready(page,path="/?gameplayEvidence=1") {
  await page.goto(path);
  await expect(page.locator("#desk-startup")).toBeHidden();
  await expect.poll(()=>page.evaluate(()=>window.frwfPwaEvidence?.().admission),{timeout:30000}).toBe("ready");
  await page.locator(".quick-portrait").evaluateAll(nodes=>Promise.all(nodes.map(node=>{
    const image=new Image();image.src=node.style.backgroundImage.slice(5,-2);return image.decode();
  })));
}

async function roomTransport(page,{capacity=2}={}) {
  const posts=[],connections=[];
  await page.route("**/api/rooms",route=>{
    posts.push(route.request().postDataJSON());
    return route.fulfill({status:201,contentType:"application/json",body:JSON.stringify({code,host:"fixture-host"})});
  });
  await page.routeWebSocket(/\/api\/rooms\//,socket=>{
    connections.push(socket.url());
    socket.send(JSON.stringify({type:"seat",slot:0,capacity,ranked:false,ticket:"fixture-seat"}));
    socket.send(JSON.stringify({type:"lobby",count:1,total:capacity}));
  });
  return {posts,connections};
}

test("desktop starts with two play actions and retains every option behind native disclosures",async({page},info)=>{
  const errors=[];page.on("pageerror",error=>errors.push(error.message));
  await ready(page);
  for(const id of ["custom-match","practice","more-play","offline-play"])
    await expect(page.locator("#"+id)).not.toHaveAttribute("open","");
  await expect(page.locator("#quick")).toHaveText(/Play now/);
  await expect(page.locator("#play-friends")).toHaveText("Play with friends");
  for(const id of ["quick","play-friends"]){
    const rect=await page.locator("#"+id).boundingBox();
    expect(rect.height).toBeGreaterThanOrEqual(48);expect(rect.y+rect.height).toBeLessThanOrEqual(900);
  }
  await expect(page.locator("#quick-name-a")).toHaveText("King of England");
  await expect(page.locator("#quick-name-b")).toHaveText("Queen of England");
  await page.screenshot({path:info.outputPath("landing-desktop.png"),timeout:10000});
  await page.locator('.hero-links a[href="#custom-match"]').click();
  await expect(page.locator("#custom-match")).toHaveAttribute("open","");
  expect(await page.locator("[data-mode]").evaluateAll(nodes=>nodes.map(node=>node.dataset.mode))).toEqual(modes);
  for(const mode of modes){
    await page.locator(`[data-mode="${mode}"]`).click();
    await expect(page.locator(`[data-mode="${mode}"]`)).toHaveAttribute("aria-pressed","true");
    await expect(page.locator("#start")).toBeVisible();
  }
  await expect(page.locator("#venue option")).toHaveCount(5);
  await expect(page.locator("#format option")).toHaveCount(6);
  expect(await page.locator("#player option").count()).toBeGreaterThanOrEqual(21);
  await page.locator('[data-mode="singles"]').click();
  await page.locator("#player").selectOption("chad");
  await page.locator("#opponent").selectOption("dale");
  await expect(page.locator("#quick-name-a")).toHaveText(await page.locator("#player option:checked").textContent());
  await expect(page.locator("#quick-portrait-a")).toHaveAttribute("data-royal","");
  await openDeskSection(page,"practice");
  expect(await page.locator("#practice .desk-actions button").evaluateAll(nodes=>nodes.map(node=>node.id)))
    .toEqual(["first-exchange","counter-clinic","throw-clinic","mat-defense-clinic",
      "motion-lab-practice","gym","open-mat-practice"]);
  await expect(page.locator("#practice .motion-lab-link")).toHaveAttribute("href","/motion-lab");
  await openDeskSection(page,"more-play");await expect(page.locator("#more-play .desk-actions button")).toHaveCount(4);
  await openDeskSection(page,"offline-play");await expect(page.locator("[data-pwa-install]")).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect(errors).toEqual([]);
  await info.attach("landing-options",{body:JSON.stringify({...readSourceIdentity(),browser:page.context().browser().version(),
    viewport:page.viewportSize(),modes,errors,scope:"Landing DOM, native controls and full option retention; no gameplay-duration or native-GPU claim."},null,2),contentType:"application/json"});
});

test("phone play actions and friend entry fit without overflow and preserve native dismissal",async({browser,baseURL},info)=>{
  const context=await browser.newContext({baseURL,viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:"no-preference"});
  const page=await context.newPage();
  try {
    await ready(page);
    for(const id of ["quick","play-friends"]){
      const rect=await page.locator("#"+id).boundingBox();
      expect(rect.height).toBeGreaterThanOrEqual(48);expect(rect.y+rect.height).toBeLessThanOrEqual(844);
    }
    for(const link of await page.locator(".hero-links a").all())expect((await link.boundingBox()).height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:info.outputPath("landing-phone.png"),timeout:10000});
    await page.locator("#play-friends").tap();
    await expect(page.locator("#friends-panel")).toBeVisible();
    await expect(page.locator("#friend-host")).toBeVisible();await expect(page.locator("#friend-join")).toBeVisible();
    const bounds=await page.locator("#friends-panel").boundingBox();expect(bounds.x).toBeGreaterThanOrEqual(0);expect(bounds.x+bounds.width).toBeLessThanOrEqual(390);
    await page.screenshot({path:info.outputPath("friends-phone.png"),timeout:10000});
    await page.locator("#friends-close").tap();await expect(page.locator("#friends-panel")).not.toBeVisible();
    await expect(page.locator("#play-friends")).toBeFocused();
  }finally{await context.close();}
});

test("friend hosting uses one existing room request with the selected four-player booking",async({page},info)=>{
  const transport=await roomTransport(page,{capacity:4});
  await ready(page);await page.locator("#play-friends").click();
  await page.locator("#friend-kind").selectOption("online-tag");
  await expect(page.locator("#friends-selection")).toContainText(" + ");
  await page.locator("#friend-host").click();
  await expect(page.locator("#overlay-title")).toHaveText("Waiting for teams");
  expect(transport.posts).toHaveLength(1);expect(transport.posts[0].mode).toBe("tag");expect(transport.posts[0].ids).toHaveLength(4);
  expect(transport.connections).toHaveLength(1);await expect(page.locator("#overlay-text")).toContainText("?room="+code);
  await info.attach("friend-host",{body:JSON.stringify({scope:"Real browser controls and existing host controller with explicitly mocked HTTP/WebSocket responses.",...transport},null,2),contentType:"application/json"});
});

test("friend joining rejects bad input and Enter joins a valid invite once without creating a room",async({page},info)=>{
  const transport=await roomTransport(page);await ready(page);await page.locator("#play-friends").click();
  await page.locator("#friend-code").fill("not-a-room");await page.locator("#friend-code").press("Enter");
  await expect(page.locator("#friends-status")).toContainText("full room code");expect(transport.connections).toHaveLength(0);
  const origin=new URL(page.url()).origin;
  await page.locator("#friend-code").fill(origin+"/?room="+code.toUpperCase()+"&quick=1");
  await page.locator("#friend-code").press("Enter");
  await expect(page.locator("#overlay-title")).toHaveText("Waiting for opponent");
  expect(transport.posts).toHaveLength(0);expect(transport.connections).toHaveLength(1);
  expect(new URL(transport.connections[0]).pathname).toBe("/api/rooms/"+code);
  await info.attach("friend-join",{body:JSON.stringify({scope:"Native Enter, real controller and normalized invite; WebSocket transport explicitly mocked.",...transport},null,2),contentType:"application/json"});
});

test("saved setup links reveal their mode while direct room invitations retain priority over Quick",async({page})=>{
  await ready(page,"/?mode=online-tag&format=ironman-5&gameplayEvidence=1#custom-match");
  await expect(page.locator("#custom-match")).toHaveAttribute("open","");
  await expect(page.locator('[data-mode="online-tag"]')).toHaveAttribute("aria-pressed","true");
  await expect(page.locator("#format")).toHaveValue("ironman-5");
  await expect(page.locator("#partner")).toBeVisible();
  const transport=await roomTransport(page);
  await page.goto("/?room="+code+"&quick=1&gameplayEvidence=1");
  await expect(page.locator("#overlay-title")).toHaveText("Waiting for opponent",{timeout:30000});
  expect(transport.posts).toHaveLength(0);expect(transport.connections).toHaveLength(1);
});

test("shared matchup links expose the saved card on both cold entry and same-page hash navigation",async({page})=>{
  const card={mode:"singles",rules:currentRules,seed:742,venue:"dome",format:"standard",difficulty:"normal",ids:["chad","dale"],designs:[null,null]};
  const hash=bookingHash(card);
  await ready(page,"/?gameplayEvidence=1"+hash);
  for(const id of ["custom-match","seed-book"])await expect(page.locator("#"+id)).toHaveAttribute("open","");
  await expect(page.locator('#seed-book [data-book="play"]')).toBeVisible();
  await expect(page.locator("#seed-book select")).toHaveValue(hash);
  await ready(page);
  const origin=await page.evaluate(()=>performance.timeOrigin);
  await page.goto("/?gameplayEvidence=1"+bookingHash({...card,seed:743}));
  expect(await page.evaluate(()=>performance.timeOrigin)).toBe(origin);
  for(const id of ["custom-match","seed-book"])await expect(page.locator("#"+id)).toHaveAttribute("open","");
  await expect(page.locator('#seed-book [data-book="play"]')).toBeVisible();
  await expect(page.locator("#seed-book .seed-status")).toContainText("Seed 743");
});
