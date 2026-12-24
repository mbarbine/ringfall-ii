import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/expressions.spec.js
import {test,expect} from '@playwright/test';

test('the entrance smiles give way to the first keyboard Kick',async({page})=>{
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',m=>{if(m.type()==='error'&&/shader|WebGLProgram|FRWF runtime/i.test(m.text()))errors.push(m.text());});
  await page.goto('/?gameplayEvidence=1');
  await page.locator('#controls').click();
  await page.locator('#graphics').selectOption('performance');
  await page.locator('#entrances').check();
  await page.locator('#close-help').click();
  await openDeskSection(page,"custom-match");
  await page.locator('#player').selectOption('beer_bandit_bill');
  await page.locator('#opponent').selectOption('thomas');
  const faces=()=>page.evaluate(()=>window.frwfArenaEvidence()?.faces??[]);
  await page.locator('#quick').click();
  await expect(page.locator('#intro')).toBeVisible({timeout:90000});
  await expect.poll(async()=>(await faces()).filter(f=>f.corners>.7&&f.cheeks>.65&&f.arch).length,
    {timeout:30000,intervals:[80,120,200]}).toBe(2);
  const opening=await faces();
  expect(opening.map(f=>f.id)).toEqual(['beer_bandit_bill','thomas']);
  expect(opening[0].family).not.toBe(opening[1].family);
  await page.keyboard.press('k');
  await expect(page.locator('#intro')).toBeHidden({timeout:30000});
  await expect.poll(()=>page.evaluate(()=>window.frwfGameplayEvidence(false).receipts
    .some(r=>r.slot===0&&r.act==='kick'&&r.status==='started')),{timeout:30000}).toBe(true);
  await expect.poll(async()=>(await faces()).filter(f=>f.corners<=0).length,{timeout:30000}).toBe(2);
  expect(errors).toEqual([]);
});
