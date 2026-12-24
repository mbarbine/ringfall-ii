import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/pwa-update.spec.js
// Serve two coherent releases of the real built app without modifying production files.
import {test,expect} from '@playwright/test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';

test.use({viewport:{width:1280,height:800},deviceScaleFactor:1,
  reducedMotion:'no-preference',trace:{mode:'retain-on-failure',screenshots:false,snapshots:false}});

const digest=bytes=>'sha256-'+createHash('sha256').update(bytes).digest('base64');
const pwa=page=>page.evaluate(()=>window.frwfPwaEvidence?.());

async function releases() {
  const directory=resolve('dist'),originalWorker=await readFile(resolve(directory,'sw.js'),'utf8');
  const prefix='self.__FRWF_PWA_MANIFEST__=',offset=originalWorker.indexOf(prefix)+prefix.length;
  const end=originalWorker.indexOf(';\n',offset);
  const inventory=JSON.parse(originalWorker.slice(offset,end));
  const firstHTML=await readFile(resolve(directory,'index.html'));
  const secondHTML=Buffer.from(firstHTML.toString('utf8').replace('</body>','<!-- PWA browser rollout fixture B -->\n</body>'));
  const second=structuredClone(inventory);
  const html=second.assets.find(entry=>entry.url==='/index.html'),delta=secondHTML.length-html.bytes;
  html.bytes=secondHTML.length;html.integrity=digest(secondHTML);
  second.totalBytes+=delta;second.shellBytes+=delta;
  second.build=createHash('sha256').update(JSON.stringify(second)).digest('hex').slice(0,24);
  const workers=[originalWorker,originalWorker.slice(0,offset)+JSON.stringify(second)+originalWorker.slice(end)];
  let version=0;
  const types={'.js':'application/javascript','.css':'text/css','.html':'text/html',
    '.webmanifest':'application/manifest+json','.json':'application/json','.png':'image/png',
    '.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.avif':'image/avif',
    '.svg':'image/svg+xml','.glb':'model/gltf-binary','.mp3':'audio/mpeg','.mp4':'video/mp4','.woff2':'font/woff2'};
  const server=createServer(async(request,response)=>{
    try {
      const pathname=decodeURIComponent(new URL(request.url,'http://localhost').pathname);
      if(pathname.startsWith('/api/')){response.writeHead(503,{'Content-Type':'application/json'});response.end('{"error":"No live service in the isolated rollout fixture"}');return;}
      let bytes;
      if(pathname==='/sw.js')bytes=workers[version];
      else if(pathname==='/pwa-assets.json')bytes=JSON.stringify(version?second:inventory);
      else if(pathname==='/'||pathname==='/index.html')bytes=version?secondHTML:firstHTML;
      else {
        const file=resolve(directory,'.'+pathname);
        if(!file.startsWith(directory+sep))throw Error('Out of scope');
        bytes=await readFile(file);
      }
      response.writeHead(200,{'Content-Type':types[extname(pathname)]??(pathname==='/'?'text/html':'application/octet-stream'),
        'Cache-Control':'no-store','Service-Worker-Allowed':'/'});
      response.end(bytes);
    }catch{response.writeHead(404,{'Content-Type':'text/plain'});response.end('Not found');}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return {origin:'http://127.0.0.1:'+server.address().port,inventory,second,
    publish:()=>{version=1;},close:()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();})};
}

async function load(page,origin) {
  await page.goto(origin+'/?gameplayEvidence=1&visualAudit=1');
  await expect(page.locator('#desk-startup')).toBeHidden();
  await expect.poll(()=>page.evaluate(async()=>{
    const registration=await navigator.serviceWorker.getRegistration('/');return registration?.active?.state;
  }),{timeout:30000}).toBe('activated');
  await expect.poll(async()=>(await pwa(page))?.build,{timeout:10000}).toBeTruthy();
}

