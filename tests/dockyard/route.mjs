// Check the built page or a deployed route with fresh, ephemeral browser state.
import assert from 'node:assert/strict';
import {launch} from './media.mjs';
const url=new URL(process.argv[2]??'http://127.0.0.1:4192/motion-lab');
const browser=await launch();
try{
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message);});
  page.on('request',r=>{
    if(/^https?:/.test(r.url())&&(r.method()!=='GET'||new URL(r.url()).origin!==url.origin))
      errors.push(r.method()+' '+r.url());
  });
  const response=await page.goto(url.href);
  assert.equal(response.status(),200);
  assert.match(await page.title(),/Motion Lab/);
  await page.waitForSelector('#practice:enabled',{timeout:60000});
  await page.click('#practice');
  await page.waitForSelector('#drillDeck[data-state=armed]');
  await page.click('#begin');
  await page.waitForFunction(()=>document.getElementById('counter').dataset.tone==='go',null,{timeout:12000});
  await page.keyboard.press('g');
  await page.waitForSelector('#drillDeck[data-state=replay]');
  assert.match(await page.innerText('#result'),/reversed/);
  await page.click('#other');
  assert.match(await page.innerText('#liveTag'),/SLAM/);
  assert.deepEqual(errors,[]);
  console.log(page.url(),await page.innerText('#result'),await page.innerText('#contrast'));
}finally{await browser.close();}
