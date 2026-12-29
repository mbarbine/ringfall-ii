// Real keyboard and touch inputs on our loopback UI. No source footage.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {serve} from '../../tools/dockyard/serve.mjs';
import {launch} from './media.mjs';

const folder=process.argv[2]?resolve(process.argv[2]):null;
if(folder)await mkdir(folder,{mode:0o700});
const server=serve(0);
await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;
let browser,page;
const errors=[],observed=[];
const mode=async state=>{
  await page.waitForFunction(s=>[s,'error'].includes(document.getElementById('drillDeck').dataset.state),state,{timeout:30000});
  assert.equal(await page.getAttribute('#drillDeck','data-state'),state,await page.innerText('#prompt'));
};
const shot=async name=>{
  if(folder)await page.screenshot({path:join(folder,name+'.png')});
};
async function visit(mobile){
  const viewport=mobile?{width:390,height:844}:{width:1440,height:960};
  page=await browser.newPage({viewport,hasTouch:mobile});
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
  page.on('request',r=>{if(!r.url().startsWith(origin+'/')||r.method()!=='GET')errors.push('Unexpected request '+r.method());});
  await page.goto(origin);
  await page.waitForSelector('#practice:enabled',{timeout:120000});
  const tick=await page.inputValue('#seek');
  await page.click('#practice');await mode('armed');
  assert.equal(await page.isVisible('#openSource'),false);
  assert.equal(await page.isVisible('#labTransport'),false);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('Ready',viewport.width);
  await shot(mobile?'mobile-ready':'ready');
  const pad=await page.locator('#counter').boundingBox();
  await page.click('#begin');await mode('playing');
  // Wait on presented animation frames. Selector polling can sleep for a
  // whole half-second, nearly the entire learning-speed response window.
  await page.waitForFunction(()=>document.getElementById('counter').dataset.tone==='go',null,{timeout:11000,polling:'raf'});
  if(mobile)await page.touchscreen.tap(pad.x+pad.width/2,pad.y+pad.height/2);
  else await page.keyboard.press('g');
  await mode('replay');
  const result=await page.innerText('#result'),contrast=await page.innerText('#contrast');
  console.log(result,contrast);
  assert.match(result,/reversed/);
  assert.match(contrast,/Omit your grab/);
  assert.match(await page.innerText('#facts'),/reversal/i);
  assert.equal(await page.locator('#sweep .win').count(),17);
  assert.equal(await page.locator('#sweep .pressed').count(),1);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  const cadence=await page.innerText('#cadence');
  console.log(cadence);
  observed.push({viewport,result,contrast,cadence});
  await shot(mobile?'mobile-reversal':'reversal');
  await page.click('#toFork');
  const fork=await page.inputValue('#reviewTick');
  await page.check('#ghost');await page.click('#other');
  assert.equal(await page.inputValue('#reviewTick'),fork);
  assert.equal(await page.getAttribute('#other','aria-pressed'),'true');
  await page.click('#toResult');
  assert.ok(Number(await page.inputValue('#reviewTick'))>Number(fork));
  await shot(mobile?'mobile-alternative':'alternative');
  await page.selectOption('#filmAngle','cinema');
  assert.equal(await page.isDisabled('#ghost'),true);
  await page.check('#quiet');
  assert.equal(await page.isDisabled('#ghost'),false);
  await page.uncheck('#quiet');
  await page.selectOption('#filmRate','.5');
  await page.click('#roll');
  await page.waitForFunction(t=>Number(document.querySelector('#reviewTick').value)>t,Number(fork)+70);
  await page.click('#roll');
  await page.click('#toReady');
  assert.equal(await page.locator('#branchAge option').count(),28);
  assert.ok(await page.isDisabled('#tryBranch'));
  const second=Number(fork)-68===9?'10':'9';
  await page.selectOption('#branchAge',second);
  await page.click('#tryBranch');await mode('replay');
  assert.match(await page.innerText('#contrast'),/result stays a reversal/);
  assert.match(await page.innerText('#branchReceipt'),/reversal/);
  assert.match(await page.innerText('#firstDelta'),/First 1 cm/);
  assert.equal(await page.inputValue('#filmAngle'),'ringside');
  assert.ok(await page.isChecked('#ghost'));
  assert.equal(await page.locator('#sweep .alt').count(),1);
  assert.match(await page.innerText('#record'),/1 \/ 1 reversed/);
  await page.click('#toChange');
  assert.match(await page.innerText('#instruction'),/1 cm/);
  assert.equal(await page.inputValue('#reviewTick'),String(Math.min(Number(fork),68+Number(second))));
  assert.ok(await page.isVisible('#toAlert'));
  await page.click('#toAlert');
  assert.match(await page.innerText('#alertSummary'),/Suspected snap.*ready/);
  assert.match(await page.innerText('#instruction'),/Check/);
  const stage=await page.locator('#stage').boundingBox();
  assert.ok(stage.y>=-1&&stage.y+stage.height<=viewport.height);
  console.log('Compared a second legal reversal. Inspecting turn at',await page.inputValue('#reviewTick'));
  await shot(mobile?'mobile-moved':'moved');
  if(!mobile){
    await page.click('#retry');await mode('armed');
    await page.selectOption('#pace','read');
    await page.click('#begin');await page.click('#begin');await mode('paused');
    const t=await page.innerText('#liveTag');
    await page.keyboard.press('g');
    assert.equal(await page.innerText('#liveTag'),t);
    await page.click('#begin');await mode('replay');
    assert.match(await page.innerText('#result'),/No counter/);
    assert.match(await page.innerText('#scoreLabel'),/UNSCORED/);
    assert.match(await page.innerText('#record'),/1 \/ 1 reversed/);
    assert.match(await page.innerText('#contrast'),/Add a grab/);
    assert.equal(await page.locator('#sweep .pressed').count(),0);
    await shot('unopposed');
    await page.selectOption('#branchAge','28');
    await page.click('#tryBranch');await mode('replay');
    assert.match(await page.innerText('#contrast'),/result stays a slam/);
    assert.match(await page.innerText('#branchReceipt'),/busy/);
    assert.match(await page.innerText('#firstDelta'),/No 1 cm/);
    assert.equal(await page.isVisible('#toChange'),false);
    assert.ok(await page.isVisible('#toAlert'));
    await page.click('#toAlert');
    assert.match(await page.innerText('#alertSummary'),/both takes at T 68/);
    assert.match(await page.innerText('#scoreLabel'),/UNSCORED/);
    assert.match(await page.innerText('#record'),/1 \/ 1 reversed/);
    await shot('rejected');
    await page.click('#again');await mode('armed');
    assert.match(await page.innerText('#roundTitle'),/02/);
    assert.match(await page.innerText('#facts'),/Close start/);
    await page.selectOption('#pace','real');
    await page.click('#begin');
    await page.waitForFunction(()=>document.getElementById('counter').dataset.tone==='go',null,{timeout:11000,polling:'raf'});
    await page.keyboard.press('g');await mode('replay');
    assert.match(await page.innerText('#result'),/reversed/);
    assert.match(await page.innerText('#record'),/2 \/ 2 reversed/);
    assert.match(await page.innerText('#explain'),/4–20/);
    observed.push({viewport,pace:'match',round:2,
      result:await page.innerText('#result'),contrast:await page.innerText('#contrast'),cadence:await page.innerText('#cadence')});
    await shot('real');
    // Leave while a fresh paired rig is loading. A late completion cannot
    // revive a practice frame over the ordinary review.
    await page.selectOption('#branchAge','28');
    await page.click('#tryBranch');await mode('checking');
  }
  await page.click('#practice');
  assert.equal(await page.inputValue('#seek'),tick);
  assert.ok(await page.isVisible('#labTransport'));
  assert.equal(await page.isVisible('#drillHud'),false);
  assert.equal(await page.locator('#facts div').count(),0);
  assert.equal(await page.locator('#branchAge option').count(),0);
  assert.equal(await page.textContent('#firstDelta'),'');
  assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
  await page.close();
}

try{
  browser=await launch();
  await visit(false);
  await visit(true);
  assert.deepEqual(errors,[]);
  if(folder)await writeFile(join(folder,'decisions.json'),JSON.stringify({browser:browser.version(),
    syntheticBrowserInputs:true,training_eligible:false,observed},null,2)+'\n',{flag:'wx'});
  console.log('Two viewports. Verified counter, control branch, matched seek, camera, retry, storage and teardown.');
}catch(e){
  if(page&&!page.isClosed()){
    console.error(await page.innerText('#drillDeck'),await page.innerText('#instruction'),await page.innerText('#liveTag'),errors);
    await shot('failure');
  }
  throw e;
}finally{
  await browser?.close();
  server.close();
}
