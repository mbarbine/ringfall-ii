// tests/dockyard/replay.mjs
// Verify the built viewer against an ordinary bout in a fresh, local-only profile.
import assert from 'node:assert/strict';
import {recordMotionLabBout} from '../helpers/motion-lab-bout.js';
import {launch} from './media.mjs';

const url=new URL(process.argv[2]??'http://127.0.0.1:4192/motion-lab.html');
assert.equal(url.hostname,'127.0.0.1');
const {tape,events}=recordMotionLabBout({now:Date.now(),options:{ids:['dale','holly_claw']}});
const kick=events.find(e=>e.type==='kick'),landing=events.find(e=>e.type==='throw');
assert.ok(kick&&landing);
url.searchParams.set('replay',tape.id);
const browser=await launch();
try{
  const page=await browser.newPage({viewport:{width:1160,height:800},reducedMotion:'no-preference'});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  page.on('request',r=>{
    if(/^https?:/.test(r.url())&&(r.method()!=='GET'||new URL(r.url()).origin!==url.origin))
      errors.push(r.method()+' '+r.url());
  });
  await page.goto(new URL('/offline.html',url).href);
  await page.evaluate(recording=>new Promise((resolve,reject)=>{
    const request=indexedDB.open('ringfall2-replays',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('tapes',{keyPath:'id'});
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result,tx=db.transaction('tapes','readwrite');
      tx.oncomplete=()=>{db.close();resolve();};
      tx.onabort=()=>reject(tx.error);
      tx.objectStore('tapes').add(recording);
    };
  }),tape);
  await page.goto(url.href);
  // Cinema shader compilation on software Chromium can stall the first
  // frame and viewport changes. This checks function, not frame latency.
  const ready=async tick=>{
    await page.waitForFunction(t=>document.getElementById('bout-verification')?.textContent.includes('unavailable')||
      document.getElementById('bout-play')?.disabled===false&&Number(document.getElementById('bout-seek').value)===t,
      tick,{timeout:tick===0?180000:60000,polling:100});
    assert.match(await page.innerText('#bout-verification'),/Verified/,await page.innerText('#bout-status'));
    console.log('Recorded tick',tick,await page.inputValue('#bout-rate'));
  };
  await ready(0);
  assert.equal(await page.inputValue('#bout-rate'),'1');
  assert.ok((await page.innerText('#bout-move')).includes(kick.label));
  await page.selectOption('#bout-rate','exchanges');
  await page.getByRole('button',{name:'Resolved · '+kick.t}).click();
  await ready(kick.t);
  assert.equal(await page.innerText('#bout-tempo'),'0.25×');
  assert.ok((await page.innerText('#bout-distance')).includes('tick '+(kick.t-1)));
  assert.equal(await page.locator('#bout-phases [aria-current=time]').count(),1);
  await page.click('#bout-play');
  await page.waitForFunction(t=>Number(document.getElementById('bout-seek').value)>t,kick.t);
  await page.click('#bout-play');
  await page.click('#bout-next-exchange');
  await ready(landing.t);
  assert.ok((await page.innerText('#bout-move')).includes(landing.label));
  assert.equal(await page.innerText('#bout-tempo'),'0.25×');
  assert.equal(await page.locator('#bout-phases [aria-current=time]').count(),1);
  await page.check('#bout-reduced');
  assert.equal(await page.inputValue('#bout-rate'),'1');
  assert.ok(await page.isDisabled('#bout-auto'));
  await page.selectOption('#bout-rate','.125');
  await page.click('#bout-next');
  await ready(landing.t+1);
  assert.equal(await page.inputValue('#bout-rate'),'.125');
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.click('#bout-later',{timeout:120000});
  await ready(360);
  assert.ok(await page.isHidden('#bout-detail'));
  assert.deepEqual(errors,[]);
  console.log('Verified local replay',kick.t,landing.t,'with slow exchanges, reduced motion, manual ⅛× and window replacement.');
}finally{await browser.close();}
