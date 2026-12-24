import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/quality-preservation.spec.js
// Deliberate browser stalls verify quality ownership, not frame-rate qualification.
import {test,expect} from '@playwright/test';
import {readSourceIdentity} from './source-identity.mjs';

const readQuality=page=>page.evaluate(()=>{
  const value=window.frwfArenaEvidence();
  return {preset:value.quality,frame:value.render.frame,tick:value.tick,
    authorityTick:value.authorityTick,render:value.render,
    drawingBuffer:value.camera.drawingBuffer};
});

test('Auto preserves selected pixels and shadows through deliberate slow frames',async({page},info)=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.setViewportSize({width:1280,height:800});
  await page.goto('/?mode=training&drill=mat&gameplayEvidence=1');
  await page.locator('#controls').click();
  await page.locator('#graphics').selectOption('auto');
  await page.locator('#close-help').click();
  await openDeskSection(page,"custom-match");
  await page.locator('#start').click();
  await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
  await expect(page.locator('#range')).toContainText('m');
  await expect.poll(async()=>(await readQuality(page)).render.pressure.samples,{timeout:15000}).toBeGreaterThan(0);
  const before=await readQuality(page);
  expect(before.preset).toBe('auto');
  expect(before.render.qualityCap).toBe(2);
  expect(before.render.shadows).toBe(true);
  expect(before.render.pixelRatio).toBeGreaterThan(0);
  expect(before.drawingBuffer.width).toBeGreaterThan(0);
  expect(before.drawingBuffer.height).toBeGreaterThan(0);

  // Block the real event loop for eight measured 120 ms intervals. No match,
  // clock, input, pose, quality setting or renderer object is modified.
  const samples=await page.evaluate(async()=>{
    const samples=[];
    for(let i=0;i<8;i++){
      await new Promise(resolve=>requestAnimationFrame(resolve));
      const began=performance.now();
      while(performance.now()-began<120){}
      const value=window.frwfArenaEvidence();
      samples.push({blockedMs:performance.now()-began,frame:value.render.frame,
        authorityTick:value.authorityTick,render:value.render,
        drawingBuffer:value.camera.drawingBuffer});
    }
    return samples;
  });
  await expect.poll(async()=>(await readQuality(page)).frame,{timeout:15000}).toBeGreaterThan(samples.at(-1).frame);
  const after=await readQuality(page);
  await info.attach('quality-preservation',{body:JSON.stringify({source:readSourceIdentity(),
    scope:'Deliberate main-thread stress verifies selected quality only; not performance or soak acceptance.',
    before,samples,after},null,2),contentType:'application/json'});
  expect(samples).toHaveLength(8);
  expect(samples.every(sample=>sample.blockedMs>=120)).toBe(true);
  for(let index=1;index<samples.length;index++){
    expect(samples[index].frame).toBeGreaterThan(samples[index-1].frame);
    expect(samples[index].render.pressure.samples).toBeGreaterThan(samples[index-1].render.pressure.samples);
  }
  expect(after.render.pressure.samples-before.render.pressure.samples).toBeGreaterThanOrEqual(8);
  expect(Math.max(...samples.map(sample=>sample.render.pressure.slow),after.render.pressure.slow))
    .toBeGreaterThanOrEqual(4);
  expect(after.authorityTick).toBeGreaterThan(before.authorityTick);
  for(const sample of [...samples,after]){
    expect(sample.render.qualityCap).toBe(before.render.qualityCap);
    expect(sample.render.pixelRatio).toBe(before.render.pixelRatio);
    expect(sample.render.shadows).toBe(true);
    expect(sample.drawingBuffer).toEqual(before.drawingBuffer);
  }
  expect(errors).toEqual([]);
});
