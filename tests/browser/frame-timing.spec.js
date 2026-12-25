// tests/browser/frame-timing.spec.js
// Exercise the actual multipass renderer and public stats switch at unchanged High detail.
import {test,expect} from '@playwright/test';
import {readSourceIdentity} from './source-identity.mjs';

test.use({viewport:{width:1280,height:800},deviceScaleFactor:1,reducedMotion:'no-preference',
  trace:{mode:'retain-on-failure',screenshots:false,snapshots:false,sources:true,attachments:true}});

test('full-quality Training reports bounded frame phases and complete draw workload',async({page},testInfo)=>{
  const errors=[];
  page.on('pageerror',error=>errors.push(String(error)));
  await page.goto('/?mode=training&drill=ten&cam=live&stats=1');
  await page.locator('#controls').click();
  await page.getByRole('combobox',{name:'Graphics',exact:true}).selectOption('cinema');
  await page.getByRole('checkbox',{name:'Reduce motion and disable flashes',exact:true}).uncheck();
  await page.getByRole('checkbox',{name:'Wrestler entrances',exact:true}).uncheck();
  await page.getByRole('checkbox',{name:'Show frame time, input queue and press to pose',exact:true}).check();
  await page.getByRole('button',{name:'Back',exact:true}).click();
  await page.getByRole('combobox',{name:'Your wrestler',exact:true}).selectOption('chad');
  await page.getByRole('combobox',{name:'Opponent',exact:true}).selectOption('dale');
  await page.getByRole('combobox',{name:'Venue',exact:true}).selectOption('dome');
  await page.getByRole('button',{name:'Start drill →',exact:true}).click();
  await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
  await expect(page.locator('#frame-readout')).toContainText('CPU/submission wall ms/frame',{timeout:60000});
  const before=await page.evaluate(()=>({
    frame:document.querySelector('#frame-readout').textContent,
    graphics:document.querySelector('#graphics').value,
    reduced:document.querySelector('#motion-reduced').checked,
    canvas:{width:document.querySelector('#arena').width,height:document.querySelector('#arena').height}
  }));
  expect(before.graphics).toBe('cinema');expect(before.reduced).toBe(false);
  expect(before.canvas).toEqual({width:1600,height:1000});
  expect(Number(before.frame.match(/Draws (\d+)/)?.[1])).toBeGreaterThan(20);
  expect(before.frame).toContain('GPU commands');expect(before.frame).not.toMatch(/NaN|Infinity/);
  expect(before.frame).toContain('GPU renderer');
  await testInfo.attach('full-quality-visible-frame-timing',{body:JSON.stringify({source:readSourceIdentity(),before},null,2),contentType:'application/json'});
  let captureError;
  try{await page.screenshot({path:testInfo.outputPath('full-quality-frame-timing.png'),timeout:10000});}
  catch(error){captureError=error;}
  await page.getByRole('button',{name:'Pause or leave match',exact:true}).click();
  await expect(page.locator('#overlay-title')).toHaveText('Paused');
  await expect(page.locator('#frame-readout')).toBeHidden();
  await page.getByRole('button',{name:'Resume',exact:true}).click();
  await expect(page.locator('#frame-readout')).toContainText('CPU/submission wall ms/frame',{timeout:60000});
  await expect(page.locator('#frame-readout')).toBeVisible();
  const resumed=await page.locator('#frame-readout').innerText();
  expect(resumed).not.toMatch(/NaN|Infinity/);
  await testInfo.attach('resumed-frame-timing',{body:resumed,contentType:'text/plain'});
  await page.getByRole('button',{name:'Pause or leave match',exact:true}).click();
  await expect(page.locator('#overlay-title')).toHaveText('Paused');
  await page.locator('#overlay-actions').getByRole('button',{name:'Controls',exact:true}).click();
  await expect(page.locator('#help')).toBeVisible();
  await page.getByRole('checkbox',{name:'Show frame time, input queue and press to pose',exact:true}).uncheck();
  await expect(page.locator('#frame-readout')).toBeHidden();
  await page.locator('#help').getByRole('button',{name:'Back',exact:true}).click();
  await expect(page.locator('#help')).toBeHidden();
  const pausedClock=await page.locator('#clock').innerText();
  await page.locator('#overlay-actions').getByRole('button',{name:'Resume',exact:true}).click();
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(page.locator('#game')).toBeVisible();
  await expect(page.locator('#frame-readout')).toBeHidden();
  await expect(page.locator('#clock')).not.toHaveText(pausedClock,{timeout:60000});
  await expect(page.locator('#frame-readout')).toBeHidden();
  const after=await page.evaluate(()=>({width:document.querySelector('#arena').width,height:document.querySelector('#arena').height}));
  expect(after).toEqual(before.canvas);expect(errors).toEqual([]);
  await testInfo.attach('full-quality-disabled-frame-timing',{body:JSON.stringify({after,errors,captureError:captureError?.message??null},null,2),contentType:'application/json'});
  if(captureError)throw captureError;
});
