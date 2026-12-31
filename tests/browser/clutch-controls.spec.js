import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/clutch-controls.spec.js
import {test,expect} from '@playwright/test';

// Avoid driver snapshots between the green cue and the native pointer event.
test.use({trace:{mode:'on',screenshots:false,snapshots:false,sources:true,attachments:true}});
for(const [drill,phone] of [['iron',false],['clutch',true]]){
 test.describe(drill,()=>{
  test.use(phone?{viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{viewport:{width:1160,height:680}});
  test('a trapped wrestler sees only the escape, and the native press counts',async({page},info)=>{
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto('/?gameplayEvidence=1');
   await openDeskSection(page,"custom-match");
   await page.locator('[data-mode=training]').click();
   await page.locator('#drill').selectOption(drill);
   await page.locator('#controls').click();
   await page.locator('#graphics').selectOption('performance');
   await page.locator('#entrances').uncheck();
   await page.locator('#close-help').click();
   await page.locator('#start').click();
   await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
   const escape=page.locator('.touch').getByRole('button',{name:'Break hold',exact:true});
   await expect(escape).toBeVisible({timeout:25000});
   await expect(page.locator('.touch button:visible')).toHaveCount(1);
   await expect(page.locator('#game .buttons')).toHaveAccessibleName('Submission actions');
   await expect(page.locator('#meter-name')).toContainText(/Riverbend clutch/i);
   const box=await escape.boundingBox();
   const meter=await page.locator('#match-meter').boundingBox();
   expect(box.y).toBeGreaterThanOrEqual(meter.y+meter.height);
   expect(box.y+box.height).toBeLessThanOrEqual(page.viewportSize().height);
   await page.screenshot({path:info.outputPath(drill+'.png')});
   const x=box.x+box.width/2,y=box.y+box.height/2;
   if(!phone)await page.mouse.move(x,y);
   await page.evaluate(()=>{
     const note=document.querySelector('#pin-note');
     new MutationObserver(()=>{if(note.textContent==='Escape timed')window.timedEscape=true})
       .observe(note,{childList:true,subtree:true,characterData:true});
   });
   if(!phone)await page.waitForFunction(()=>document.querySelector('#game[data-clutch] .buttons [data-control=grapple]')?.disabled,null,{timeout:45000});
   // Catch the beginning of the green zone. A screenshot may finish late
   // in a window, and software WebGL can occupy multiple simulation ticks.
   await page.waitForFunction(phone=>{
     const button=document.querySelector('#game[data-clutch] .buttons [data-control=grapple]');
     return button&&!button.disabled&&(phone||parseFloat(document.querySelector('#needle').style.left)<63);
   },phone,{timeout:45000});
   if(phone)await page.touchscreen.tap(x,y);
   else {await page.mouse.down();await page.mouse.up();}
   if(phone)await expect(page.locator('#meter-name')).toContainText(/· [1-9]/,{timeout:15000});
   else await page.waitForFunction(()=>window.timedEscape,null,{timeout:15000});
   expect(errors).toEqual([]);
  });
 });
}
