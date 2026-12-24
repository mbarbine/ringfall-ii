import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/prone-pad.spec.js
import {test,expect} from '@playwright/test';

test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true});

test('a fallen player gets recovery then a single timed roll and block on the phone pad',async({page},info)=>{
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/?gameplayEvidence=1');
 await page.locator('#controls').click();
 await page.locator('#graphics').selectOption('performance');
 await page.locator('#entrances').uncheck();
 await page.locator('#close-help').click();

 // A slow renderer can cross a whole defense window during a screenshot.
 // Observe every painted control set without advancing the simulation.
 await page.evaluate(()=>{
   const game=document.querySelector('#game');
   const visible=el=>el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden';
   const history=window.floorHistory=[];
   new MutationObserver(()=>{
     if(!game.hasAttribute('data-floor'))return;
     const buttons=[...game.querySelectorAll('.touch button')].filter(visible);
     const names=buttons.map(b=>b.textContent.trim());
     const coach=document.querySelector('#coach').textContent.trim();
     if(history.at(-1)?.names.join('|')===names.join('|')&&history.at(-1)?.coach===coach)return;
     history.push({names,coach,labels:buttons.map(b=>b.getAttribute('aria-label')??b.textContent.trim())});
   }).observe(game,{subtree:true,childList:true,attributes:true,
     attributeFilter:['data-floor','data-resting','hidden','data-floor-alias']});
 });
 await openDeskSection(page,"practice");
 await page.locator('#mat-defense-clinic').click();
 await page.waitForFunction(()=>window.floorHistory.some(r=>r.names.includes('Roll away')),null,{timeout:85000});
 await page.screenshot({path:info.outputPath('defend.png')});
 await page.waitForFunction(()=>window.floorHistory.some(r=>r.names.length===1&&r.names[0]==='Block'),null,{timeout:30000});
 await page.waitForFunction(()=>window.floorHistory.some(r=>r.names.length===0&&r.coach.includes('Impact committed')),null,{timeout:30000});
 await expect(page.locator('#gym-line')).toContainText('Goal 1/3 · Evade a drop.');
 await expect(page.locator('#gym-line')).not.toContainText('Tap Roll away');
 const rows=await page.evaluate(()=>window.floorHistory);
 await info.attach('defender-controls',{body:JSON.stringify(rows),contentType:'application/json'});
 expect(rows.some(r=>r.names.includes('Get up')&&r.names.includes('Roll + rise'))).toBe(true);
 expect(rows.some(r=>r.names.includes('Roll away')&&r.names.includes('Block'))).toBe(true);
 expect(rows.some(r=>r.names.includes('Roll away')&&r.coach.includes('Tap Roll away now'))).toBe(true);
 expect(rows.some(r=>r.names.length===1&&r.names[0]==='Block'&&r.coach.includes('Too late to roll clear'))).toBe(true);
 expect(rows.some(r=>r.names.length===0&&r.coach.includes('Impact committed'))).toBe(true);
 for(const {names,labels} of rows){
   expect(names.filter(n=>n.startsWith('Roll')).length).toBeLessThanOrEqual(1);
   for(const word of [...names,...labels])
     expect(word).not.toMatch(/^(Jump|Fly|Kung kick|Headbutt|Slam|Smack|Drag|Action|More|Grab|Punch|Kick)( ·|$)/);
 }
 expect(errors).toEqual([]);
});
