// tools/check-rear.mjs
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch();
try{
 const page=await browser.newPage(),errors=[];
 page.setDefaultTimeout(10000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('requestfailed',r=>{if(!r.url().startsWith('data:'))errors.push(r.url())});
 await page.goto(new URL('../docs/evidence/index.html',import.meta.url).href);
 await page.click('a[href="rear.html"]');
 await page.waitForSelector('#strip img');
 const stats=await page.evaluate(async()=>{
  let framesSeen=0,matched=0,prior=0;
  for(const {i,cinema} of data.index){
   for(const a of cinema?['Ringside','Hard cam']:['Auto']){
    select(i,a);
    for(const [n,f] of frames.entries()){
     step(n);
     await $('now').decode();
     if($('now').naturalWidth!==400||$('now').src!==f.src)throw Error('Wrong frame '+i);
     framesSeen++;
     if(!$('compare').hidden){
      await $('old').decode();
      if($('old').src!==compare.find(x=>x.tick===f.tick).src)throw Error('Off tick');
      if(a==='Auto')matched++;
     }
    }
   }
  }
  for(const entry of data.before)for(const f of find(entry.i,'before').frames){
   const img=new Image();img.src=f.src;await img.decode();prior++;
  }
  const live=document.querySelectorAll('#draws img');
  for(const img of live)await img.decode();
  return {framesSeen,prior,matched,live:live.length};
 });
 for(const i of [1,2,4,11,20]){
  await page.evaluate(i=>select(i),i);
  await page.waitForFunction(()=>video.readyState>=2&&Number.isFinite(video.duration));
  const result=await page.evaluate(async()=>{
   const c=rearFilms[scene];
   const end=new Promise(resolve=>video.addEventListener('seeked',()=>resolve(),{once:true}));
   video.currentTime=(c.count-3)/60;await end;
   return [video.videoWidth,Math.round(video.duration*60),c.count,video.playbackRate];
  });
  assert.equal(result[0],400);assert.equal(result[1],result[2]);assert.equal(result[3],.25);
 }
 await page.evaluate(()=>select(4,'Hard cam',97));
 await page.reload();
 await page.waitForSelector('#strip img');
 assert.equal(await page.inputValue('#view'),'Hard cam');
 assert.match(await page.locator('#time').textContent(),/Tick 97/);
 await page.keyboard.press('ArrowLeft');
 assert.match(await page.locator('#time').textContent(),/Tick 92/);
 await page.setViewportSize({width:375,height:667});
 for(const i of [0,3,4,7,19,20]){
  await page.selectOption('#scene',String(i));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 await page.click('a[href="quality.html"]');
 await page.click('#all');
 await page.selectOption('#status','Rear batch');
 assert.equal(await page.locator('main details').count(),3);
 await page.evaluate(()=>document.querySelectorAll('main details').forEach(d=>d.open=true));
 const links=page.getByRole('button',{name:'Review rear release'});
 await links.first().waitFor();
 assert.equal(await links.count(),3);
 await links.first().click();
 await page.waitForSelector('#strip img');
 assert.equal(await page.evaluate(()=>scene<3&&location.hash.startsWith('#'+names[scene]+'/')),true);
 assert.deepEqual(errors,[]);
 console.log(stats,'5 films, 3 move links, matched ticks and mobile layout passed');
}finally{await browser.close()}
