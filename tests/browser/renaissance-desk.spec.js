import {test,expect} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {html} from '../../tools/renaissance/report.mjs';
import {gates} from '../../tools/renaissance/gates.mjs';
import {readStabilizationContract} from '../../tools/check-stabilization-batches.mjs';

test('evidence remains searchable offline at phone and desktop widths without loading a resource',async({page},info)=>{
  const inventory=readStabilizationContract().inventory.ids;
  const desk={revision:'0'.repeat(40),rules:39,three:'test',node:'test',qualified:0,inventory,
    stabilization:{completeMoves:0,acceptedBatches:0,passedStages:0},
    gates:gates.map(g=>({...g,status:'NOT STARTED',supplied:0,records:[]})),
    observations:[{group:'Pairing',subject:'chad / dale',gate:'R05',state:'Review hold',
      metrics:{'Study fixture':'</script><img src=x>',Action:'dockyard_powerslam'}}]};
  const path=info.outputPath('desk.html');
  await writeFile(path,html(desk));
  const network=[],errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(!r.url().startsWith('file:'))network.push(r.url());});
  await page.goto(pathToFileURL(path).href);
  await expect(page.locator('details')).toHaveCount(14);
  await page.locator('#group').selectOption('Move inventory');
  await expect(page.locator('#count')).toContainText('of 539');
  await page.locator('#next').click();await expect(page.locator('#count')).toContainText('41–80');
  await page.locator('#clear').click();
  await page.locator('#query').fill('dale dockyard');
  await expect(page.locator('details')).toHaveCount(1);
  await page.locator('summary').press('Enter');
  await expect(page.locator('dl')).toContainText('</script><img src=x>');
  await expect(page.locator('img')).toHaveCount(0);
  await page.locator('#state').selectOption('NOT STARTED');
  await expect(page.locator('#count')).toContainText('No matching');
  await page.locator('#clear').click();
  for(const width of [375,1280]){
    await page.setViewportSize({width,height:850});
    await page.locator('summary').first().press('Enter');
    expect(await page.evaluate(()=>document.body.scrollWidth<=innerWidth)).toEqual(true);
  }
  expect(network).toEqual([]);expect(errors).toEqual([]);
});
