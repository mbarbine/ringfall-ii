// tests/browser/combat-gameplay-integration.spec.js
// Exercise the public controls and inspect receipts from the real render loop.
import {test,expect} from '@playwright/test';
import {openDeskSection} from './desk-navigation.mjs';
import {pinQuickOpeningSeed} from './quick-opening-booking.mjs';
import {strikeBaseline,freshStrike} from './fresh-strike.mjs';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import {recordMotionLabBout} from '../helpers/motion-lab-bout.js';
import {readSourceIdentity} from './source-identity.mjs';

test.use({trace:{mode:'retain-on-failure',screenshots:false,snapshots:false}});
const evidence=page=>page.evaluate(()=>({gameplay:window.frwfGameplayEvidence?.(true),
  visual:window.frwfVisualAudit?.(),trace:window.frwfCombatTrace?.(),pwa:window.frwfPwaEvidence?.()}));
async function details(page){
  return page.evaluate(()=>{
    const gameplay=window.frwfGameplayEvidence?.(true);
    const gl=gameplay?.totalFrames?document.querySelector('#arena')?.getContext('webgl2'):null;
    const info=gl?.getExtension('WEBGL_debug_renderer_info');
    return {url:location.pathname,viewport:{width:innerWidth,height:innerHeight},
    backend:gl?.getParameter(info?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)??null,
    graphics:document.querySelector('#graphics')?.value,
    reduced:document.querySelector('#motion-reduced')?.checked,
    canvases:[...document.querySelectorAll('canvas')].map(canvas=>({width:canvas.width,height:canvas.height})),
    evidence:{gameplay,visual:window.frwfVisualAudit?.(),trace:window.frwfCombatTrace?.()}};
  });
}
async function capture(page,info,name){
  const metadata={source:readSourceIdentity(),browser:page.context().browser().version(),...await details(page)};
  await info.attach(name+'-evidence',{body:JSON.stringify(metadata,null,2),contentType:'application/json'});
  const path=info.outputPath(name+'.png');
  await page.screenshot({path,timeout:10000});
  await info.attach(name,{path,contentType:'image/png'});
}
async function highDetail(page){
  await page.locator('#controls').click();
  await page.locator('#graphics').selectOption('cinema');
  await page.locator('#motion-reduced').uncheck();
  await page.locator('#entrances').uncheck();
  await page.locator('#close-help').click();
}
test.afterEach(async({page},info)=>{
  const final=await details(page).catch(error=>({readError:error.message}));
  await info.attach('final-gameplay-observation',{body:JSON.stringify(final,null,2),contentType:'application/json'});
});

test('narrow match desk exposes learning and Motion Lab without overflowing',async({page},info)=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/?gameplayEvidence=1');
  await openDeskSection(page);
  await expect(page.locator('#cpu-learning')).toBeChecked();
  await page.locator('#cpu-learning').uncheck();
  await expect(page.locator('#combat-learning-summary')).toContainText('Learning is off');
  await page.reload();
  await openDeskSection(page);
  await expect(page.locator('#cpu-learning')).not.toBeChecked();
  await page.locator('#cpu-learning').check();
  await page.locator('#clear-combat-learning').click();
  await expect(page.locator('#combat-learning-summary')).toContainText('history reset');
  await openDeskSection(page,'practice');
  await expect(page.locator('#motion-lab-practice')).toBeVisible();
  await expect(page.locator('.motion-lab-link')).toHaveAttribute('href','/motion-lab');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await capture(page,info,'narrow-learning-motion-controls');
});

