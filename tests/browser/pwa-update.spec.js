// tests/browser/pwa-update.spec.js
// Serve two coherent releases of the real built app without modifying production files.
import {test,expect} from '@playwright/test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {createHash} from 'node:crypto';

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
    await first.locator('[data-pwa-check]').click();
    await expect(first.locator('[data-pwa-update]')).toBeVisible({timeout:30000});
    observations.push({phase:'waiting',first:await pwa(first),second:await pwa(second)});
    expect(await first.content()).not.toContain('PWA browser rollout fixture B');
    await second.locator('#quick').click();
    await expect(second.locator('#game')).toBeVisible();
    // Wait for the real entrance to finish before using the pause menu; entrance completion replaces it.
    await expect(second.locator('#overlay')).toBeHidden({timeout:60000});
    await first.locator('[data-pwa-update]').click();
    await expect(first.locator('[data-pwa-error]')).toContainText('every FRWF2 window',{timeout:10000});
    expect((await pwa(first)).update).toBe('available');
    expect((await pwa(second)).updateLocked).toBe(false);
    observations.push({phase:'busy-denied',first:await pwa(first),second:await pwa(second)});
    const exit=second.locator('#overlay-actions').getByRole('button',{name:'Match desk',exact:true});
    if(!await exit.isVisible())await second.locator('#pause').click();
    await exit.click({timeout:10000});
    await expect(second.locator('#desk')).toBeVisible();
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
