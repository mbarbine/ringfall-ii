import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/pwa.spec.js
// Exercise the delivered worker and public game UI; do not rewrite match state.
import {test,expect} from '@playwright/test';
import {execFileSync} from 'node:child_process';

test.use({viewport:{width:1280,height:800},deviceScaleFactor:1,
  reducedMotion:'no-preference',trace:{mode:'retain-on-failure',screenshots:false,snapshots:false}});

const readPwa=page=>page.evaluate(()=>window.frwfPwaEvidence?.());
const readGame=page=>page.evaluate(()=>window.frwfGameplayEvidence?.('poll'));
const button=(page,name)=>page.locator(`[data-pwa-${name}]`);

async function workerRequest(page,type) {
  return page.evaluate(async type=>{
    const registration=await navigator.serviceWorker.getRegistration('/');
    const worker=navigator.serviceWorker.controller??registration?.active;
    if(!worker)throw Error('No active PWA worker');
    return new Promise((resolve,reject)=>{
      const channel=new MessageChannel();
      const timeout=setTimeout(()=>{channel.port1.close();reject(Error('PWA worker request exceeded 45000 ms'));},45000);
      channel.port1.onmessage=event=>{
        if(event.data.type==='FRWF_PWA_PROGRESS'&&!event.data.done)return;
        clearTimeout(timeout);channel.port1.close();resolve(event.data);
      };
      worker.postMessage({type},[channel.port2]);
    });
  },type);
}

async function ready(page) {
  await page.goto('/?gameplayEvidence=1&visualAudit=1');
  await expect(page.locator('#desk-startup')).toBeHidden();
  await expect.poll(()=>page.evaluate(async()=>{
    const registration=await navigator.serviceWorker.getRegistration('/');
    return registration?.active?.state;
  }),{timeout:30000}).toBe('activated');
  await expect.poll(async()=>(await readPwa(page))?.offline?.total??0,{timeout:10000}).toBeGreaterThan(0);
  await openDeskSection(page,"offline-play");
}

async function originalQuality(page) {
  await page.locator('#controls').click();
  await page.locator('#graphics').selectOption('cinema');
  await page.locator('#motion-reduced').uncheck();
  await page.locator('#close-help').click();
}

async function evidence(page,info,name,extra={}) {
  const result={revision:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
    dirty:!!execFileSync('git',['status','--porcelain'],{encoding:'utf8'}).trim(),
    pwa:await readPwa(page).catch(()=>null),...extra};
  await info.attach(name,{body:JSON.stringify(result,null,2),contentType:'application/json'});
}

test('production manifest, install metadata and desktop controls resolve without layout overflow',async({page,request},info)=>{
  const response=await request.get('/manifest.webmanifest');
  expect(response.ok()).toBe(true);
  expect(response.headers()['content-type']).toMatch(/json|manifest/);
  const manifest=await response.json();
  expect(manifest).toMatchObject({id:'/',scope:'/',display:'standalone',orientation:'any',launch_handler:{client_mode:'focus-existing'}});
  expect(manifest.display_override).toEqual(['window-controls-overlay','standalone']);
  const files=[...manifest.icons,...manifest.screenshots];
  for(const file of files) {
    const asset=await request.get(file.src);expect(asset.ok(),file.src).toBe(true);
    expect(asset.headers()['content-type'],file.src).toContain('image/png');
  }
  await ready(page);
  await page.locator('#pwa-panel').scrollIntoViewIfNeeded();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const targets=await page.locator('#pwa-panel button:visible').evaluateAll(nodes=>nodes.map(node=>({text:node.textContent,height:node.getBoundingClientRect().height})));
  expect(targets.every(row=>row.height>=44),JSON.stringify(targets)).toBe(true);
  const dimensions=await page.evaluate(async files=>Promise.all(files.map(file=>new Promise((resolve,reject)=>{
    const image=new Image();image.onload=()=>resolve({src:file.src,size:`${image.naturalWidth}x${image.naturalHeight}`});image.onerror=reject;image.src=file.src;
  }))),files);
  expect(dimensions.map(image=>image.size)).toEqual(files.map(file=>file.sizes));
  await page.locator('#pwa-panel').screenshot({path:info.outputPath('desktop-pwa.png'),timeout:10000});
  const status=await workerRequest(page,'FRWF_PWA_STATUS');
  expect(status.status.shellReady).toBe(true);expect(status.status.ready).toBe(false);
  expect(status.status.bytes).toBeLessThan(status.status.totalBytes);
  await evidence(page,info,'desktop-install',{manifest,dimensions,targets,worker:status});
});

