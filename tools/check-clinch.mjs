// tools/check-clinch.mjs
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch();
try{
 const page=await browser.newPage(),errors=[];
 page.setDefaultTimeout(10000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('requestfailed',r=>{if(!r.url().startsWith('data:'))errors.push(r.url())});
 await page.goto(new URL('../docs/evidence/index.html',import.meta.url).href);
 await page.click('a[href="clinch.html"]');
 await page.waitForSelector('#strip img');
 const stats=await page.evaluate(async()=>{
  let frames=0,prior=0,sets=0,rigs=0;
  for(const m of data.moves){
   select(m.id);
   rigs+=$('list').children.length;
   if($('stats').children.length!==5)throw Error('Missing comparisons');
   for(const opt of $('view').options){
    $('view').value=opt.value;draw();sets++;
    const v=current();
    for(const [i,f] of v.frames.entries()){
     step(i);await $('new').decode();frames++;
     if($('new').src!==f.src||$('new').naturalWidth!==400)throw Error('Unexpected frame');
     if(!$('prior').hidden){
      await $('old').decode();prior++;
      if(clinchViews[data.prior[opt.value]].frames[i].tick!==f.tick)throw Error('Baseline tick');
     }
    }
   }
  }
  const live=document.querySelectorAll('#draws img');
  for(const img of live)await img.decode();
  return {frames,prior,sets,rigs,live:live.length};
 });
 assert.equal(stats.live>=7,true);
 assert.deepEqual(stats,{frames:405,prior:152,sets:45,rigs:536,live:stats.live});
 const bookmark=await page.evaluate(()=>{
  select('tie_knee');
  $('view').value='36';draw();step(2);
  return $('bookmark').href;
 });
 assert.ok(bookmark.endsWith('#tie_knee/36/2'));
 await page.goto(bookmark);
 await page.waitForFunction(()=>$('now').textContent==='Current · Corner · tick 41');
 assert.match(await page.locator('#measure').textContent(),/168 mm/);
 await page.goto(bookmark.split('#')[0]+'#tie_knee/35/4');
 await page.waitForFunction(()=>!$('prior').hidden&&$('now').textContent==='Current · Auto · tick 41');
 for(const [id,frames] of [['tie_headbutt',38],['clinching_knee',38],['short_hook',92]]){
  await page.evaluate(id=>{
   select(id);
   if(id==='short_hook'){$('view').value='26';draw()}
  },id);
  await page.waitForFunction(()=>video.readyState>=2);
  assert.equal(Math.round(await page.locator('video').evaluate(v=>v.duration*60)),frames);
  await page.selectOption('#speed','.25');
  await page.click('#impact');
  await page.waitForFunction(()=>!video.seeking&&clock()===current().run.events[0].t);
  await page.click('#nextTick');
  await page.waitForFunction(()=>!video.seeking&&clock()===current().run.events[0].t+1);
  assert.equal(await page.locator('video').evaluate(v=>v.playbackRate),.25);
 }
 await page.click('#new');
 await page.click('dialog #close');
 await page.selectOption('#move','volta_hook');
 await page.waitForFunction(()=>current().run.id==='volta_hook');
 await page.keyboard.press('Tab');
 await page.click('#next');
 await page.keyboard.press('ArrowLeft');
 await page.setViewportSize({width:375,height:780});
 await page.locator('summary').click();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.click('a[href="quality.html"]');
 await page.click('#all');
 await page.waitForSelector('main summary');
 await page.selectOption('#status','Clinch batch');
 assert.equal(await page.locator('main summary').count(),13);
 const links=await page.evaluate(()=>{
  const cards=[...document.querySelectorAll('main details')];
  for(const card of cards)card.open=true;
  return cards.map(card=>card.querySelector('code').textContent);
 });
 await page.waitForFunction(()=>[...document.querySelectorAll('main details')].every(d=>d.querySelector('button')));
 assert.equal(new Set(links).size,13);
 const linksToReview=page.getByRole('button',{name:'Review strike and defense'});
 assert.equal(await linksToReview.count(),13);
 await linksToReview.first().click();
 await page.waitForSelector('#strip img');
 assert.equal(await page.evaluate(()=>location.hash==='#'+current().run.id),true);
 assert.deepEqual(errors,[]);
 console.log(stats,'3 films, 13 move links and mobile layout OK');
}finally{await browser.close()}
