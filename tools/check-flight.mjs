// tools/check-flight.mjs
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch();
try{
 const page=await browser.newPage(),errors=[];
 page.setDefaultTimeout(12000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('requestfailed',r=>{if(!r.url().startsWith('data:'))errors.push(r.url())});
 await page.goto(new URL('../docs/evidence/index.html',import.meta.url).href);
 await page.click('a[href="flight.html"]');
 await page.waitForSelector('#steps img');
 const result=await page.evaluate(async()=>{
  let count=0,history=0,keys=0,recordings=0;
  for(const {ID} of moves){
   selectMove(ID);
   for(const img of $('keys').querySelectorAll('img')){await img.decode();keys++}
   for(let i=0;i<group.length;i++){
    drawView(i);recordings++;
    if(!selected.frames.length||!$('steps').children.length)throw Error(ID);
    for(const img of $('steps').querySelectorAll('img')){await img.decode();count++}
    if(!$('compare').hidden){
     for(let k=0;k<selected.frames.length;k++){
      drawFrame(k);await $('old').decode();history++;
     }
    }
   }
  }
  return [moves.length,recordings,count,history,keys];
 });
 assert.deepEqual(result,[43,89,692,64,9]);
 for(const id of ['falling_cross','canyon_press','backspin_sweep','runway_kick']){
  await page.selectOption('#move',id);
  await page.waitForFunction(()=>video.readyState>=2||video.error);
  const [width,duration,ready,t]=await page.evaluate(()=>[video.videoWidth,video.duration,selected.run.ready,selected.run.contact]);
  assert.ok(width>0&&Math.abs(duration*60-ready-8)<1,id);
  await page.selectOption('#speed','.25');
  assert.equal(await page.evaluate(()=>video.playbackRate),.25);
  for(const [button,n] of [['jump',0],['minus',-1],['plus',0]]){
   await page.click('#'+button);await page.waitForFunction(t=>!video.seeking&&tick()===t,t+n);
  }
 }
 await page.selectOption('#move','flying_clinch');
 await page.selectOption('#view','1');
 assert.equal(await page.evaluate(()=>selected.run.events.at(-1).id),'bell_cutter');
 await page.click('#frame');await page.waitForSelector('dialog[open]');await page.click('#close');
 await page.setViewportSize({width:390,height:844});
 for(const id of ['falling_cross','flying_clinch','rebound','comet_high_elbow']){
  await page.selectOption('#move',id);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),id);
 }
 await page.goto(new URL('../docs/evidence/quality.html',import.meta.url).href);
 await page.click('#all');await page.selectOption('#status','Flight batch');
 assert.equal(await page.locator('main details').count(),43);
 await page.fill('#query','falling_cross');
 await page.locator('main summary').first().click();
 await page.getByRole('button',{name:'View running and flight sequence'}).first().click();
 await page.waitForURL('**/flight.html#falling_cross');
 assert.equal(await page.inputValue('#move'),'falling_cross');
 assert.deepEqual(errors,[]);
 console.log('Decoded',result,'and verified 4 films, contact stepping, navigation, zoom and mobile layout.');
}finally{await browser.close()}
