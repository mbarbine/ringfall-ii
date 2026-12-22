// tools/check-impact-review.mjs
import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const browser=await chromium.launch();
try{
 const page=await browser.newPage({viewport:{width:1280,height:960}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('requestfailed',r=>{if(!r.url().startsWith('data:'))errors.push(r.url())});
 const file=name=>new URL('../docs/evidence/'+name+'.html',import.meta.url).href;
 for(const kind of ['signatures','landings']){
  await page.goto(file('index'));
  await page.click('a[href="'+kind+'.html"]');
  await page.waitForSelector('#strip img');
  const stats=await page.evaluate(async()=>{
   let current=0,earlier=0;
   const verify=async(img,src,w,h)=>{
    await img.decode();
    if(img.src!==src||img.naturalWidth!==w||img.naturalHeight!==h)throw Error('Wrong frame or dimensions');
   };
   for(let i=0;i<data.count;i++){
    loadCase(i);
    if(data.focus[i]&&ticks[at]!==data.focus[i])throw Error('Missed inspection tick');
    for(const f of frames){
     seek(f.tick,f.angle);
     await verify($('now'),f.src,480,270);
     const matched=old.find(o=>o.tick===f.tick&&o.angle===f.angle);
     if(matched){
      if($('prior').hidden)throw Error('Missing earlier frame');
      await verify($('old'),matched.src,480,270);earlier++;
     }else if(!$('prior').hidden||$('old').hasAttribute('src'))throw Error('Stale comparison');
     current++;
    }
    if(old.length){
     if(!$('prior').hidden)$('compare').click();
     $('compare').click();
     if($('prior').hidden)throw Error('Compare did not find a matched tick');
    }
   }
   for(const p of phones){
    const img=new Image();img.src=p.src;
    await verify(img,p.src,390,844);
   }
   if(current!==data.frames||earlier!==data.baseline)throw Error('Incomplete filmstrip');
   return {current,earlier,phones:phones.length};
  });
  console.log(kind,stats);
  assert.equal(stats.phones,kind==='landings'?6:0);
  if(kind==='signatures'&&process.argv.includes('--preview')){
   await page.setViewportSize({width:1152,height:900});
   await page.selectOption('#cases','1');
   await page.evaluate(async()=>{await Promise.all([$('old').decode(),$('now').decode()])});
   await page.screenshot({path:'docs/evidence/impact-preview.png'});
  }
  await page.setViewportSize({width:390,height:844});
  await page.selectOption('#cases','0');
  await page.click('#impact');
  await page.getByRole('button',{name:'Crane',exact:true}).click();
  assert.match(await page.textContent('#label'),/Crane/);
  await page.click('#now');
  assert.ok(await page.isVisible('dialog[open]'));
  await page.keyboard.press('Escape');
  await page.keyboard.press('ArrowRight');
  assert.match(await page.textContent('#label'),/Auto/);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.click('#next');
  await page.reload();
  assert.equal(await page.inputValue('#cases'),'1');
  await page.setViewportSize({width:1280,height:960});
 }
 await page.goto(file('quality'));
 for(const [id,button,kind] of [['signature_vex','Review finisher','signatures'],['frog_splash','Review landing','landings']]){
  await page.click('#all');
  await page.selectOption('#coverage','open');
  assert.equal(await page.locator('main summary').count(),422);
  await page.selectOption('#coverage','measured');
  assert.equal(await page.locator('main summary').count(),117);
  await page.click('#reset');
  assert.equal(await page.locator('main summary').count(),539);
  await page.fill('#query',id);
  await page.locator('main summary').first().click();
  await page.getByRole('button',{name:button,exact:true}).click();
  await page.waitForSelector('#strip img');
  assert.ok(page.url().includes(kind+'.html#'+id+'/'));
  await page.goto(file('quality'));
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
