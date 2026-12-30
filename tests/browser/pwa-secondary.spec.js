// tests/browser/pwa-secondary.spec.js
// Verify idle lab maintenance and explicit received-link navigation in a real Exhibition.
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

test('a received Exhibition shortcut stays pending until explicit keyboard navigation and can be dismissed',async({page},info)=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    Object.defineProperty(window,'launchQueue',{configurable:true,value:{
      setConsumer(consumer){window.__receivePwaLaunch=targetURL=>consumer({targetURL});},
    }});
  });
  const route='/?quick=1&source=pwa-shortcut';
  const steps=[];let waiting,captureError,captureAttempted=false;
  try {
    const query='?live=0&seed=17&a=chad&b=dale&venue=dome&format=standard&rules=39';
    await page.goto('/exhibition.html'+query);
    // Worker assets canonicalize .html. Pin the exact URL reached before
    // the first delivery, including the original card and query string.
    const show=new URL(page.url());
    expect(['/exhibition','/exhibition.html']).toContain(show.pathname);
    expect(show.search).toBe(query);
    await expect(page.locator('#pause')).toBeEnabled({timeout:60000});
    await page.locator('#pause').click();
    await page.evaluate(()=>window.__receivePwaLaunch('https://outside.example/?quick=1'));
    await expect(page.locator('#pwa-show-launch')).toBeHidden();
    steps.push('foreign launch rejected');
    await page.evaluate(route=>window.__receivePwaLaunch(location.origin+route),route);
    const received=page.locator('#pwa-show-open');
    await expect(received).toBeVisible();
    await expect(received).toHaveAttribute('href',new URL(route,page.url()).href);
    expect((await received.boundingBox()).height).toBeGreaterThanOrEqual(44);
    expect(page.url()).toBe(show.href);
    await expect(page.locator('header a')).toHaveAttribute('href','/');
    waiting={url:page.url(),target:await received.getAttribute('href'),status:await page.locator('#pwa-show-status').textContent()};
    steps.push('received route retained with a 44px explicit link while show remains active');
    // Preserve the capture gate while still observing the later user actions if it fails.
    captureAttempted=true;
    try {await page.locator('.pwa-panel').screenshot({path:info.outputPath('exhibition-received-link.png'),timeout:10000});}
    catch(error){captureError=error;}
    await page.locator('#pwa-show-dismiss').click();
    await expect(page.locator('#pwa-show-launch')).toBeHidden();
    await expect(received).not.toHaveAttribute('href',/.+/);
    await expect(page.locator('#pwa-show-status')).not.toContainText('link is waiting');
    expect(page.url()).toBe(show.href);
    steps.push('dismissal removes the link and stale message without leaving the show');
    await page.evaluate(route=>window.__receivePwaLaunch(location.origin+route),route);
    await expect(received).toBeVisible();await received.focus();
    await Promise.all([page.waitForURL(url=>url.pathname==='/'&&url.search==='?quick=1&source=pwa-shortcut'),page.keyboard.press('Enter')]);
    await expect(page.locator('#game')).toBeVisible();
    await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
    steps.push('repeated delivery followed by native Enter opens the exact Quick route and starts its game');
    expect(errors).toEqual([]);
    if(captureError)throw captureError;
  } finally {
    await info.attach('exhibition-received-shortcut',{body:JSON.stringify({
      revision:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
      dirty:!!execFileSync('git',['status','--porcelain'],{encoding:'utf8'}).trim(),
      scope:'Actual built Exhibition and explicit keyboard link navigation; injected LaunchQueue consumer delivery, not OS installation or native shortcut qualification.',
      waiting,steps,capture:{result:!captureAttempted?'not-run':captureError?'fail':'pass',error:captureError?.message},finalURL:page.url(),errors,
    },null,2),contentType:'application/json'});
  }
});