async function requestWorker(page,type) {
  return page.evaluate(async type=>{
    const registration=await navigator.serviceWorker.getRegistration('/');
    const worker=navigator.serviceWorker.controller??registration?.active;
    return new Promise((resolve,reject)=>{
      const channel=new MessageChannel();
      const timer=setTimeout(()=>{channel.port1.close();reject(Error('Worker status timed out'));},15000);
      channel.port1.onmessage=event=>{
        if(event.data.type==='FRWF_PWA_PROGRESS'&&!event.data.done)return;
        clearTimeout(timer);channel.port1.close();resolve(event.data);
      };
      worker.postMessage({type},[channel.port2]);
    });
  },type);
}

async function seedOptional(page,inventory) {
  const entry=inventory.assets.find(item=>!inventory.shell.includes(item.url));
  await page.evaluate(async({build,entry})=>{
    const response=await fetch(entry.url),bytes=await response.arrayBuffer();
    const cache=await caches.open('frwf2-assets-'+build);
    await cache.put(entry.url,new Response(bytes,{headers:{
      'X-FRWF-PWA-Integrity':entry.integrity,'X-FRWF-PWA-Size':String(entry.bytes),
    }}));
  },{build:inventory.build,entry});
}

async function lifecycleReceipt(info,name,server,observations,scope) {
  await info.attach(name,{body:JSON.stringify({
    revision:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
    dirty:!!execFileSync('git',['status','--porcelain'],{encoding:'utf8'}).trim(),
    firstBuild:server.inventory.build,secondBuild:server.second.build,scope,observations,
  },null,2),contentType:'application/json'});
}

test('existing and newly opened windows wait for actual offline removal completion',async({browser},info)=>{
  const server=await releases(),observations=[];
  const context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1});
  const first=await context.newPage(),second=await context.newPage();
  let late;
  let worker;
  try {
    await load(first,server.origin);
    await seedOptional(first,server.inventory);
    await first.reload({waitUntil:'domcontentloaded'});
    await expect.poll(()=>first.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
    await load(second,server.origin);
    await first.waitForLoadState('networkidle');
    await second.waitForLoadState('networkidle');
    await expect(first.locator('[data-pwa-clear]')).toBeEnabled({timeout:15000});
    worker=context.serviceWorkers().find(item=>item.url()===server.origin+'/sw.js');
    expect(worker).toBeTruthy();
    // Delay one real CacheStorage deletion; all client/worker code and game assets remain intact.
    await worker.evaluate(()=>{
      const remove=caches.delete.bind(caches);
      self.__pwaClearDelay={started:false,finished:false,release:null};
      caches.delete=async name=>{
        const gate=self.__pwaClearDelay;
        if(!gate.started&&/^frwf2-assets-/.test(name)){
          gate.started=true;
          await new Promise(resolve=>{gate.release=resolve;});
        }
        const removed=await remove(name);gate.finished=true;return removed;
      };
    });
    await openDeskSection(first,"offline-play");
    await first.locator('[data-pwa-clear]').click();
    await expect.poll(()=>worker.evaluate(()=>self.__pwaClearDelay.started)).toBe(true);
    await expect.poll(async()=>(await pwa(second)).updateLocked).toBe(true);
    // A fresh shortcut window must join pending maintenance before its initial route starts.
    late=await context.newPage();
    await late.goto(server.origin+'/?quick=1&gameplayEvidence=1&visualAudit=1');
    await expect(late.locator('#desk-startup')).toBeHidden();
    await expect.poll(async()=>(await pwa(late))?.updateLocked).toBe(true);
    await expect(late.locator('#game')).toBeHidden();
    // Observe the real 10-second deadline, without changing the production timer.
    await expect(second.locator('[data-pwa-recover]')).toBeVisible({timeout:15000});
    expect(await worker.evaluate(()=>self.__pwaClearDelay.finished)).toBe(false);
    observations.push({phase:'past-deadline',first:await pwa(first),second:await pwa(second),late:await pwa(late)});
    await expect(late.locator('#game')).toBeHidden();
    await second.locator('#quick').click();
    await expect(second.locator('#game')).toBeHidden();
    await openDeskSection(second,"offline-play");
    await second.locator('[data-pwa-recover]').click();
    await expect.poll(async()=>(await pwa(second)).recovering).toBe(false);
    expect((await pwa(second)).updateLocked).toBe(true);
    await second.locator('#quick').click();
    await expect(second.locator('#game')).toBeHidden();
    await openDeskSection(second,"offline-play");
    await second.locator('#pwa-panel').screenshot({path:info.outputPath('pending-clear-peer.png')});
    await worker.evaluate(()=>self.__pwaClearDelay.release());
    await expect.poll(async()=>(await pwa(first)).updateLocked).toBe(false);
    await expect.poll(async()=>(await pwa(second)).updateLocked).toBe(false);
    await expect.poll(async()=>(await pwa(first)).busy).toBe(false);
    // The resumed Quick route may already repopulate optional assets after removal.
    await expect.poll(async()=>!!(await pwa(second))?.offline).toBe(true);
    await expect(late.locator('#game')).toBeVisible();
    observations.push({phase:'completed',first:await pwa(first),second:await pwa(second),late:await pwa(late)});
    await late.close();
    await second.locator('#quick').click();
    await expect(second.locator('#game')).toBeVisible();
  } finally {
    if(worker)await worker.evaluate(()=>self.__pwaClearDelay?.release?.()).catch(()=>{});
    try {
      await lifecycleReceipt(info,'slow-clear-existing-and-late-windows',server,observations,
        'Real built app, service worker, CacheStorage, public controls and a late cold Quick route; controlled pending deletion. This is not physical storage, OS shortcut or gameplay-duration qualification.');
    } finally {await context.close();await server.close();}
  }
});

