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

async function openRecoveryCard(page){
  await page.goto('/?gameplayEvidence=1&combatTrace=1');
  await page.locator('#controls').click();
  await page.locator('#graphics').selectOption('cinema');
  await page.locator('#motion-reduced').check();
  await page.locator('#entrances').uncheck();
  await page.locator('#close-help').click();
  await openDeskSection(page,'custom-match');
  await page.locator('#player').selectOption(openingCard.ids[0]);
  await page.locator('#opponent').selectOption(openingCard.ids[1]);
  await page.evaluate(pinQuickOpeningSeed,openingCard.seed);
  await page.locator('#quick').click();
  await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
  await expect.poll(async()=>(await recoveryState(page)).frames,{timeout:30000}).toBeGreaterThan(2);
}
function recoveryState(page){
  return page.evaluate(()=>{
    const {graphics,liveness,totalFrames}=window.frwfGameplayEvidence(true);
    const view=window.frwfArenaEvidence();
    const canvas=document.querySelector('#arena');
    return {...graphics,active:liveness.active,frames:totalFrames,seed:view?.seed,
      quality:view?.effectiveQuality,reduced:view?.reduced,saved:JSON.parse(localStorage.getItem('ringfall2.settings')).graphics,
      lost:canvas.getContext('webgl2').isContextLost(),original:canvas===window.failedSurface,
      surfaces:document.querySelectorAll('#game > canvas:not([hidden])').length,
      attempts:window.frwfCombatTrace().rows.length};
  });
}
async function holdSurface(page){
  await page.evaluate(()=>{
    const canvas=window.failedSurface=document.querySelector('#arena');
    const ext=canvas.getContext('webgl2').getExtension('WEBGL_lose_context');
    if(!ext)throw Error('WEBGL_lose_context unavailable');
    ext.loseContext();
  });
  await expect(page.locator('#graphics-retry')).toBeVisible({timeout:20000});
  const held=await recoveryState(page);
  expect(held).toMatchObject({lost:true,blocked:true,original:true,active:false,reduced:true,
    quality:'cinema',saved:'cinema',seed:openingCard.seed});
  return held;
}

test('a fresh Performance canvas recovers the same local card without restoring the lost context',async({page},info)=>{
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await openRecoveryCard(page);
  const held=await holdSurface(page);
  await page.keyboard.press('k');
  await expect(page.locator('#graphics-status')).toContainText('saved settings');
  await page.locator('#graphics-retry').click();
  await expect(page.locator('#graphics-recovery')).toBeHidden({timeout:45000});
  await expect.poll(async()=>(await recoveryState(page)).active,{timeout:30000}).toBe(true);
  const live=await recoveryState(page);
  expect(live).toMatchObject({lost:false,blocked:false,original:false,losses:1,restores:1,
    replacements:1,replacedPose:held.tick,performanceRetry:true,saved:'cinema',quality:'performance',
    reduced:true,seed:held.seed,attempts:held.attempts,surfaces:held.surfaces});
  await expect.poll(async()=>(await recoveryState(page)).tick,{timeout:20000}).toBeGreaterThan(held.tick+6);
  // Detached canvas events can never take over the new surface.
  await page.evaluate(()=>window.failedSurface.dispatchEvent(new Event('webglcontextlost',{cancelable:true})));
  expect((await recoveryState(page)).blocked).toBe(false);
  await page.keyboard.press('k');
  await expect.poll(async()=>(await recoveryState(page)).attempts,{timeout:12000}).toBeGreaterThan(held.attempts);
  await page.keyboard.press('Escape');
  await expect(page.locator('#overlay-title')).toHaveText('Paused');
  await page.locator('#overlay-actions').getByRole('button',{name:'Match desk',exact:true}).click();
  await page.evaluate(pinQuickOpeningSeed,openingCard.seed);
  await page.locator('#quick').click();
  await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
  await expect.poll(async()=>(await recoveryState(page)).frames,{timeout:30000}).toBeGreaterThan(2);
  const next=await recoveryState(page);
  expect(next).toMatchObject({quality:'cinema',saved:'cinema',performanceRetry:false,reduced:true,surfaces:held.surfaces});
  expect(errors).toEqual([]);
  await info.attach('replacement-canvas',{contentType:'application/json',body:JSON.stringify({held,live,next,errors})});
});

