import {readFile} from "node:fs/promises";
import {test,expect} from "@playwright/test";

test("renderer lab honors the chosen viewport and deadline and downloads the exact visible report",async({page})=>{
  test.setTimeout(120_000);
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto("/render-lab.html");
  await page.getByLabel("Resolution").selectOption("handheld");
  await page.getByLabel("Frame target").selectOption("30");
  await page.getByRole("button",{name:"Run benchmark"}).click();
  const output=page.locator("#results");
  await expect(output).toContainText('"comparison"',{timeout:95_000});
  const report=JSON.parse(await output.textContent());
  expect(report.viewport).toEqual([640,360]);
  expect(report.WebGL.status).toBe("measured");
  expect(report.WebGL.frameBudget).toMatchObject({targetHz:30,total:120});
  expect(report.WebGL.triangles).toBeGreaterThan(0);
  if(report.WebGPU.status!=="measured")expect(report.comparison.status).toBe("incomplete");
  const [download]=await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button",{name:"Download JSON"}).click(),
  ]);
  expect(download.suggestedFilename()).toBe("ringfall-render-handheld.json");
  expect(JSON.parse(await readFile(await download.path(),"utf8"))).toEqual(report);
  expect(errors).toEqual([]);
});