test('a delayed real cache read cannot restore full readiness after completed removal',async({browser},info)=>{
  const server=await releases(),observations=[];
  const context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1});
  const page=await context.newPage();let worker,pending;
  try {
    await load(page,server.origin);
    await openDeskSection(page,"offline-play");
    await page.locator('[data-pwa-download]').click();
    await expect.poll(async()=>(await pwa(page))?.offline?.ready,{timeout:90000}).toBe(true);
    await page.waitForLoadState('networkidle');
    const before=await requestWorker(page,'FRWF_PWA_STATUS');
    expect(before.status.ready).toBe(true);
    worker=context.serviceWorkers().find(item=>item.url()===server.origin+'/sw.js');
    expect(worker).toBeTruthy();
    const heldPath=server.inventory.assets.find(item=>item.url.endsWith('.glb')&&!server.inventory.shell.includes(item.url)).url;
    // Hold a response actually read from CacheStorage before the normal removal deletes it.
    await worker.evaluate(path=>{
      const match=Cache.prototype.match;
      self.__pwaInventoryRead={started:false,release:null};
      Cache.prototype.match=async function(request,...args){
        const response=await match.call(this,request,...args);
        const url=new URL(typeof request==='string'?request:request.url,self.location.origin);
        if(!self.__pwaInventoryRead.started&&response&&url.pathname===path){
          self.__pwaInventoryRead.started=true;
          await new Promise(resolve=>{self.__pwaInventoryRead.release=resolve;});
        }
        return response;
      };
    },heldPath);
    pending=requestWorker(page,'FRWF_PWA_STATUS');
    await expect.poll(()=>worker.evaluate(()=>self.__pwaInventoryRead.started)).toBe(true);
    await openDeskSection(page,"offline-play");
    await page.locator('[data-pwa-clear]').click();
    await expect.poll(async()=>(await pwa(page))?.busy).toBe(false);
    await expect.poll(async()=>(await pwa(page))?.offline?.ready).toBe(false);
    const cleared=await requestWorker(page,'FRWF_PWA_STATUS');
    expect(cleared.status.ready).toBe(false);
    expect(cleared.status.completed).toBeLessThan(cleared.status.total);
    await worker.evaluate(()=>self.__pwaInventoryRead.release());
    const late=await pending;pending=null;
    expect(late.ok).toBe(true);expect(late.status.ready).toBe(false);
    expect(late.status.completed).toBeLessThan(late.status.total);
    expect(late.status.shellReady).toBe(true);
    observations.push({before,heldPath,cleared,late,client:await pwa(page)});
  } finally {
    if(worker)await worker.evaluate(()=>self.__pwaInventoryRead?.release?.()).catch(()=>{});
    if(pending)await pending.catch(()=>{});
    try {
      await lifecycleReceipt(info,'delayed-inventory-after-clear',server,observations,
        'Real complete original pack and actual CacheStorage removal, with one earlier original-GLB read held past deletion; no cache payload or production asset substituted.');
    } finally {await context.close();await server.close();}
  }
});

