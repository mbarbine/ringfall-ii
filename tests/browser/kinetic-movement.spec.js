import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/kinetic-movement.spec.js
import {test,expect} from '@playwright/test';
import {execFileSync} from 'node:child_process';
test('opt-in movement settings reach the live jump and skid solvers',async({page},info)=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const read=(compact=true)=>page.evaluate(c=>window.frwfGameplayEvidence?.(c),compact);
 try{
  await page.goto('/?gameplayEvidence=1');
  await openDeskSection(page,"custom-match");
  await page.locator('[data-mode=training]').click();
  await page.locator('#drill').selectOption('timing');
  await page.locator('#controls').click();
  await page.locator('summary',{hasText:'Movement tuning'}).click();
  await page.locator('#kinetic-enabled').check();
  await page.locator('#kinetic-jumpHeight').fill('.55');
  await page.locator('#kinetic-jumpBoost').fill('.50');
  await page.locator('#kinetic-stoppingDistance').fill('.70');
  await page.locator('#graphics').selectOption('performance');
  await page.locator('#entrances').uncheck();
  await page.locator('#close-help').click();
  await page.locator('#start').click();
  await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
  await expect.poll(async()=>(await read())?.metadata?.movementTuning?.jumpHeight,{timeout:20000}).toBe(.55);
  expect((await read()).metadata.movementTuning.version).toBe(2);
  await page.keyboard.press('Space');
  await expect.poll(async()=>(await read(false))?.frames.some(f=>f.players[0].fit?.kinetic?.jump?.height>.25),{timeout:15000}).toBe(true);
  await info.attach('standing-jump',{body:await page.screenshot(),contentType:'image/png'});
  await expect.poll(async()=>(await read()).latest.players[0].mode,{timeout:15000}).toBe('ready');
  await page.keyboard.down('Shift');await page.keyboard.down('a');
  try{await expect.poll(async()=>(await read()).latest.players[0].speed,{timeout:15000}).toBeGreaterThan(3.2);}
  finally{await page.keyboard.up('a');await page.keyboard.up('Shift');}
  await expect.poll(async()=>(await read(false)).frames.some(f=>f.players[0].fit?.kinetic?.skid?.weight>0),{timeout:10000}).toBe(true);
  await info.attach('skid-recovery',{body:await page.screenshot(),contentType:'image/png'});
  await expect.poll(async()=>(await read()).latest.players[0].speed,{timeout:10000}).toBeLessThan(.1);
  await page.keyboard.down('Shift');await page.keyboard.down('d');
  try{
   await expect.poll(async()=>(await read()).latest.players[0].speed,{timeout:15000}).toBeGreaterThan(3.2);
   await page.keyboard.press('Space');
  }finally{await page.keyboard.up('d');await page.keyboard.up('Shift');}
  await expect.poll(async()=>(await read(false)).frames.some(f=>f.players[0].jumpMotion?.speed>3&&f.players[0].fit?.kinetic?.jump?.height>.3),{timeout:15000}).toBe(true);
  await info.attach('running-jump',{body:await page.screenshot(),contentType:'image/png'});
  await expect.poll(async()=>(await read(false)).frames.some(f=>f.players[0].fit?.kinetic?.landing?.weight>0),{timeout:15000}).toBe(true);
  await expect.poll(async()=>(await read()).fitCounts['kinetic:landingSupport']??0,{timeout:15000}).toBeGreaterThan(0);
  await info.attach('landing-support',{body:await page.screenshot(),contentType:'image/png'});
  await expect.poll(async()=>(await read()).latest.players[0].mode,{timeout:15000}).toBe('ready');
  await page.keyboard.down('Shift');await page.keyboard.down('a');
  try{
   await expect.poll(async()=>(await read()).latest.players[0].vx,{timeout:15000}).toBeLessThan(-3.2);
   await page.keyboard.up('a');await page.keyboard.down('d');
   await expect.poll(async()=>(await read()).latest.players[0].vx,{timeout:15000}).toBeGreaterThan(1.5);
   await expect.poll(async()=>(await read()).fitCounts['kinetic:pivotSupport']??0,{timeout:15000}).toBeGreaterThan(0);
   await info.attach('sprint-reversal',{body:await page.screenshot(),contentType:'image/png'});
  }finally{await page.keyboard.up('a');await page.keyboard.up('d');await page.keyboard.up('Shift');}
  const r=await read(false);expect(r.footSlide.comparisons).toBeGreaterThan(0);expect(r.invalid).toBe(0);expect(r.faults).toEqual([]);expect(errors).toEqual([]);
  expect(r.poseHandoff.comparisons,"actual movement action boundaries sampled").toBeGreaterThan(0);
 }finally{
  await info.attach('kinetic-evidence',{body:JSON.stringify({revision:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),errors,report:await read(false).catch(()=>null)},null,2),contentType:'application/json'});
  await info.attach('final-frame',{body:await page.screenshot(),contentType:'image/png'});
 }
});
