// tools/check-continuity.mjs
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch();
try{
 const page=await browser.newPage(),errors=[];
 page.setDefaultTimeout(10000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('requestfailed',r=>{if(!r.url().startsWith('data:'))errors.push(r.url())});
 await page.goto(new URL('../docs/evidence/index.html',import.meta.url).href);
 await page.click('a[href="continuity.html"]');
 await page.waitForSelector('#strip img');
 const counts=await page.evaluate(async()=>{
  let frames=0,prior=0,sets=0,rigs=0;
  for(const m of data.moves){
   select(m.id);
   rigs+=$('list').children.length;
   if($('stats').children.length!==6)throw Error('Missing statistics');
   for(const opt of $('view').options){
    $('view').value=opt.value;draw();sets++;
    const shots=[...$('strip').querySelectorAll('img')];
    if(!shots.length)throw Error(m.id);
    for(const [j,img] of shots.entries()){
     step(j);await img.decode();await $('new').decode();frames++;
     if(!$('prior').hidden){await $('old').decode();prior++}
     if($('new').src!==img.src)throw Error(m.id+' '+j);
    }
   }
  }
  for(const name of ['slam','sweep']){
   const imgs=$('live-'+name).querySelectorAll('img');
   if(imgs.length<2)throw Error('Missing live samples');
   for(const img of imgs)await img.decode();
  }
  for(const img of $('keys').querySelectorAll('img'))await img.decode();
  return [frames,prior,sets,rigs,$('keys').children.length];
 });
 assert.deepEqual(counts,[318,102,26,400,4]);
 for(const [id,frames] of [['tide_side_toss',88],['return_sweep_kick',45],['table',88]]){
  await page.evaluate(id=>select(id),id);
  await page.waitForFunction(()=>video.readyState>=2||video.error);
  const stats=await page.evaluate(()=>[video.error?.message??'',video.duration,video.videoWidth]);
  assert.equal(stats[0],'');
  assert.ok(Math.abs(stats[1]*60-frames)<1&&stats[2]>0);
  await page.selectOption('#speed','.25');
  assert.equal(await page.evaluate(()=>video.playbackRate),.25);
  const t=await page.evaluate(()=>current().run.events.find(e=>e.result==='hit').t);
  await page.click('#impact');
  await page.waitForFunction(t=>!video.seeking&&clock()===t,t);
  await page.click('#nextTick');
  await page.waitForFunction(t=>!video.seeking&&clock()===t,t+1);
  await page.click('#prevTick');
  await page.waitForFunction(t=>!video.seeking&&clock()===t,t);
 }
 await page.click('#new');assert.ok(await page.locator('dialog').isVisible());
 await page.keyboard.press('Escape');
 await page.setViewportSize({width:390,height:844});
 await page.click('summary');
 for(const id of ['rail','eagle_suplex','tide_side_toss']){
  await page.selectOption('#move',id);
  await page.waitForFunction(id=>current().run.id===id,id);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),id);
 }
 await page.click('a[href="quality.html"]');await page.click('#all');
 await page.selectOption('#status','Collision sample');
 assert.equal(await page.locator('main details').count(),7);
 await page.locator('main summary').first().click();
 await page.getByRole('button',{name:'Review motion and collisions'}).click();
 await page.waitForFunction(()=>current().run.id===location.hash.slice(1));
 assert.deepEqual(errors,[]);
 console.log('318 frames, 102 matched baselines, 26 views, 400 rigs, 4 live captures, 3 films, mobile and index links passed.');
}finally{await browser.close()}
