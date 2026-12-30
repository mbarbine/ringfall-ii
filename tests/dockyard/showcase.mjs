// Exercise the built or published synthetic example with an empty profile.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {launch} from './media.mjs';

const url=new URL(process.argv[2]??'http://127.0.0.1:4206/motion-lab?example=lift');
const out=process.argv[3];
if(out)await mkdir(out,{recursive:true});
const browser=await launch();
try{
  const page=await browser.newPage({viewport:{width:1420,height:875},deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  page.on('request',r=>{
    if(r.resourceType()==='media'||r.method()!=='GET')errors.push(r.method()+' '+r.url());
  });
  const response=await page.goto(url.href);
  assert.equal(response.status(),200);
  await page.waitForSelector('body.showcase',{timeout:120000});
  await page.waitForSelector('#seek:enabled');
  for(const id of ['#ring','#prior'])await page.waitForSelector(id,{state:'visible'});
  for(const tick of [30,72,95]){
    await page.locator('#seek').evaluate((el,t)=>{
      el.value=String(t);
      el.dispatchEvent(new Event('input',{bubbles:true}));
    },tick);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    assert.equal(await page.inputValue('#seek'),String(tick));
    assert.equal(await page.locator('video').evaluate(v=>v.currentSrc||v.getAttribute('src')||''),'');
    const stats=await page.evaluate(()=>{
      const sample=id=>{
        const c=document.createElement('canvas');
        c.width=160;c.height=100;
        const ctx=c.getContext('2d');
        ctx.drawImage(document.querySelector(id),0,0,c.width,c.height);
        return ctx.getImageData(0,0,c.width,c.height).data;
      };
      const a=sample('#prior'),b=sample('#ring');
      let changed=0,visibleA=0,visibleB=0;
      for(let i=0;i<a.length;i+=4){
        if(a[i+3]&&a[i]+a[i+1]+a[i+2]>160)visibleA++;
        if(b[i+3]&&b[i]+b[i+1]+b[i+2]>160)visibleB++;
        if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>36)changed++;
      }
      return {visibleA,visibleB,changed};
    });
    console.log('Tick',tick,stats);
    assert.ok(stats.visibleA>100&&stats.visibleB>100&&stats.changed>25,'Blank or identical comparison');
    if(out)await page.screenshot({path:join(out,'example-'+tick+'.png')});
  }
  await page.click('#exitExample');
  await page.waitForSelector('body:not(.showcase) #practice:enabled',{timeout:120000});
  assert.ok(await page.isHidden('#prior'));
  assert.deepEqual(errors,[]);
  console.log('Synthetic comparison and return to Motion Lab passed.',url.href);
}finally{await browser.close();}
