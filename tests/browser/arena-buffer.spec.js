import {test,expect} from '@playwright/test';

test.use({viewport:{width:1280,height:800},deviceScaleFactor:1,reducedMotion:'no-preference',
  trace:{mode:'retain-on-failure',screenshots:false,snapshots:false}});

test('a paused caption choice preserves the live Cinema buffer and a resize writes one size',async({page},info)=>{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/?mode=training&drill=ten&cam=live&gameplayEvidence=1');
  await page.locator('#controls').click();
  await page.locator('#graphics').selectOption('cinema');
  await page.locator('#motion-reduced').uncheck();
  await page.locator('#entrances').uncheck();
  await page.locator('#close-help').click();
  await page.locator('#player').selectOption('chad');
  await page.locator('#opponent').selectOption('dale');
  await page.locator('#venue').selectOption('dome');
  await page.evaluate(()=>{
    const writes=window.bufferWrites=[];
    const observer=new MutationObserver(records=>{
      for(const record of records)writes.push([record.attributeName,record.oldValue]);
    });
    observer.observe(document.querySelector('#arena'),{attributes:true,
      attributeFilter:['width','height'],attributeOldValue:true});
  });
  const read=()=>page.evaluate(()=>{
    const view=window.frwfArenaEvidence(),surface=document.querySelector('#arena');
    return {writes:window.bufferWrites.splice(0),width:surface.width,height:surface.height,
      tick:view.authorityTick,frames:view.render.frame,calls:view.render.calls,
      ratio:view.render.pixelRatio,quality:view.effectiveQuality,lost:surface.getContext('webgl2').isContextLost()};
  });
  await page.locator('#start').click();
  await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
  await page.waitForFunction(()=>window.frwfArenaEvidence?.()?.authorityTick>10,null,{timeout:30000});
  await page.getByRole('button',{name:'Pause or leave match',exact:true}).click();
  await expect(page.locator('#overlay-title')).toHaveText('Paused');
  await page.locator('#overlay-actions').getByRole('button',{name:'Controls',exact:true}).click();
  const opening=await read();
  const caption=page.locator('#captions'),before=await caption.isChecked();
  await caption.setChecked(!before);
  await caption.setChecked(before);
  const settings=await read();
  await page.locator('#close-help').click();
  await page.locator('#overlay-actions').getByRole('button',{name:'Resume',exact:true}).click();
  await page.setViewportSize({width:1080,height:720});
  await page.waitForFunction(tick=>window.frwfArenaEvidence()?.authorityTick>tick+8&&
    document.querySelector('#arena').width===1350,settings.tick,{timeout:30000});
  const rotated=await read();
  await info.attach('arena-buffer-writes',{contentType:'application/json',
    body:JSON.stringify({opening,settings,rotated,errors})});
  for(const record of [opening,settings,rotated]){
    expect(record).toMatchObject({quality:'cinema',ratio:1.25,lost:false});
    expect(record.calls).toBeGreaterThan(0);
  }
  expect(opening).toMatchObject({width:1600,height:1000});
  expect(settings).toMatchObject({width:1600,height:1000,tick:opening.tick,writes:[]});
  expect(rotated).toMatchObject({width:1350,height:900,writes:[['width','1600'],['height','1000']]});
  expect(rotated.frames).toBeGreaterThan(opening.frames);
  expect(errors).toEqual([]);
});
