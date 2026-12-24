import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/clinch.spec.js
import {test,expect} from '@playwright/test';
import {writeFile} from 'node:fs/promises';

test('Inside three accepts separate keyboard hits and a chain finish',async({page},info)=>{
 test.setTimeout(180000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await openDeskSection(page,"custom-match");
 await page.locator('[data-mode=training]').click();
 await page.locator('#controls').click();
 await page.locator('#graphics').selectOption('performance');
 await page.locator('#close-help').click();
 await page.locator('#drill').selectOption('inside');
 await page.locator('#player').selectOption('chad');
 const capture=process.env.FRWF_CAPTURE_CLINCH==='1';
 if(capture)await page.evaluate(async()=>{
  const {Arena}=await import('/src/arena.js');
  const draw=Arena.prototype.draw,frames=[];
  Arena.prototype.draw=function(m,...rest){
   const result=draw.call(this,m,...rest);
   const p=m?.players?.[0],q=m?.players?.[1],beat=p?.inside,link=beat?.chain??(p?.mode==='throw'?4:0);
   if(!link||this.spectator||frames.at(-1)?.tick===m.tick)return result;
   const phase=beat?.outcome??(link===4?'release':'start');
   if(frames.filter(f=>f.link===link&&f.phase===phase).length>=3)return result;
   const canvas=document.createElement('canvas');
   canvas.width=480;canvas.height=270;
   canvas.getContext('2d').drawImage(this.canvas,0,0,480,270);
   frames.push({tick:m.tick,move:beat?.id??p.action,link,phase,owner:p.mode,receiver:q.mode,
    src:canvas.toDataURL('image/jpeg',.86)});
   return result;
  };
  window.readClinchFrames=()=>frames;
 });
 await page.locator('#start').click();
 await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
 await expect(page.locator('#range')).toContainText('m',{timeout:20000});
 const coach=page.locator('#coach');
 await page.keyboard.press('l');
 await expect(coach).toContainText('Link three hits',{timeout:20000});
 for(const [key,cue] of [['j','Inside 1/3'],['k','Inside 2/3'],['j','chain finish']]){
  await page.keyboard.press(key);
  await expect(coach).toContainText(cue,{timeout:20000});
 }
 await page.keyboard.press('y');
 await expect(page.locator('#overlay-title')).toHaveText('Drill complete',{timeout:60000});
 expect(errors).toEqual([]);
 if(capture){
  const frames=await page.evaluate(()=>window.readClinchFrames());
  await writeFile(info.outputPath('inside.json'),JSON.stringify(frames));
  expect([...new Set(frames.map(f=>f.link))]).toEqual([1,2,3,4]);
  expect(frames.every(f=>f.src.length>5000)).toBe(true);
 }
});
