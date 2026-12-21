// tools/check-roster.mjs
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch();
try{
 const page=await browser.newPage();
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(5000);
 await page.goto(new URL('../docs/evidence/index.html',import.meta.url).href);
 await page.click('a[href="roster.html"]');
 for(const [tab,n] of [['Roster',44],['Carry exits',32],['Impact',15],['Move checklist',539]]){
  await page.getByRole('button',{name:tab,exact:true}).click();
  assert.equal(await page.locator('main > *').count(),n);
  if(tab==='Move checklist'){
   await page.selectOption('select','Needs sequence');
   assert.equal(await page.locator('details').count(),524);
   await page.fill('input','powerbomb');
   assert.ok(await page.locator('details').count()>0);
  }else{
   assert.equal(await page.locator('main img').count(),n*3);
   await page.evaluate(()=>Promise.all([...document.querySelectorAll('main img')].map(img=>{img.loading='eager';return img.decode()})));
   await page.locator('main img').first().click();
   assert.ok(await page.locator('dialog').isVisible());
   await page.keyboard.press('Escape');
   await page.selectOption('select','chelsea');
   assert.ok(await page.locator('article').count()>0);
  }
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