test('an unsuccessful replacement keeps the existing pause and permits another deliberate retry',async({page},info)=>{
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await openRecoveryCard(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('#overlay-title')).toHaveText('Paused');
  const held=await holdSurface(page);
  await page.evaluate(()=>{
    const proto=HTMLCanvasElement.prototype,get=proto.getContext;
    window.allowNewSurface=()=>{proto.getContext=get;};
    proto.getContext=function(kind,...args){
      if(kind==='webgl2'&&this.getAttribute('aria-hidden')==='true'&&this.parentElement?.id==='game')return null;
      return get.call(this,kind,...args);
    };
  });
  try{
    await page.locator('#graphics-retry').click();
    await expect(page.locator('#graphics-status')).toContainText('couldn’t draw',{timeout:30000});
    expect(await recoveryState(page)).toEqual(held);
  }finally{await page.evaluate(()=>window.allowNewSurface());}
  await page.locator('#graphics-retry').click();
  await expect(page.locator('#graphics-recovery')).toBeHidden({timeout:45000});
  await expect(page.locator('#overlay-title')).toHaveText('Paused');
  const restored=await recoveryState(page);
  expect(restored).toMatchObject({active:false,blocked:false,lost:false,replacedPose:held.tick,tick:held.tick,
    original:false,losses:1,restores:1,replacements:1,attempts:held.attempts,frames:held.frames});
  await page.keyboard.press('Escape');
  await expect.poll(async()=>(await recoveryState(page)).tick,{timeout:20000}).toBeGreaterThan(held.tick);
  expect(errors).toEqual([]);
  await info.attach('pause-retry',{contentType:'application/json',body:JSON.stringify({held,restored,errors})});
});

test('a failed opening context can retry the existing Quick booking once from the keyboard',async({page},info)=>{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/?gameplayEvidence=1&combatTrace=1');
  await page.locator('#controls').click();
  await page.locator('#graphics').selectOption('cinema');
  await page.locator('#entrances').uncheck();
  await page.locator('#close-help').click();
  await openDeskSection(page,'custom-match');
  await page.locator('#player').selectOption(openingCard.ids[0]);
  await page.locator('#opponent').selectOption(openingCard.ids[1]);
  await page.evaluate(pinQuickOpeningSeed,openingCard.seed);
  await page.evaluate(()=>{
    const proto=HTMLCanvasElement.prototype,get=proto.getContext;
    window.refusals=0;
    window.failedSurface=document.querySelector('#arena');
    window.allowNewSurface=()=>{proto.getContext=get;};
    proto.getContext=function(kind,...args){
      if(kind==='webgl2'&&this===window.failedSurface){window.refusals++;return null;}
      return get.call(this,kind,...args);
    };
  });
  try{
    await page.locator('#quick').click();
    await expect(page.locator('#overlay-title')).toHaveText('Arena graphics unavailable',{timeout:30000});
    await expect(page.getByRole('button',{name:'Retry in Performance mode'})).toBeFocused();
    const count=await page.evaluate(()=>window.refusals);
    expect(count).toBeGreaterThan(0);
    await page.waitForTimeout(350);
    expect(await page.evaluate(()=>window.refusals)).toBe(count);
    expect(await page.evaluate(()=>window.frwfGameplayEvidence(true).graphics.tick)).toBe(null);
  }finally{await page.evaluate(()=>window.allowNewSurface());}
  await page.keyboard.press('Enter');
  await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
  await expect.poll(async()=>(await recoveryState(page)).frames,{timeout:30000}).toBeGreaterThan(2);
  const started=await recoveryState(page);
  expect(started).toMatchObject({active:true,seed:openingCard.seed,quality:'performance',saved:'cinema',
    attempts:0,performanceRetry:true,blocked:false,losses:0,restores:0,replacements:0,original:false});
  await page.keyboard.press('k');
  await expect.poll(async()=>(await recoveryState(page)).attempts,{timeout:10000}).toBe(1);
  expect(errors).toEqual([]);
  await info.attach('opening-retry',{contentType:'application/json',body:JSON.stringify({started,errors})});
});

test('a cached exit retains the Cinema card and a full reload retires its context',async({page})=>{
  await page.addInitScript(()=>{
    const start=window.setInterval,stop=window.clearInterval,inputs=new Set();
    window.setInterval=function(callback,ms,...args){
      const id=start.call(window,callback,ms,...args);
      if(ms===8)inputs.add(id);
      return id;
    };
    window.clearInterval=function(id){
      inputs.delete(id);
      return stop.call(window,id);
    };
    window.activeInputTimers=()=>inputs.size;
  });
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await openRecoveryCard(page);
  const before=await recoveryState(page);
  await page.evaluate(()=>{
    window.failedSurface=document.querySelector('#arena');
    window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
    window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
  });
  await expect.poll(async()=>(await recoveryState(page)).tick).toBeGreaterThan(before.tick);
  expect(await recoveryState(page)).toMatchObject({original:true,lost:false,blocked:false,
    losses:0,restores:0,quality:'cinema',seed:openingCard.seed});
  await page.evaluate(()=>{
    const gl=window.failedSurface.getContext('webgl2');
    const cachedInputs=window.activeInputTimers();
    window.addEventListener('pagehide',event=>{
      const {losses,blocked}=window.frwfGameplayEvidence('poll').graphics;
      sessionStorage.setItem('departure-evidence',JSON.stringify({cached:event.persisted,
        released:gl.isContextLost(),losses,blocked,cachedInputs,finalInputs:window.activeInputTimers()}));
    },{once:true});
  });
  await page.reload();
  expect(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('departure-evidence'))))
    .toEqual({cached:false,released:true,losses:0,blocked:false,cachedInputs:1,finalInputs:0});
  expect(errors).toEqual([]);
});
