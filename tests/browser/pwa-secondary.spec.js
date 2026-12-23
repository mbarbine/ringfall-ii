// tests/browser/pwa-secondary.spec.js
// Verify real idle entrypoints participate without starting renderer or benchmark workloads.
import {test,expect} from "@playwright/test";
import {execFileSync} from "node:child_process";

test.use({viewport:{width:1280,height:800},deviceScaleFactor:1,
  trace:{mode:"retain-on-failure",screenshots:false,snapshots:false}});

async function workerRequest(page,type) {
  return page.evaluate(async type=>{
    const registration=await navigator.serviceWorker.getRegistration("/");
    const worker=navigator.serviceWorker.controller??registration?.active;
    if(!worker)throw Error("No active production PWA worker");
    return new Promise((resolve,reject)=>{
      const channel=new MessageChannel();
      const timeout=setTimeout(()=>{channel.port1.close();reject(Error("PWA maintenance did not finish within 15000 ms"));},15000);
      channel.port1.onmessage=event=>{
        if(event.data.type==="FRWF_PWA_PROGRESS"&&!event.data.done)return;
        clearTimeout(timeout);channel.port1.close();resolve(event.data);
      };
      worker.postMessage({type,requestId:crypto.randomUUID()},[channel.port2]);
    });
  },type);
}

for(const entry of [
  {path:"/render-lab.html",title:"Renderer comparison lab",controls:"#lab-controls",canvas:"#preview canvas",start:"Run benchmark"},
  {path:"/gpu-arena.html",title:"FRWF2 · GPU Arena",controls:"#arena-settings",canvas:"#view canvas",start:"Start bout"},
])test(`idle ${entry.path} participates in real offline maintenance`,async({page,context},info)=>{
  const errors=[],secondary=await context.newPage();
  page.on("pageerror",error=>errors.push({page:"desk",error:error.message}));
  secondary.on("pageerror",error=>errors.push({page:entry.path,error:error.message}));
  let before,cleared;
  try {
    await page.goto("/?gameplayEvidence=1");
    await expect(page.locator("#desk-startup")).toBeHidden();
    await expect.poll(()=>page.evaluate(async()=>{
      const registration=await navigator.serviceWorker.getRegistration("/");
      return registration?.active?.state;
    }),{timeout:30000}).toBe("activated");
    before=await workerRequest(page,"FRWF_PWA_STATUS");
    expect(before.ok).toBe(true);expect(before.status.shellReady).toBe(true);

    await secondary.goto(entry.path);
    await expect(secondary.getByRole("heading",{name:entry.title,exact:true})).toBeVisible();
    await expect(secondary.getByRole("button",{name:entry.start,exact:true})).toBeEnabled();
    await expect(secondary.locator("#pwa-settings")).toBeVisible();
    await expect(secondary.locator("[data-pwa-check]")).toHaveText("Check for updates",{timeout:15000});
    await expect.poll(()=>secondary.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
    await expect(secondary.locator(entry.canvas)).toHaveCount(0);
    if(entry.path==="/gpu-arena.html")await expect(secondary.locator("#end")).toBeDisabled();

    cleared=await workerRequest(page,"FRWF_PWA_CLEAR");
    expect(cleared.ok,JSON.stringify(cleared)).toBe(true);
    expect(cleared.status.shellReady).toBe(true);
    expect(cleared.status.downloading).toBe(false);
    await expect.poll(()=>secondary.locator(entry.controls).evaluate(node=>node.inert)).toBe(false);
    await expect(secondary.getByRole("button",{name:entry.start,exact:true})).toBeEnabled();
    await expect(secondary.locator(entry.canvas)).toHaveCount(0);
    expect(errors).toEqual([]);
  }finally {
    await info.attach("secondary-pwa-maintenance",{body:JSON.stringify({
      revision:execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),
      dirty:!!execFileSync("git",["status","--porcelain"],{encoding:"utf8"}).trim(),
      path:entry.path,scope:"Production-built idle entrypoint and real service-worker CLEAR; no renderer/benchmark started.",
      before,cleared,errors,
    },null,2),contentType:"application/json"});
    await secondary.close();
  }
});
