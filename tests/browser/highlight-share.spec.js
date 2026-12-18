import { test, expect } from "@playwright/test";

test("shared highlight reopens the exact recorded edit without following a live card",async({page,context})=>{
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,"clipboard",{configurable:true,
      value:{writeText:async value=>{window.__sharedHighlight=value;}}});
  });
  await page.goto("/exhibition.html?live=0&a=chad&b=dale&seed=87&rules=19&tick=18000&token=not-shared#discard");
  await expect(page.locator("#pause")).toBeEnabled({timeout:60000});
  const picker=page.locator("#moments");
  await expect(picker).toBeEnabled();
  const bound=Number(await page.locator("#seek").getAttribute("max"));
  const ticks=await picker.locator("option").evaluateAll(rows=>rows.slice(1).map(row=>Number(row.value)));
  const event=ticks.find(t=>t>120 && t+54<bound);
  expect(event).toBeDefined();
  await picker.selectOption(String(event));
  await page.locator("#share").click();
  const shared = new URL(await page.evaluate(()=>window.__sharedHighlight));
  expect(shared.searchParams.get("seed")).toBe("87");
  expect(shared.searchParams.get("rules")).toBe("19");
  expect(shared.searchParams.get("live")).toBe("0");
  expect(shared.searchParams.has("token")).toBe(false);
  expect(shared.hash).toBe("");
  const [start,contact,end]=shared.searchParams.get("highlight").split("-").map(Number);
  expect(start).toBeLessThan(contact);
  expect(contact).toBe(event);
  expect(end).toBe(event+54);

  const receiver=await context.newPage();
  receiver.on("pageerror",error=>errors.push(error.message));
  let broadcastRequests=0;
  await receiver.route("**/api/show",route=>{broadcastRequests++;return route.abort();});
  await receiver.goto(shared.href);
  await expect(receiver.locator("#call")).toHaveAttribute("data-highlight-phase","end",{timeout:60000});
  await expect(receiver.locator("#seek")).toHaveValue(String(end));
  await expect(receiver.locator("#seek")).toHaveAttribute("max",String(end));
  await expect(receiver.locator("#pause")).toHaveText("Resume");
  expect(broadcastRequests).toBe(0);
  expect(errors).toEqual([]);
});
