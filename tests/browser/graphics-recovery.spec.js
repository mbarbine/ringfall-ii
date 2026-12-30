import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/graphics-recovery.spec.js
import {test,expect} from '@playwright/test';
import {openingCard,pinQuickOpeningSeed} from './quick-opening-booking.mjs';

test.use({trace:{mode:'retain-on-failure',screenshots:false,snapshots:false}});
test('losing WebGL suspends a local exchange until its pose is restored and preserves manual pause',async({page},info)=>{
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/?gameplayEvidence=1');
  await page.locator('#controls').click();
  await page.locator('#graphics').selectOption('performance');
  await page.locator('#entrances').uncheck();
  await page.locator('#close-help').click();
  await openDeskSection(page,"custom-match");
  await page.locator('#player').selectOption(openingCard.ids[0]);
  await page.locator('#opponent').selectOption(openingCard.ids[1]);
  await page.evaluate(pinQuickOpeningSeed,openingCard.seed);
  await page.locator('#quick').click();
  await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
  const notice=page.locator('#graphics-recovery');
  const sample=()=>page.evaluate(()=>{
    const {graphics,liveness,totalFrames}=window.frwfGameplayEvidence(true);
    return {...graphics,active:liveness.active,frames:totalFrames,
      lost:document.querySelector('#arena').getContext('webgl2').isContextLost(),
      clock:document.querySelector('#clock').textContent};
  });
  await expect.poll(async()=>(await sample()).active,{timeout:30000}).toBe(true);
  const interrupt=async()=>{
    await page.evaluate(()=>{
      const gl=document.querySelector('#arena').getContext('webgl2');
      window.loss=gl.getExtension('WEBGL_lose_context');
      if(!window.loss)throw Error('WEBGL_lose_context unavailable');
      window.loss.loseContext();
    });
    await expect(notice).toBeVisible({timeout:20000});
    const held=await sample();
    expect(held).toMatchObject({lost:true,blocked:true,active:false});
    return held;
  };
  const restore=async()=>{
    await page.evaluate(()=>window.loss.restoreContext());
    await expect(notice).toBeHidden({timeout:45000});
    await expect(page.locator('#overlay-title')).not.toHaveText('Combat interrupted');
  };
  const held=await interrupt();
  await page.keyboard.press('k');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(5500);
  expect(await sample()).toEqual(held);
  await restore();
  // The first successful redraw can present the restored pose at its held
  // tick. Require both a new frame and live simulation before measuring.
  await expect.poll(async()=>{
    const {frames,tick}=await sample();
    return frames>held.frames&&tick>held.tick;
  },{timeout:30000}).toBe(true);
  const resumed=await sample();
  expect(resumed).toMatchObject({active:true,blocked:false,lost:false,losses:1,restores:1});
  expect(resumed.tick).toBeGreaterThan(held.tick);
  expect(resumed.tick-held.tick).toBeLessThan(300);
  await page.keyboard.press('Escape');
  await expect(page.locator('#overlay-title')).toHaveText('Paused',{timeout:15000});
  const paused=await interrupt();
  await restore();
  await page.waitForTimeout(500);
  expect(await sample()).toMatchObject({active:false,blocked:false,lost:false,losses:2,restores:2,
    tick:paused.tick,frames:paused.frames});
  await expect(page.locator('#overlay-title')).toHaveText('Paused');
  await page.keyboard.press('Escape');
  await expect.poll(async()=>(await sample()).tick,{timeout:30000}).toBeGreaterThan(paused.tick);
  const final=await sample();
  await info.attach('graphics-recovery',{contentType:'application/json',
    body:JSON.stringify({held,resumed,paused,final,errors},null,2)});
  expect(errors).toEqual([]);
});
