// tools/check-ropes.mjs
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch();
try{
 const page=await browser.newPage();
 const errors=[];
 page.setDefaultTimeout(10000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('requestfailed',r=>{if(!r.url().startsWith('data:'))errors.push(r.url())});
 for(const kind of ['ropes','ride']){
  await page.goto(new URL('../docs/evidence/index.html',import.meta.url).href);
  await page.click('a[href="'+kind+'.html"]');
  await page.waitForSelector('#strip img');
  const stats=await page.evaluate(async()=>{
   let count=0,baseline=0,same=0;
   if(!data.ride){
    await $('phone').decode();
    if($('phone').naturalWidth!==390)throw Error('Missing phone capture');
   }
   for(const {i} of data.index){
    select(i);
    for(const f of all){
     const n=frames.findIndex(v=>v.t===f.t);
     step(n,f.angle);
     await $('now').decode();
     if($('now').naturalWidth!==400||$('now').naturalHeight!==225||$('now').src!==f.src)throw Error('Bad frame');
     const old=prior?.frames.find(v=>v.t===f.t&&v.angle===f.angle);
     if(old){
      await $('old').decode();
      if($('compare').hidden||$('old').src!==old.src)throw Error('Wrong comparison');
      same++;
     }else if(!$('compare').hidden||$('old').hasAttribute('src'))throw Error('Stale image');
     count++;
    }
   }
   for(const v of ropeViews.slice(index.length))for(const f of v.frames){
    const image=new Image();image.src=f.src;await image.decode();
    if(image.naturalWidth!==400||image.naturalHeight!==225)throw Error('Bad prior');
    baseline++;
   }
   return {count,baseline,same};
  });
  assert.ok(stats.same>0);
  console.log(kind,stats);
  for(const width of [1280,390,320]){
   await page.setViewportSize({width,height:820});
   await page.selectOption('#scene',kind==='ride'?'2':'6');
   await page.click('#prev');
   await page.click('#next');
   await page.click('#angles button:last-child');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