test('a shell-only updated build can remove prior optional packs through its public button',async({browser},info)=>{
  const server=await releases(),observations=[];
  const context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1});
  const page=await context.newPage();
  try {
    await load(page,server.origin);
    await page.reload({waitUntil:'domcontentloaded'});
    await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
    const originalWorkers=new Set(context.serviceWorkers());
    await seedOptional(page,server.inventory);
    await page.evaluate(async()=>{
      localStorage.setItem('ringfall2.pwa-lifecycle-sentinel','retained');
      await (await caches.open('unrelated-application')).put('/unrelated-sentinel',new Response('preserved'));
    });
    server.publish();
    await openDeskSection(page,"offline-play");
    await page.locator('[data-pwa-check]').click();
    await expect(page.locator('[data-pwa-update]')).toBeVisible({timeout:30000});
    const nextWorker=context.serviceWorkers().find(item=>!originalWorkers.has(item));
    expect(nextWorker).toBeTruthy();
    // Model storage pressure on the new optional pack, while serving every original asset normally.
    await nextWorker.evaluate(optional=>{
      const paths=new Set(optional),put=Cache.prototype.put;
      Cache.prototype.put=function(request,response){
        const url=new URL(typeof request==='string'?request:request.url,self.location.origin);
        if(paths.has(url.pathname))return Promise.reject(new DOMException('Controlled optional storage pressure','QuotaExceededError'));
        return put.call(this,request,response);
      };
    },server.second.assets.filter(item=>!server.second.shell.includes(item.url)).map(item=>item.url));
    await openDeskSection(page,"offline-play");
    await page.locator('[data-pwa-update]').click();
    await expect(page.locator('[data-pwa-reload]')).toBeVisible({timeout:15000});
    await openDeskSection(page,"offline-play");
    await page.locator('[data-pwa-reload]').click();
    await expect(page.locator('#desk-startup')).toBeHidden();
    await expect.poll(async()=>(await pwa(page))?.build).toBe(server.second.build);
    await expect.poll(async()=>(await pwa(page))?.offline?.removable).toBe(true);
    const before=await requestWorker(page,'FRWF_PWA_STATUS');
    expect(before.status.bytes).toBe(before.status.shellBytes);
    expect(before.status.ready).toBe(false);
    await expect(page.locator('[data-pwa-clear]')).toBeEnabled();
    observations.push({phase:'new-shell-old-pack',state:await pwa(page),worker:before});
    await openDeskSection(page,"offline-play");
    await page.locator('#pwa-panel').screenshot({path:info.outputPath('prior-pack-removal.png')});
    await openDeskSection(page,"offline-play");
    await page.locator('[data-pwa-clear]').click();
    await expect.poll(async()=>(await pwa(page))?.offline?.removable).toBe(false);
    const after=await requestWorker(page,'FRWF_PWA_STATUS');
    expect(after.status.shellReady).toBe(true);
    const retained=await page.evaluate(async builds=>({
      saved:localStorage.getItem('ringfall2.pwa-lifecycle-sentinel'),
      unrelated:await (await (await caches.open('unrelated-application')).match('/unrelated-sentinel')).text(),
      shells:await Promise.all(builds.map(async build=>(await (await caches.open('frwf2-shell-'+build)).keys()).length)),
      optional:await Promise.all((await caches.keys()).filter(name=>/^frwf2-assets-/.test(name))
        .map(async name=>(await (await caches.open(name)).keys()).length)),
    }),[server.inventory.build,server.second.build]);
    expect(retained.saved).toBe('retained');expect(retained.unrelated).toBe('preserved');
    expect(retained.shells).toEqual([server.inventory.shell.length,server.second.shell.length]);
    expect(retained.optional.every(count=>count===0)).toBe(true);
    observations.push({phase:'removed',state:await pwa(page),worker:after,retained});
  } finally {
    try {
      await lifecycleReceipt(info,'remove-prior-generation',server,observations,
        'Real A-to-B app update and public removal UI with controlled optional-cache quota rejection. Sentinel preservation is not a complete progression migration.');
    } finally {await context.close();await server.close();}
  }
});