test('phone install fallback is usable when programmatic APIs are absent',async({page},info)=>{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(()=>{
    window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();event.stopImmediatePropagation();},{capture:true});
    Object.defineProperty(navigator,'install',{value:undefined,configurable:true});
    Object.defineProperty(navigator,'userAgent',{value:'Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X) AppleWebKit/605.1.15 Version/27.0 Mobile Safari/604.1',configurable:true});
    Object.defineProperty(navigator,'platform',{value:'iPhone',configurable:true});
  });
  await ready(page);
  await button(page,'install').click();
  await expect(button(page,'install-message')).toContainText('Add to Home Screen');
  expect((await readPwa(page)).installed).toBe(false);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.locator('#pwa-panel').screenshot({path:info.outputPath('phone-pwa.png'),timeout:10000});
  await evidence(page,info,'phone-fallback',{scope:'Chromium narrow layout and simulated absent API/iPhone guidance; not an iOS installation.'});
});

test('a stalled browser registration lookup exposes recovery and retains the initial Quick match once',async({page},info)=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await ready(page);await originalQuality(page);
  await page.addInitScript(()=>{
    const lookup=navigator.serviceWorker.getRegistration.bind(navigator.serviceWorker);
    let first=true;window.__pwaLookupCount=0;
    navigator.serviceWorker.getRegistration=(...args)=>{
      window.__pwaLookupCount++;
      if(!first)return lookup(...args);
      first=false;
      return new Promise((resolve,reject)=>{
        window.__releasePwaLookup=()=>lookup(...args).then(resolve,reject);
      });
    };
  });
  await page.goto('/?quick=1&gameplayEvidence=1&visualAudit=1');
  await expect(page.locator('#desk-startup')).toBeHidden();
  await expect.poll(async()=>(await readPwa(page))?.admission,{timeout:15000}).toBe('error');
  const blocked=await readPwa(page);
  expect(blocked).toMatchObject({updateLocked:true,recoveryAvailable:true,recovering:false});
  expect(blocked.error).toMatch(/registration.*not respond/i);
  expect((await readGame(page))?.totalFrames??0).toBe(0);
  await expect(page.locator('#desk')).toBeVisible();
  await expect(page.locator('#game')).toBeHidden();
  await expect(page.locator('#overlay')).toBeHidden();
  await button(page,'recover').scrollIntoViewIfNeeded();
  await page.locator('#pwa-panel').screenshot({path:info.outputPath('registration-recovery.png'),timeout:10000});
  await button(page,'recover').click();
  await expect(page.locator('#game')).toBeVisible();
  await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
  await expect.poll(async()=>(await readGame(page))?.totalFrames??0,{timeout:20000}).toBeGreaterThan(1);
  const recovered=await readPwa(page),game=await readGame(page);
  expect(recovered).toMatchObject({admission:'ready',updateLocked:false,error:''});
  expect(await page.evaluate(()=>window.__pwaLookupCount)).toBe(2);
  const arena=await page.evaluate(()=>window.frwfArenaEvidence());
  expect(arena).toMatchObject({quality:'cinema',effectiveQuality:'cinema',reduced:false});
  expect(arena.camera.drawingBuffer).toEqual({width:1600,height:1000});
  expect(arena.render.shadows).toBe(true);
  await page.evaluate(()=>window.__releasePwaLookup());
  expect(await readPwa(page)).toMatchObject({admission:'ready',updateLocked:false,error:''});
  expect(Number.isInteger(game.metadata.seed)).toBe(true);
  expect((await readGame(page)).metadata).toEqual(game.metadata);
  expect((await readGame(page)).latest.tick).toBeGreaterThanOrEqual(game.latest.tick);
  expect((await readGame(page)).totalFrames).toBeGreaterThanOrEqual(game.totalFrames);
  expect(errors).toEqual([]);
  await evidence(page,info,'registration-recovery',{scope:'Real production page with one deliberately stalled getRegistration response; normal visible recovery and retained Quick route, not an OS storage-failure claim.',blocked,recovered,arena,gameplay:await readGame(page),errors});
});

