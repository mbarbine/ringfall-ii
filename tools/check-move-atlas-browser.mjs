// tools/check-move-atlas-browser.mjs
import {chromium} from '@playwright/test';
import {pathToFileURL} from 'node:url';
import {dirname,resolve} from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';

const html=resolve(process.argv[2]??'test-results/move-atlas/FRWF2-Move-Atlas.html');
const report=resolve(process.argv[3]??'test-results/move-atlas/canvas-results.json');
const executablePath=process.env.FRWF_CHROMIUM||undefined;
const browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage();
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(html).href+'?combat=1');
 const result=await page.evaluate(()=>{
  const canvas=document.getElementById('ring'),strip=document.getElementById('strip');
  // An offline audit has no camera occlusion or mesh shading. Keep these
  // cheap canvas checks separate from the actual game browser fixtures.
  canvas.width=320;canvas.height=180;strip.width=400;strip.height=100;
  const ctx=canvas.getContext('2d',{willReadFrequently:true}), select=document.getElementById('view');
  return [...document.querySelectorAll('#list button')].map(button=>{
   button.click();
   const id=document.getElementById('meta').textContent.split(' · ')[0];
   const views={};
   for(const view of ['front','side','rear','top']) {
    select.value=view;select.dispatchEvent(new Event('input'));
    let teal=0,gold=0;
    if(!canvas.hidden){
     const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
     for(let i=0;i<pixels.length;i+=4){
      const [r,g,b]=[pixels[i],pixels[i+1],pixels[i+2]];
      if(pixels[i+3]<128)continue;
      if(r<111&&g>132&&b>98&&g-r>42)teal++;
      if(r>145&&g>73&&g<202&&r-b>60)gold++;
     }
    }
    views[view]={teal,gold};
   }
   return {id,views,poseVisible:Object.values(views).every(v=>v.teal+v.gold>0),
    bothVisible:Object.values(views).every(v=>v.teal>0&&v.gold>0)};
  });
 });
 await mkdir(dirname(report),{recursive:true});
 await writeFile(report,JSON.stringify({scope:'Offline two-rig pose diagrams, not gameplay rendering',errors,result},null,2)+'\n');
 const missing=result.filter(x=>!x.poseVisible);
 console.log(JSON.stringify({rows:result.length,views:result.length*4,nonblank:result.length-missing.length,bothVisible:result.filter(x=>x.bothVisible).length,missing:missing.map(x=>x.id),errors}));
 if(!result.length||missing.length||errors.length)process.exitCode=1;
}finally{await browser.close();}
