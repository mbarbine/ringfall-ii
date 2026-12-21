// tools/check-aerial.mjs
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch();
try{
 const page=await browser.newPage();
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('requestfailed',r=>{if(!r.url().startsWith('data:'))errors.push(r.url())});
 page.setDefaultTimeout(9000);
 await page.goto(new URL('../docs/evidence/index.html',import.meta.url).href);
 await page.click('a[href="aerial.html"]');
 await page.waitForSelector('#shots img');
 const counts=await page.evaluate(async()=>{
  let frames=0,prior=0;
  for(const v of airViews.filter(v=>!v.cinema)){
   const {id,scenario}=v.run;
   select(id,scenario);
   const imgs=document.querySelectorAll('#shots img,#angles:not([hidden]) img');
   if(imgs.length!==v.frames.length+(['standing','down'].includes(scenario)?4:0))throw Error(id+'/'+scenario);
   for(const img of imgs){await img.decode();frames++}
   for(const img of document.querySelectorAll('#delta:not([hidden]) img')){await img.decode();prior++}
  }
  return [frames,prior,airViews.length];
 });
 assert.deepEqual(counts,[298,16,35]);
 for(const id of ['aerial','aerial_kick','aerial_elbow','frog_splash']){
  const {hit,ready}=await page.evaluate(id=>{select(id);return run},id);
  await page.locator('#keys img').evaluate(img=>img.decode());
  await page.waitForFunction(()=>video.readyState>=2||video.error);
  const [width,duration]=await page.evaluate(()=>[video.videoWidth,video.duration]);
  assert.ok(width>0&&Math.abs(duration*60-ready-8)<1,id);
  await page.selectOption('#speed','.25');
  assert.equal(await page.evaluate(()=>video.playbackRate),.25);
  for(const [button,n] of [['impact',0],['next',1],['back',0],['settle',15]]){
   await page.click('#'+button);
   await page.waitForFunction(t=>!video.seeking&&tick()===t,hit+n);
  }
 }
 await page.locator('#shots button').first().click();
 assert.ok(await page.locator('dialog').isVisible());
 await page.keyboard.press('ArrowRight');
 assert.match(await page.locator('#caption').textContent(),/tick 30/);
 await page.keyboard.press('Escape');
 await page.setViewportSize({width:390,height:844});
 for(const situation of ['standing','down','evade','contest','twist']){
  await page.evaluate(s=>select('aerial',s),situation);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),situation);
 }
 await page.click('a[href="quality.html"]');
 await page.click('#all');
 await page.selectOption('#status','Aerial batch');
 assert.equal(await page.locator('main details').count(),4);
 await page.locator('main summary').first().click();
 await page.click('main button');
 await page.waitForSelector('#shots img');
 assert.deepEqual(errors,[]);
 console.log('298 images, 4 match screen captures, 8 before/after pairs, 4 films, navigation, layout, playback and frame stepping passed.');
}finally{await browser.close()}
