import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/rear.spec.js
import {test,expect} from '@playwright/test';
import {writeFile} from 'node:fs/promises';

test('Keyboard rear switch releases into a bridging German',async({page},info)=>{
 test.setTimeout(180000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await openDeskSection(page,"custom-match");
 await page.locator('[data-mode=training]').click();
 await page.locator('#controls').click();
 await page.locator('#graphics').selectOption('performance');
 await page.locator('#close-help').click();
 await page.locator('#drill').selectOption('switch');
 await page.locator('#player').selectOption('chad');
 const capture=process.env.FRWF_CAPTURE_REAR==='1';
 if(capture)await page.evaluate(async()=>{
  const {Arena}=await import('/src/arena.js');
  const draw=Arena.prototype.draw,frames=[];
  Arena.prototype.draw=function(m,...rest){
   const result=draw.call(this,m,...rest);
   const p=m?.players?.[0],q=m?.players?.[1];
   const link=p?.mode==='grip'?(p.rear?2:1):p?.mode==='throw'?3:0;
   if(!link||this.spectator||frames.at(-1)?.tick===m.tick)return result;
   const phase=link===3?['lift','bridge','release'][Math.min(2,Math.floor(3*p.age/p.duration))]:link===2?'switch':'tie';
   if(frames.filter(f=>f.link===link&&f.phase===phase).length>=3)return result;
   const canvas=document.createElement('canvas');
   canvas.width=480;canvas.height=270;
   canvas.getContext('2d').drawImage(this.canvas,0,0,480,270);
   frames.push({tick:m.tick,move:p.action,link,phase,owner:p.mode,receiver:q.mode,
    src:canvas.toDataURL('image/jpeg',.86)});
   return result;
  };
  window.readRearFrames=()=>frames;
 });
 await page.locator('#start').click();
 await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
 await expect(page.locator('#range')).toContainText('m',{timeout:20000});
 const coach=page.locator('#coach');
 await page.evaluate(()=>{
  const root=document.querySelector('#game'),buttons=root.querySelector('.buttons'),pairs=window.rearControlGroups=[];
  new MutationObserver(()=>{
   if(root.dataset.pair)pairs.push([root.dataset.pair,buttons.getAttribute('aria-label')]);
  }).observe(root,{attributes:true,attributeFilter:['data-pair']});
 });
 await page.keyboard.press('l');
 await expect(coach).toContainText('Dodge to switch',{timeout:20000});
 await page.keyboard.press('q');
 await expect(coach).toContainText('bridging suplex',{timeout:20000});
 await page.keyboard.press('y');
 await expect(page.locator('#overlay-title')).toHaveText('Drill complete',{timeout:60000});
 const labels=await page.evaluate(()=>window.rearControlGroups);
 expect(labels).toContainEqual(['grip','Grapple actions']);
 expect(labels).toContainEqual(['throw','Throw actions']);
 expect(errors).toEqual([]);
 if(capture){
  const frames=await page.evaluate(()=>window.readRearFrames());
  await writeFile(info.outputPath('rear.json'),JSON.stringify(frames));
  expect([...new Set(frames.map(f=>f.link))]).toEqual([1,2,3]);
  expect(frames.some(f=>f.move==='german_suplex'&&f.receiver==='thrown')).toBe(true);
  expect(frames.every(f=>f.src.length>5000)).toBe(true);
 }
});
