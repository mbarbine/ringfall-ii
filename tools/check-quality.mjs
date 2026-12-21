// tools/check-quality.mjs
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch();
try{
 const page=await browser.newPage();
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 page.on('requestfailed',r=>{if(!r.url().startsWith('data:'))errors.push(r.url())});
 page.setDefaultTimeout(8000);
 await page.goto(new URL('../docs/evidence/index.html',import.meta.url).href);
 await page.click('a[href="quality.html"]');
 await page.waitForSelector('#shots img');
 const result=await page.evaluate(async()=>{
  let frames=0;
  for(const v of groundViews){
   select(v.run.id,v.run.scenario);
   const imgs=document.querySelectorAll(v.cinema?'#angles img':'#shots img');
   if(imgs.length!==v.frames.length)throw Error(v.run.id+' '+v.run.scenario);
   for(const img of imgs){await img.decode();frames++}
  }
  return [frames,groundViews.length];
 });
 assert.deepEqual(result,[206,50]);
 for(const [id,scenario,ticks,hit] of [['rolling_elbow','clean',85,35],['mount','combo',113,26]]){
  await page.selectOption('#action',id);
  await page.selectOption('#scenario',scenario);
  await page.waitForFunction(()=>video.readyState>=2||video.error);
  const meta=await page.evaluate(()=>[video.error?.message??'',video.duration,video.videoWidth]);
  assert.equal(meta[0],'');
  assert.ok(Math.abs(meta[1]*60-ticks)<1&&meta[2]>0);
  await page.selectOption('#speed','.25');
  assert.equal(await page.evaluate(()=>video.playbackRate),.25);
  await page.locator('#outcomes button').first().click();
  await page.waitForFunction(t=>!video.seeking&&tick()===t,hit);
  await page.click('#nextTick');
  await page.waitForFunction(t=>!video.seeking&&tick()===t,hit+1);
 }
 await page.locator('#shots button').first().click();
 assert.ok(await page.locator('dialog').isVisible());
 await page.keyboard.press('ArrowRight');
 assert.match(await page.locator('dialog output').textContent(),/tick 46/);
 await page.keyboard.press('Escape');
 await page.click('#chains');
 assert.equal(await page.locator('#events article').count(),7);
 await page.locator('#events button').last().click();
 assert.equal(await page.inputValue('#scenario'),'bridge');
 await page.click('#all');
 const count=async n=>assert.equal(await page.locator('main details').count(),n);
 await count(539);
 await page.selectOption('#group','Ground');await count(16);
 await page.selectOption('#status','Route unclear');await count(3);
 await page.click('#reset');
 await page.fill('#query','rolling_elbow');await count(1);
 await page.selectOption('#focus','Recovery');
 assert.match(await page.locator('main summary').textContent(),/77 \/ 131/);
 await page.click('main summary');
 await page.click('main button');
 await page.setViewportSize({width:390,height:844});
 for(const tab of ['watch','all','chains']){
  await page.click('#'+tab);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),tab);
 }
 assert.deepEqual(errors,[]);
 console.log('539 rows, 50 sequences, 206 images, 2 films, 7 follow-ups, filters and small-screen layout passed.');
}finally{await browser.close()}