test('downloaded original game reloads offline, serves media ranges and starts a full-quality local match',async({page,context},info)=>{
  const errors=[],failedAssets=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('requestfailed',request=>{if(!/\/sw\.js(?:\?|$)/.test(request.url())&&/\.(?:js|css|glb|gltf|wasm)(?:\?|$)/.test(request.url()))failedAssets.push({url:request.url(),error:request.failure()?.errorText});});
  try {
    await ready(page);await originalQuality(page);
    await button(page,'download').click();
    await expect.poll(async()=>(await readPwa(page))?.offline?.ready,{timeout:90000}).toBe(true);
    const downloaded=await workerRequest(page,'FRWF_PWA_STATUS');
    expect(downloaded.status.completed).toBe(downloaded.status.total);
    await context.setOffline(true);
    await page.reload({waitUntil:'domcontentloaded'});
    await expect(page.locator('#desk-startup')).toBeHidden();
    await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
    const media=await page.evaluate(async()=>{
      const response=await fetch('/audio/frwf-crowd.ef8d497c5c43.mp3',{headers:{Range:'bytes=0-15'}});
      return {status:response.status,bytes:(await response.arrayBuffer()).byteLength,range:response.headers.get('Content-Range')};
    });
    expect(media.status).toBe(206);expect(media.bytes).toBe(16);expect(media.range).toMatch(/^bytes 0-15\//);
    const api=await page.evaluate(()=>fetch('/api/ladder').then(async response=>({type:response.headers.get('Content-Type'),body:await response.text()})).catch(()=>null));
    expect(api?.type??'').not.toContain('text/html');
    await openDeskSection(page,"custom-match");
    await page.locator('[data-mode=training]').click();
    await page.locator('#venue').selectOption('dome');
    await page.locator('#drill').selectOption('ten');
    await page.locator('#start').click();
    await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
    await expect.poll(async()=>(await readGame(page))?.totalFrames??0,{timeout:20000}).toBeGreaterThan(1);
    const arena=await page.evaluate(()=>window.frwfArenaEvidence());
    expect(arena).toMatchObject({quality:'cinema',effectiveQuality:'cinema',reduced:false});
    expect(arena.camera.drawingBuffer).toEqual({width:1600,height:1000});
    expect(arena.render.shadows).toBe(true);
    const previous=await readGame(page);
    await page.keyboard.press('k');
    await expect.poll(async()=>{
      const value=await readGame(page);
      return value.receipts.some(receipt=>receipt.slot===0&&receipt.act==='kick'&&receipt.status==='started'&&receipt.tick>previous.latest.tick);
    },{timeout:15000,intervals:[100,250,500]}).toBe(true);
    await expect.poll(async()=>(await readGame(page)).totalFrames,{timeout:15000}).toBeGreaterThan(previous.totalFrames);
    expect(errors).toEqual([]);expect(failedAssets).toEqual([]);
    expect((await readGame(page)).faults).toEqual([]);
    await page.screenshot({path:info.outputPath('offline-local-match.png'),timeout:10000});
    await evidence(page,info,'offline-local-match',{downloaded,media,arena,gameplay:await readGame(page),errors,failedAssets});
  } finally {
    await evidence(page,info,'offline-final',{gameplay:await readGame(page).catch(()=>null),errors,failedAssets});
  }
});

test('eviction is detected and optional-cache removal preserves unrelated data and settings',async({page},info)=>{
  await ready(page);
  const first=await workerRequest(page,'FRWF_PWA_STATUS');
  await page.evaluate(async build=>{
    localStorage.setItem('ringfall2.pwa-preservation-test','retained');
    const unrelated=await caches.open('unrelated-application');
    await unrelated.put('/not-frwf',new Response('preserve'));
    const assets=await caches.open('frwf2-assets-'+build);
    await assets.put('/incomplete-download',new Response('incomplete'));
    const shell=await caches.open('frwf2-shell-'+build);
    const keys=await shell.keys();await shell.delete(keys[0]);
  },first.build);
  const evicted=await workerRequest(page,'FRWF_PWA_STATUS');
  expect(evicted.status.ready).toBe(false);expect(evicted.status.shellReady).toBe(false);
  const cleared=await workerRequest(page,'FRWF_PWA_CLEAR');expect(cleared.ok).toBe(true);
  const preserved=await page.evaluate(async build=>({saved:localStorage.getItem('ringfall2.pwa-preservation-test'),
    unrelated:await (await caches.open('unrelated-application')).match('/not-frwf').then(response=>response.text()),
    optional:(await (await caches.open('frwf2-assets-'+build)).keys()).length}),first.build);
  expect(preserved).toEqual({saved:'retained',unrelated:'preserve',optional:0});
  await evidence(page,info,'eviction-and-clear',{first,evicted,cleared,preserved});
});
