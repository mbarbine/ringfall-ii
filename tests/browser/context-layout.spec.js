import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/context-layout.spec.js
import {test,expect} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {controlLayout} from './context-layout.mjs';

const visualSamples=new Set(['gym-390x844','gym-320x510','gym-more-844x390',
  'tag-320x510','tag-more-844x390','desktop-more-800x480']);

async function settings(page){
  await page.goto('/');
  await page.locator('#controls').click();
  await page.locator('#graphics').selectOption('performance');
  await page.locator('#entrances').uncheck();
  await page.locator('#close-help').click();
}
async function clearLayout(page,info,name){
  let geometry;
  try {
    await expect.poll(async()=>{
      geometry=await controlLayout(page);
      return geometry.issues;
    },{timeout:15000,message:name+' has clipped or overlapping controls'}).toEqual([]);
  } finally {
    if(geometry){
      const file=info.outputPath(name+'-geometry.json');
      await writeFile(file,JSON.stringify(geometry,null,2)+'\n');
      await info.attach(name+'-geometry',{path:file,contentType:'application/json'});
    }
  }
  if(process.env.FRWF_LAYOUT_CAPTURE==='1'&&visualSamples.has(name))
    await info.attach(name,{body:await page.screenshot({timeout:10000}),contentType:'image/png'});
}

test('Open Mat setup and live contextual moves remain reachable on narrow phones and after rotation',async({browser,baseURL},info)=>{
  const context=await browser.newContext({baseURL,hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
  try{
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await settings(page);
    await openDeskSection(page,"practice");
    await page.getByRole('button',{name:'Open Mat Practice',exact:true}).click();
    await expect(page.locator('#gym-choice')).toHaveValue('free-mount',{timeout:60000});
    await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
    for(const [width,height] of [[390,844],[320,510],[844,390],[1024,768]]){
      await page.setViewportSize({width,height});
      await expect(page.locator('#more-moves')).toHaveAttribute('aria-expanded','false');
      await expect(page.locator('#calls')).toBeVisible();
      await clearLayout(page,info,'gym-'+width+'x'+height);
      await page.locator('#more-moves').tap();
      await expect(page.locator('#moves-tray')).toBeVisible();
      await expect(page.locator('#calls')).toBeVisible();
      await clearLayout(page,info,'gym-more-'+width+'x'+height);
      await page.locator('#more-moves').tap();
    }
    expect(errors).toEqual([]);
  }finally{await context.close();}
});

test('four-fighter HUD leaves the contextual row and expanded controls clear',async({browser,baseURL},info)=>{
  const context=await browser.newContext({baseURL,hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
  try{
    const page=await context.newPage();
    await settings(page);
    await openDeskSection(page,"custom-match");
    await page.locator('[data-mode=tag]').click();
    await page.locator('#start').click();
    await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
    await expect(page.locator('.fighter-ui')).toHaveCount(4);
    for(const [width,height] of [[390,844],[320,510],[844,390]]){
      await page.setViewportSize({width,height});
      await clearLayout(page,info,'tag-'+width+'x'+height);
      await page.locator('#more-moves').tap();
      await clearLayout(page,info,'tag-more-'+width+'x'+height);
      await page.locator('#more-moves').tap();
    }
  }finally{await context.close();}
});

test('short desktop shows contextual moves with More closed and separates the expanded tray',async({page},info)=>{
  await settings(page);
  await openDeskSection(page,"custom-match");
  await page.locator('[data-mode=training]').click();
  await page.locator('#drill').selectOption('mat');
  await page.locator('#start').click();
  await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
  for(const [width,height] of [[960,540],[800,480]]){
    await page.setViewportSize({width,height});
    await expect(page.locator('#calls')).toBeVisible();
    await expect(page.locator('#more-moves')).toHaveAttribute('aria-expanded','false');
    await clearLayout(page,info,'desktop-'+width+'x'+height);
    await page.locator('#more-moves').click();
    await clearLayout(page,info,'desktop-more-'+width+'x'+height);
    await page.locator('#more-moves').click();
  }
});
