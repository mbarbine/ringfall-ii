// Run against temporary synthetic footage, never user media.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm,mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {chromium} from '@playwright/test';
import {serve} from '../../tools/dockyard/serve.mjs';

const folder=await mkdtemp(join(tmpdir(),'frwf-review-'));
const out='test-results/dockyard-browser';
let browser,server;
try{
  await mkdir(out,{recursive:true});
  const pin=process.env.FRWF2_NATIVE_SOURCE_MANIFEST;
  execFileSync(process.env.PYTHON??'python3',['-B','-c',`
import sys,json,pathlib
sys.path.insert(0,'tests/dockyard')
from test_packet import fixture
d=pathlib.Path(sys.argv[1])
pin=pathlib.Path(sys.argv[2]) if sys.argv[2] else None
(d/'packet.json').write_text(json.dumps(fixture(d,pin)))
`,folder,pin??''],{stdio:'inherit'});
  const packet=JSON.parse(await readFile(join(folder,'packet.json'),'utf8'));
  server=serve(0);
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({...(process.env.FRWF_CHROMIUM?{executablePath:process.env.FRWF_CHROMIUM}:{}),
    args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  if(pin){
    const summary=JSON.parse(await readFile(join(folder,'job/comparison/comparison-summary.json'),'utf8'));
    assert.equal(summary.binding.source_action_equivalence,false);
    assert.equal(summary.inputs.candidate_sha256,packet.candidate_sha256);
    assert.equal(summary.coverage.supplied_3d_fraction,0);
    const sourcePage=await browser.newPage();
    const errors=[];
    sourcePage.on('pageerror',e=>errors.push(e.message));
    await sourcePage.goto(pathToFileURL(join(folder,'job/review/FRWF2-Motion-Lab-v2.html')).href);
    await sourcePage.waitForFunction(()=>document.querySelector('#source').readyState>=2);
    await sourcePage.locator('#timeline').evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('input'));},packet.anchor);
    await sourcePage.waitForFunction(t=>{
      const v=document.querySelector('#source');
      return !v.seeking && v.readyState>=2 && Math.abs(v.currentTime-t)<.002;
    },packet.frames[packet.anchor].time);
    await sourcePage.click('#play');
    await sourcePage.waitForFunction(t=>document.querySelector('#source').currentTime>t+.1,packet.frames[packet.anchor].time);
    assert.deepEqual(errors,[]);
    await sourcePage.close();
    console.log('Verified synthetic five-stage job, separate native comparison and v2 embedded source seek/play.');
  }
  const page=await browser.newPage({viewport:{width:1440,height:960}});
  const errors=[];
  page.on('request',r=>{if(!r.url().startsWith(origin+'/')&&!r.url().startsWith('blob:'))errors.push(r.url());});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto(origin);
  const ready=()=>page.waitForSelector('#loading',{state:'hidden',timeout:60000});
  await ready();
  const capture=name=>page.screenshot({path:join(out,name+'.png')});
  const tick=async t=>page.locator('#seek').evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('input'));},t);
  const angle=x=>page.selectOption('#angle',x);
  const canvas=()=>page.locator('#ring').evaluate(el=>{
    const c=document.createElement('canvas');c.width=el.width;c.height=el.height;
    const ctx=c.getContext('2d');ctx.drawImage(el,0,0);
    const pix=ctx.getImageData(0,0,c.width,c.height).data;
    const previous=el.baseline;el.baseline=pix;
    if(!previous)return;
    let diff=0,max=0,count=0;
    pix.forEach((x,i)=>{const d=Math.abs(x-previous[i]);diff+=d;max=Math.max(max,d);if(d>4)count++;});
    return {mean:diff/pix.length,max,above4:count/pix.length};
  });
  const decoded=()=>page.waitForFunction(()=>{const v=document.querySelector('video');return v.readyState>=2&&!v.seeking;});
  await capture('lift');
  await tick(54);await page.selectOption('#variant','engine');await capture('original');
  await page.selectOption('#variant','corrected');await capture('corrected');
  await canvas();await tick(200);await tick(54);
  const drift=await canvas();console.log('Seek pixel delta',drift);await capture('rewind');
  await angle('face');await tick(11);await capture('face');
  await angle('cinema');await tick(95);await capture('impact');
  assert.match(await page.innerText('#stamp'),/0.44/);
  await page.check('#reduced');assert.match(await page.innerText('#stamp'),/1.00/);
  await page.uncheck('#reduced');
  await page.click('#openSource');
  await page.setInputFiles('#videoFile',join(folder,'bars.mp4'));
  await page.setInputFiles('#packet',join(folder,'packet.json'));
  await page.check('#authorized');
  await page.click('button[type=submit]');
  await page.waitForSelector('#source',{state:'visible'});
  await decoded();
  const current=()=>page.locator('video').evaluate(el=>el.currentTime);
  assert.ok(Math.abs(await current()-packet.frames[packet.anchor].time)<.002);
  await capture('overlay');
  await page.selectOption('#layout','split');await tick(65);await decoded();
  assert.ok(Math.abs(await current()-packet.frames[packet.anchor-30].time)<.002);
  await capture('split');
  await page.click('#clear');assert.equal(await page.locator('video').getAttribute('src'),null);
  await page.click('#reverse');await ready();
  assert.match(await page.innerText('#phase'),/Reversal/);
  await angle('reverse');await page.check('#bones');await capture('reversal');
  await page.uncheck('#bones');await page.selectOption('#seat','1');await ready();
  await page.selectOption('#approach','0');await ready();await tick(95);
  assert.match(await page.innerText('#phase'),/Both ready/);
  await page.setViewportSize({width:390,height:850});
  assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
  await capture('mobile');
  await tick(0);await page.click('#play');
  await page.waitForFunction(()=>Number(document.querySelector('#seek').value)>10);
  await page.click('#play');
  assert.deepEqual(errors,[]);
  assert.ok(drift.mean<.05 && drift.above4<.001,'seek drift');
  console.log('Passed fitted render, rewind, cinematic and reduced motion, local PTS overlay, split view, cleanup, reversal, seat change, mobile layout and playback.');
}finally{
  await browser?.close();server?.close();
  await rm(folder,{recursive:true,force:true});
}
