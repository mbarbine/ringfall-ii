// Run against a local preview with a permitted source and matching image-only intake.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {launch} from './media.mjs';
const [origin,media,file]=process.argv.slice(2);
assert.equal(new URL(origin).hostname,'127.0.0.1');
const packet=JSON.parse(readFileSync(file,'utf8'));
const browser=await launch();
try{
  const page=await browser.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const r=route.request();
    if(r.method()==='GET'&&new URL(r.url()).origin===new URL(origin).origin)return route.continue();
    errors.push('Unexpected request');
    return route.abort();
  });
  await page.goto(origin);
  await page.waitForSelector('#loading',{state:'hidden',timeout:60000});
  await page.click('#openSource');
  await page.setInputFiles('#videoFile',media);
  await page.setInputFiles('#packet',file);
  await page.check('#authorized');
  await page.click('#attach');
  for(const w of packet.windows){
    await page.selectOption('#window',w.id);
    await page.locator('#seek').evaluate(el=>{el.value=95;el.dispatchEvent(new Event('input'));});
    await page.waitForSelector('#signal',{state:'visible'});
    await page.waitForFunction(()=>{const v=document.querySelector('video');return v.readyState>=2&&!v.seeking;});
    const status=await page.innerText('#status');
    const frame=Number(status.match(/frame (\d+)/)[1]);
    assert.ok(frame>=w.start&&frame<w.end);
    assert.ok(Math.abs(await page.locator('video').evaluate(v=>v.currentTime)-(packet.pts_s[frame]-packet.pts_s[0]))<.002);
    assert.equal(await page.innerText('#values'),packet.cells[frame]?.map(v=>v.toFixed(2)).join(' / ')??'Reset');
    assert.ok(await page.isDisabled('#guided'));
    console.log(w.id,status,await page.innerText('#values'));
  }
  await page.click('#clear');
  assert.equal(await page.innerText('#values'),'');
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
