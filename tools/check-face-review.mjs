// tools/check-face-review.mjs
// Exercise the portable copy with no server or network connection.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {families} from '../src/face-performance.js';
import {roster} from '../src/league.js';

const browser=await chromium.launch({executablePath:process.env.FRWF_CHROMIUM||undefined});
try{
  const page=await browser.newPage({offline:true,viewport:{width:1300,height:990}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url());});
  await page.goto(pathToFileURL(resolve('test-results/expressions/FRWF2-Faces.html')).href);
  const decode=sel=>page.locator(sel).evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
  const fits=async()=>assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
  const save=async name=>{
    if(process.argv.includes('--screenshots'))
      await page.screenshot({path:'test-results/expressions/check-'+name+'.jpg'});
  };
  await decode('#cast img');
  await save('opening');
  assert.equal(await page.locator('#cast button').count(),roster.length);
  for(const {id,name} of roster){
    await page.locator('#'+id).click();
    assert.equal(await page.locator('#name').textContent(),name);
    for(const phase of ['bell','finish','angles']){
      await page.locator('#phase').selectOption(phase);
      assert.equal((await decode('#strip img')).length,3);
    }
  }
  await page.locator('[data-target=rematches]').click();
  assert.equal((await decode('#bookings img')).length,15);
  await page.evaluate(()=>window.scrollTo(0,0));
  await save('rematches');
  await page.locator('[data-target=expressions]').click();
  assert.equal(await page.locator('#labels button').count(),families.length);
  const ids=new Set();
  for(const [i,family] of families.entries()){
    await page.locator('#labels button').nth(i).click();
    const first=i*40+1;
    await page.getByRole('button',{name:family+' study '+first,exact:true}).waitFor();
    const tiles=await page.locator('#tiles canvas').evaluateAll(nodes=>nodes.map(canvas=>{
      const pixels=canvas.getContext('2d').getImageData(0,0,224,224).data;
      const values=new Set();
      for(let j=0;j<pixels.length;j+=256)values.add(pixels[j]);
      if(values.size<16)throw Error('Empty study');
      return canvas.parentElement.textContent;
    }));
    assert.equal(tiles.length,40);
    tiles.forEach(v=>ids.add(v));
    await page.locator('#tiles button').last().click();
    assert.match(await page.locator('#count').textContent(),new RegExp((first+39)+' / 1,000$'));
    if(i===0){await page.evaluate(()=>window.scrollTo(0,0));await save('studies');}
  }
  assert.equal(ids.size,1000);
  await page.setViewportSize({width:390,height:844});
  await fits();
  await page.locator('[data-target=rematches]').click();
  await fits();
  await page.locator('[data-target=match]').click();
  assert.equal((await decode('#arena img')).length,4);
  await fits();
  await page.locator('[data-target=roster]').click();
  await fits();
  assert.deepEqual(errors,[]);
  console.log('Offline review passed for',roster.length,'wrestlers,',ids.size,'studies, 15 rematch portraits and four arena views.');
}finally{await browser.close();}