for(const fighter of ['chad','holly_claw'])test(`${fighter} local singles exposes real learning outcomes and a fresh rendered punch`,async({page},info)=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/?gameplayEvidence=1&visualAudit=1&combatTrace=1');
  await openDeskSection(page);
  await page.locator('[data-mode=singles]').click();
  await page.locator('#player').selectOption(fighter);
  await page.locator('#opponent').selectOption('dale');
  await page.locator('#venue').selectOption('dome');
  await highDetail(page);
  // Ask a reproducible question about rendered strikes. An unseeded
  // opponent can legally land a kick and grab during the first press.
  // The original interrupting booking has its own authority regression.
  await page.evaluate(pinQuickOpeningSeed,17);
  await page.locator('#quick').click();
  await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
  const before=strikeBaseline((await evidence(page)).visual);
  await page.keyboard.press('j');
  await expect(page.locator('#combat-learning-status')).toBeVisible();
  await expect(page.locator('#combat-learning-status')).toContainText('resolved strikes');
  await expect.poll(async()=>freshStrike((await evidence(page)).visual,before,'punch')?.actionInstance,
    {timeout:15000,intervals:[16,32,50]}).toBeDefined();
  await expect.poll(async()=>(await evidence(page)).gameplay.latest?.tick??0,{timeout:15000}).toBeGreaterThan(30);
  const seen=await evidence(page);
  expect(seen.gameplay.metadata.seed).toBe(17);
  expect(seen.gameplay.latest.players[0].id).toBe(fighter);
  const started=freshStrike(seen.visual,before,'punch');
  const row=seen.trace.rows.find(r=>r.pressId===started.pressId);
  expect(row.start.instance).toBe(started.actionInstance);
  expect(row.presentation.motionM).toBeGreaterThan(.02);
  expect(seen.trace.invalid).toBe(0);
  expect(seen.visual.invalid).toBe(0);
  expect(seen.gameplay.faults).toEqual([]);
  expect(errors).toEqual([]);
  let captureError=null;
  try{await capture(page,info,'learning-live-punch');}catch(error){captureError=error;}
  const exit=page.locator('#overlay-actions').getByRole('button',{name:'Match desk',exact:true});
  if(!await exit.isVisible())await page.locator('#pause').click();
  await exit.click();
  await expect(page.locator('#desk')).toBeVisible();
  await expect(page.locator('#combat-learning-status')).toBeHidden();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('ringfall2.combat-learning-v1')))).toBeNull();
  if(captureError)throw captureError;
});

test('Motion Lab practice uses the selected fighter and an actual reversal outcome',async({page},info)=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/?gameplayEvidence=1&visualAudit=1&combatTrace=1');
  await openDeskSection(page);
  await page.locator('#player').selectOption('chad');
  await page.locator('#opponent').selectOption('dale');
  await highDetail(page);
  await openDeskSection(page,'practice');
  await page.locator('#motion-lab-practice').click();
  await expect(page.locator('#gym-choice')).toHaveValue('motion-lab',{timeout:60000});
  await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
  await expect(page.locator('#combat-learning-status')).toBeHidden();
  await expect.poll(async()=>(await evidence(page)).gameplay.latest?.players?.[1]?.id,{timeout:15000}).toBe('chad');
  await expect(page.locator('#gym-line')).toContainText('Hold Guard to begin');
  await page.keyboard.down('i');
  try{
    // Sample the painted cue every animation frame. Locator assertion retries
    // can span the entire legal window. Keep the real keyboard and verdict.
    await page.waitForFunction(()=>document.querySelector('#gym-line')?.textContent.includes('Counter window open'),
      null,{polling:'raf',timeout:60000});
    await page.keyboard.press('l');
  }finally{await page.keyboard.up('i');}
  await expect.poll(async()=>(await evidence(page)).gameplay.eventCounts?.reversal??0,{timeout:30000}).toBe(1);
  await expect(page.locator('#gym-line')).toContainText('Reversal complete',{timeout:30000});
  const before=await evidence(page);
  expect(before.trace.seat).toBe(1);
  expect(before.trace.rows.some(r=>r.seat===1&&r.input.act==='grapple'&&r.decision?.status==='started')).toBe(true);
  expect(before.gameplay.latest.players.every(player=>player.mode==='ready')).toBe(true);
  expect(before.gameplay.faults).toEqual([]);
  let captureError=null;
  try{await capture(page,info,'motion-lab-actual-reversal');}catch(error){captureError=error;}
  await page.locator('#gym-try').click();
  await expect.poll(async()=>(await evidence(page)).gameplay.latest?.tick,{timeout:15000}).toBe(0);
  const after=await evidence(page);
  expect(after.gameplay.eventCounts).toEqual({});
  expect(after.gameplay.latest.players[1].id).toBe('chad');
  expect(errors).toEqual([]);
  if(captureError)throw captureError;
});

test('an unavailable recorded bout is explicit and never replaced by the lab demonstration',async({page},info)=>{
  await page.goto('/motion-lab?replay=missing-recorded-bout');
  await expect(page.locator('#bout-status')).toContainText('unavailable or expired',{timeout:30000});
  await expect(page.locator('#bout-verification')).toContainText('No demonstration');
  await expect(page.locator('#bout-canvas')).toBeHidden();
  await expect(page.locator('#bout-play')).toBeDisabled();
  await capture(page,info,'motion-lab-missing-recording');
});

