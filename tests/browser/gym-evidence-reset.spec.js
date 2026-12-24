import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/gym-evidence-reset.spec.js
import {test,expect} from '@playwright/test';

const evidence=page=>page.evaluate(()=>({
  gameplay:window.frwfGameplayEvidence(true),
  visual:window.frwfVisualAudit(),
}));

test('Gym Reset starts fresh evidence without inherited receipts or reversed clocks',async({page},info)=>{
  test.setTimeout(240000);
  const errors=[],faults=[];
  let before=null,after=null;
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{
    if(/FRWF runtime fault/.test(message.text()))faults.push(message.text());
  });
  try{
    await page.goto('/?gameplayEvidence=1&visualAudit=1');
    await page.locator('#controls').click();
    await page.locator('#graphics').selectOption('performance');
    await page.locator('#entrances').uncheck();
    await page.locator('#close-help').click();
    await openDeskSection(page,"practice");
    await page.getByRole('button',{name:'Learn your first exchange'}).click();
    await expect(page.locator('#gym-choice')).toHaveValue('first-exchange',{timeout:60000});
    await expect(page.locator('#overlay')).toBeHidden({timeout:60000});

    // A real press establishes ownership that the next practice card must not inherit.
    await page.keyboard.press('j');
    await expect.poll(async()=>(await evidence(page)).visual.rows.filter(row=>
      row.act==='punch'&&row.status==='started'&&row.frames>=2&&row.motion>=.08).length,
    {timeout:60000}).toBe(1);
    await expect.poll(async()=>(await evidence(page)).gameplay.latest?.tick??0,
      {timeout:60000}).toBeGreaterThanOrEqual(90);
    before=await evidence(page);
    expect(before.gameplay.startedCount).toBeGreaterThan(0);
    expect(before.gameplay.liveness.channels.authority.samples).toBeGreaterThan(0);
    expect(before.gameplay.invalid).toBe(0);

    await page.getByRole('button',{name:'Reset',exact:true}).click();
    await expect.poll(async()=>(await evidence(page)).gameplay.latest?.tick,
      {timeout:30000}).toBe(0);
    after=await evidence(page);
    expect(after.gameplay.invalid,JSON.stringify(after.gameplay.issues)).toBe(0);
    expect(after.gameplay.startedCount).toBe(0);
    expect(after.gameplay.receiptCount).toBe(0);
    expect(after.gameplay.eventCounts).toEqual({});
    expect(after.visual.rows).toEqual([]);
    expect(after.visual.invalid).toBe(0);
    for(const channel of Object.values(after.gameplay.liveness.channels)){
      expect(channel.samples,'prior-card liveness samples survived Reset').toBe(0);
      expect(channel.maxGapMs,'prior-card timing survived Reset').toBe(0);
    }

    // The fresh action must own its own rendered frames after the serials restart.
    await page.keyboard.press('k');
    await expect.poll(async()=>(await evidence(page)).visual.rows.filter(row=>
      row.act==='kick'&&row.status==='started'&&row.frames>=2&&row.motion>=.08).length,
    {timeout:60000}).toBe(1);
    const fresh=await evidence(page);
    expect(fresh.visual.rows).toHaveLength(1);
    expect(fresh.visual.invalid).toBe(0);
    expect(fresh.gameplay.startedCount).toBe(1);
    expect(fresh.gameplay.invalid,JSON.stringify(fresh.gameplay.issues)).toBe(0);
    expect(fresh.gameplay.faults).toEqual([]);
    expect(errors).toEqual([]);
    expect(faults).toEqual([]);
  }finally{
    const latest=await evidence(page).catch(()=>null);
    await info.attach('gym-evidence-reset',{
      body:JSON.stringify({before,after,latest,errors,faults},null,2),
      contentType:'application/json',
    });
  }
});

test('a physical Punch switches Gym Watch to practice with fresh evidence ownership',async({page},info)=>{
  test.setTimeout(180000);
  const errors=[],faults=[];
  let before=null;
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{
    if(/FRWF runtime fault/.test(message.text()))faults.push(message.text());
  });
  try{
    await page.goto('/?gameplayEvidence=1&visualAudit=1');
    await page.locator('#controls').click();
    await page.locator('#graphics').selectOption('performance');
    await page.locator('#entrances').uncheck();
    await page.locator('#close-help').click();
    await openDeskSection(page,"practice");
    await page.locator('#gym').click();
    await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
    await page.locator('#gym-choice').selectOption('hardline');
    await expect(page.locator('#gym-watch')).toHaveAttribute('aria-pressed','true');
    await expect.poll(async()=>(await evidence(page)).gameplay.latest?.tick??0,
      {timeout:60000}).toBeGreaterThan(20);
    before=await evidence(page);

    // The same deliberate edge changes mode and must remain queued for the new card.
    await page.keyboard.press('j');
    await expect(page.locator('#gym-watch')).toHaveAttribute('aria-pressed','false');
    await expect(page.locator('#gym-try')).toHaveAttribute('aria-pressed','true');
    await expect.poll(async()=>(await evidence(page)).visual.rows.filter(row=>
      row.act==='punch'&&row.status==='started'&&row.frames>=2&&row.motion>=.08).length,
    {timeout:60000}).toBe(1);
    const fresh=await evidence(page);
    expect(fresh.visual.rows).toHaveLength(1);
    expect(Number.isSafeInteger(fresh.visual.rows[0].pressId)).toBe(true);
    expect(fresh.visual.rows[0].pressId).toBeGreaterThan(0);
    expect(fresh.visual.invalid).toBe(0);
    expect(fresh.gameplay.startedCount).toBe(1);
    expect(fresh.gameplay.receiptTotals[0].missing).toBe(0);
    expect(fresh.gameplay.invalid,JSON.stringify(fresh.gameplay.issues)).toBe(0);
    expect(fresh.gameplay.faults).toEqual([]);
    expect(fresh.gameplay.liveness.channels.authority.samples).toBeGreaterThan(0);
    expect(errors).toEqual([]);
    expect(faults).toEqual([]);
  }finally{
    const latest=await evidence(page).catch(()=>null);
    await info.attach('gym-watch-to-practice',{
      body:JSON.stringify({before,latest,errors,faults},null,2),
      contentType:'application/json',
    });
  }
});