test('a waiting release cannot replace a second window in a game, and idle updates require an explicit reload',async({browser},info)=>{
  const server=await releases();
  const context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1});
  const first=await context.newPage(),second=await context.newPage(),archive=await context.newPage();
  const observations=[];
  try {
    await load(first,server.origin);
    await first.reload({waitUntil:'domcontentloaded'});
    await expect.poll(()=>first.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
    await load(second,server.origin);
    await load(archive,server.origin);
    await archive.locator('[data-page="archive"]').click();
    await expect(archive.locator('#archive')).toBeVisible();
    await second.locator('#controls').click();
    await second.locator('#graphics').selectOption('cinema');
    await second.locator('#motion-reduced').uncheck();
    await second.locator('#close-help').click();
    server.publish();
    await openDeskSection(first,"offline-play");
    await first.locator('[data-pwa-check]').click();
    await expect(first.locator('[data-pwa-update]')).toBeVisible({timeout:30000});
    observations.push({phase:'waiting',first:await pwa(first),second:await pwa(second)});
    expect(await first.content()).not.toContain('PWA browser rollout fixture B');
    await second.locator('#quick').click();
    await expect(second.locator('#game')).toBeVisible();
    // Wait for the real entrance to finish before using the pause menu; entrance completion replaces it.
    await expect(second.locator('#overlay')).toBeHidden({timeout:60000});
    await openDeskSection(first,"offline-play");
    await first.locator('[data-pwa-update]').click();
    await expect(first.locator('[data-pwa-error]')).toContainText('every FRWF2 window',{timeout:10000});
    expect((await pwa(first)).update).toBe('available');
    expect((await pwa(second)).updateLocked).toBe(false);
    observations.push({phase:'busy-denied',first:await pwa(first),second:await pwa(second)});
    const exit=second.locator('#overlay-actions').getByRole('button',{name:'Match desk',exact:true});
    if(!await exit.isVisible())await second.locator('#pause').click();
    await exit.click({timeout:10000});
    await expect(second.locator('#desk')).toBeVisible();
    await openDeskSection(first,"offline-play");
    await first.locator('[data-pwa-update]').click();
    await expect(first.locator('[data-pwa-reload]')).toBeVisible({timeout:15000});
    await expect(second.locator('[data-pwa-reload]')).toBeVisible({timeout:15000});
    await archive.locator('[data-page="desk"]').click();
    await expect(archive.locator('#desk')).toBeVisible();
    await expect(archive.locator('[data-pwa-reload]')).toBeVisible();
    expect(await first.content()).not.toContain('PWA browser rollout fixture B');
    expect(await second.content()).not.toContain('PWA browser rollout fixture B');
    // The actual launch button remains unable to start an old document after activation.
    await second.locator('#quick').click();
    await expect(second.locator('#game')).toBeHidden();
    observations.push({phase:'activated-no-auto-reload',first:await pwa(first),second:await pwa(second),archive:await pwa(archive)});
    await openDeskSection(first,"offline-play");
    await first.locator('[data-pwa-reload]').click();
    await expect(first.locator('#desk-startup')).toBeHidden();
    await expect.poll(()=>first.content()).toContain('PWA browser rollout fixture B');
    await expect.poll(async()=>(await pwa(first))?.build,{timeout:10000}).toBe(server.second.build);
    observations.push({phase:'explicit-new-build',first:await pwa(first)});
  } finally {
    await info.attach('two-release-observations',{body:JSON.stringify({firstBuild:server.inventory.build,secondBuild:server.second.build,
      fixture:'B changes only the real built HTML with an inert comment and coherent inventory; game code/quality are unchanged.',observations},null,2),contentType:'application/json'});
    await context.close();await server.close();
  }
});