test('Motion Lab renders a naturally completed command tape and exposes its real events',async({page},info)=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  const bundle=await build({entryPoints:[fileURLToPath(new URL('../helpers/motion-lab-bout.js',import.meta.url))],
    bundle:true,write:false,platform:'browser',format:'esm'});
  await page.route('**/__tests__/motion-lab-bout.js',route=>route.fulfill({
    contentType:'application/javascript',body:bundle.outputFiles[0].text}));
  // This fixture seeds an actual completed command tape, never a fabricated
  // pose, event or winner. Recording runs in the same browser engine as review.
  // The test-only bundle exists only in this intercepted request.
  await page.goto('/');
  const tape=await page.evaluate(async()=>{
    const {recordMotionLabBout}=await import('/__tests__/motion-lab-bout.js');
    return recordMotionLabBout({id:'browser-real-bout',now:Date.now()}).tape;
  });
  const nodeTape=recordMotionLabBout({id:tape.id,now:tape.createdAt,options:tape.options}).tape;
  const differences=[];
  function compare(left,right,path='terminal'){
    if(Object.is(left,right)||differences.length>=12)return;
    if(left&&right&&typeof left==='object'&&typeof right==='object'){
      for(const key of new Set([...Object.keys(left),...Object.keys(right)]))compare(left[key],right[key],path+'.'+key);
    }else differences.push({path,node:left,browser:right});
  }
  compare(JSON.parse(nodeTape.terminal),JSON.parse(tape.terminal));
  await info.attach('cross-runtime-recording-observation',{body:JSON.stringify({node:process.versions,
    browser:page.context().browser().version(),equal:nodeTape.terminal===tape.terminal,differences},null,2),contentType:'application/json'});
  await page.evaluate(recorded=>new Promise((resolve,reject)=>{
    const request=indexedDB.open('ringfall2-replays',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('tapes',{keyPath:'id'});
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result,transaction=db.transaction('tapes','readwrite');
      transaction.objectStore('tapes').add(recorded);
      transaction.oncomplete=()=>{db.close();resolve();};
      transaction.onerror=()=>{db.close();reject(transaction.error);};
    };
  }),tape);
  await page.goto('/motion-lab?replay='+tape.id);
  await expect(page.locator('#bout-verification')).toContainText('Verified',{timeout:60000});
  await expect(page.locator('#bout-status')).toBeHidden();
  await expect(page.locator('#bout-title')).toContainText(/Chad/i);
  await expect(page.locator('#bout-title')).toContainText(/Dale/i);
  await expect(page.locator('#bout-result')).toContainText(tape.result.method);
  await expect(page.locator('#bout-next')).toBeEnabled();
  await page.locator('#bout-next').click();
  await expect(page.locator('#bout-seek')).toHaveValue('1');
  await page.locator('#feedback-open').click();
  await expect(page.locator('#feedback-views img')).toHaveCount(1);
  await expect(page.locator('#feedback-context')).toContainText('F 1 · Side');
  await page.locator('#feedback-close').click();
  await expect(page.locator('#bout-seek')).toHaveValue('1');
  await page.locator('#bout-back').click();
  await expect(page.locator('#bout-seek')).toHaveValue('0');
  const mark=tape.highlights.find(row=>row.serial>0);
  expect(mark).toBeDefined();
  await expect(page.locator('#bout-event-list')).toContainText(mark.label);
  await page.locator('#bout-camera').selectOption('2');
  await page.locator('#bout-rate').selectOption('.25');
  await page.locator('#bout-play').click();
  await expect.poll(async()=>Number(await page.locator('#bout-seek').inputValue()),{timeout:15000}).toBeGreaterThan(1);
  await page.locator('#bout-play').click();
  await expect(page.locator('#bout-play')).toHaveText('Play');
  expect(errors).toEqual([]);
  await info.attach('recorded-bout-fixture',{body:JSON.stringify({id:tape.id,options:tape.options,
    through:tape.through,result:tape.result,highlights:tape.highlights,createdAt:tape.createdAt,
    expiresAt:tape.expiresAt},null,2),contentType:'application/json'});
  await page.evaluate(()=>window.scrollTo(0,0));
  await capture(page,info,'motion-lab-real-recorded-bout');
  await page.goto('/motion-lab?replay='+tape.id+'&at='+mark.tick);
  await expect(page.locator('#bout-verification')).toContainText('Verified',{timeout:60000});
  await expect(page.locator('#bout-seek')).toHaveValue(String(mark.tick));
  await expect(page.locator('#bout-play')).toHaveText('Play');
});
