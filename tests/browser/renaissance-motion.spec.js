import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {decodeTake} from '../../tools/dockyard/take.js';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';

// Downloads are local inputs to the round trip. A qualification receipt can
// outlive the take. Never put the bytes, DOM snapshots or traces in that tree.
test.use({trace:'off',video:'off',screenshot:'off'});
const frameOptions=(info,file)=>({
  timeout:30000,
  ...(process.env.FRWF_REVIEW_SYNTHETIC_STILLS==='1'&&!process.env.GITHUB_ACTIONS?
    {path:info.outputPath(file)}:{}),
});
async function readDownload(file,limit){
  try{
    const parts=[];
    let total=0;
    for await(const part of await file.createReadStream()){
      total+=part.length;
      if(total>limit)throw Error('Sample download is larger than the calibration envelope.');
      parts.push(part);
    }
    if(!total)throw Error('Missing sample bytes.');
    return Buffer.concat(parts,total);
  }finally{await file.delete();}
}

test('local synthetic film → 3D → reviewed drill → original counter branch',async({page},info)=>{
  test.setTimeout(360000);
  const faults=[],unexpected=[];
  page.on('pageerror',e=>faults.push(e.message));
  page.on('request',r=>{
    if(!r.url().startsWith('blob:')&&!r.url().startsWith('data:')&&
       (r.method()!=='GET'||new URL(r.url()).origin!==new URL(page.url()==='about:blank'?r.url():page.url()).origin))
      unexpected.push(r.method());
  });
  await page.setViewportSize({width:1440,height:960});
  await page.goto('/motion-lab');
  await expect(page.locator('#practice')).toBeEnabled({timeout:120000});
  await expect(page.locator('#sampleTake')).toBeEnabled();
  await expect(page.locator('#sampleRigs')).toBeChecked();
  await page.locator('#sampleTake').click();
  await expect(page.locator('#takeReview:visible,#sampleError:not(:empty)')).toBeVisible({timeout:140000});
  expect(await page.locator('#sampleError').textContent()).toBe('');
  await expect(page.locator('#takeIdentity')).toContainText('Synthetic');
  await expect(page.locator('#takeDecision')).toContainText('Review the fit');
  await expect(page.locator('#practice')).toBeDisabled();
  const download=async(selector,limit)=>{
    const ready=page.waitForEvent('download');
    await page.locator(selector).click();
    return readDownload(await ready,limit);
  };
  const film=await download('#saveFilm',16*1024*1024),motion=await download('#saveMotion',200000);
  const source=createHash('sha256').update(film).digest('hex');
  const take=await decodeTake(motion,{source});
  expect(take.summary.confidence).toBeGreaterThan(.5);
  expect(take.header.scope).toBe('review-practice');
  expect(take.header.rightsRef).toBe('browser-rig-calibration');
  const seek=async t=>{
    await page.locator('#seek').evaluate((input,t)=>{input.value=t;input.dispatchEvent(new Event('input'));},t);
    await expect(page.locator('#source')).toHaveAttribute('data-pending','false');
    await expect(page.locator('#guideLabel')).toContainText('Source '+t+'.00');
  };
  await page.locator('#bones').check();
  await page.locator('#contact').check();
  await page.locator('#support').check();
  await page.locator('#residuals').check();
  await seek(65);
  await page.locator('#inspectGrips').click();
  await expect(page.locator('#samples [data-state]')).toHaveCount(8);
  await page.locator('#samples [data-step="2"]').click();
  await expect(page.locator('#frame')).toHaveText('T 65.5');
  await expect(page.locator('#sampleTitle')).toContainText('Interpolated');
  await expect(page.locator('#distance')).toContainText('Wrist');
  await expect(page.locator('#guideLabel')).toContainText('Source 65.00');
  await expect(page.locator('#seek')).toHaveValue('65');
  await expect(page.locator('#takeDecision')).toContainText('Review the fit');
  await page.locator('#angle').selectOption('hands');
  await page.screenshot(frameOptions(info,'hand-interval.png'));
  const owners=page.locator('#handOwner button'),initiator=await page.locator('#seat').inputValue();
  const inspect=async i=>{
    await expect(owners.nth(i)).toHaveAttribute('aria-pressed','true');
    const name=await owners.nth(i).innerText();
    await expect(page.locator('#sampleTitle')).toContainText(name+' · T 65½');
    await expect(page.locator('#samples [data-state]')).toHaveCount(8);
    await expect(page.locator('#samples [aria-pressed=true]')).toHaveAccessibleName(new RegExp('^'+name+', tick 65.5, left '));
    await expect(page.locator('#seek')).toHaveValue('65');
    await expect(page.locator('#seat')).toHaveValue(initiator);
    await expect(page.locator('#frame')).toHaveText('T 65.5');
    await expect(page.locator('#guideLabel')).toContainText('Source 65.00');
    return page.locator('#distance').innerText();
  };
  const first=await inspect(Number(initiator));
  await owners.nth(1-Number(initiator)).click();
  expect(await inspect(1-Number(initiator))).not.toBe(first);
  for(const width of [621,390,320]){
    await page.setViewportSize({width,height:844});
    const bounds=await page.evaluate(()=>{
      const box=id=>document.getElementById(id).getBoundingClientRect();
      const overlaps=(a,b)=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;
      const labels=['stamp','trackLabel','guideLabel'];
      return {width:document.documentElement.scrollWidth,
        collision:labels.some((id,i)=>labels.slice(i+1).some(other=>overlaps(box(id),box(other)))),
        together:box('backQuarter').top===box('nextQuarter').top};
    });
    expect(bounds).toEqual({width,collision:false,together:true});
    const targets=await owners.evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
    expect(targets[0].right).toBeLessThanOrEqual(targets[1].left);
    expect(targets.every(b=>b.height>=44&&b.width>=44)).toBe(true);
  }
  await owners.nth(Number(initiator)).click();
  expect(await inspect(Number(initiator))).toBe(first);
  await page.setViewportSize({width:1440,height:960});
  await page.locator('#nextQuarter').click();
  await page.locator('#nextQuarter').click();
  await expect(page.locator('#frame')).toHaveText('T 66');
  await expect(page.locator('#guideLabel')).toContainText('Source 66.00');
  await page.locator('#backQuarter').click();
  await expect(page.locator('#frame')).toHaveText('T 65.75');
  await page.locator('#landingStudy').check();
  await expect(page.locator('#interval')).toBeHidden();
  await expect(page.locator('#distance')).toBeEmpty();
  await expect(page.locator('#handOwner [aria-pressed=true]')).toHaveCount(0);
  await expect(page.locator('#landingInfo')).toContainText('substeps',{timeout:30000});
  await page.locator('#stage').screenshot(frameOptions(info,'landing-comparison.png'));
  await page.locator('#landingStudy').uncheck();
  await seek(70);
  const detail=await page.locator('#source video').evaluate(video=>{
    const c=document.createElement('canvas');
    c.width=video.videoWidth;c.height=video.videoHeight;
    const ctx=c.getContext('2d');ctx.drawImage(video,0,0);
    const p=ctx.getImageData(0,0,c.width,c.height).data;
    let count=0;
    // Non-tagged tonal variation across a scanline requires a visible
    // performance on the plate beyond the 30 coloured joint markers.
    for(let y=0;y<c.height;y++)for(let x=4;x<c.width-4;x++){
      const i=4*(y*c.width+x);
      if(Math.abs(p[i]-p[i+1])+Math.abs(p[i+1]-p[i+2])<10&&
        Math.abs(p[i]-p[y*c.width*4])>15)count++;
    }
    return count;
  });
  expect(detail).toBeGreaterThan(4000);
  for(const angle of ['ringside','reverse']){
    await page.locator('#angle').selectOption(angle);
    const {ep}=take,grip=ep.marks.find(m=>m.label==='Tie-up').tick;
    for(const t of [0,grip,ep.beat-25,ep.beat-8,ep.beat,ep.both-12]){
      await seek(t);
      await page.locator('#stage').screenshot(frameOptions(info,angle+'-'+t+'.png'));
    }
  }
  await page.locator('#reviewedTake').check();await page.locator('#acceptTake').click();
  await page.locator('#rejectTake').click();await expect(page.locator('#practice')).toBeDisabled();
  const decision=JSON.parse((await download('#saveDecision',8192)).toString('utf8'));
  expect(decision).toMatchObject({sha256:take.sha256,decision:'rejected',trainingApproved:false,canPublish:false});
  await page.locator('#clear').click();
  await page.locator('#openSource').click();
  await page.locator('#videoFile').setInputFiles({name:'original.webm',mimeType:'video/webm',buffer:film});
  const bytes=Buffer.from(motion);bytes[bytes.length-1]^=1;
  await page.locator('#packet').setInputFiles({name:'bad.frwm',mimeType:'application/octet-stream',buffer:bytes});
  await page.locator('#authorized').check();await page.locator('#attach').click();
  await expect(page.locator('#error')).toContainText('checksum');
  await page.locator('#packet').setInputFiles({name:'original.frwm',mimeType:'application/octet-stream',buffer:motion});
  await page.locator('#attach').click();
  await expect(page.locator('#takeReview')).toBeVisible({timeout:90000});
  await page.locator('#reviewedTake').check();await page.locator('#acceptTake').click();
  await page.locator('#inspectGrips').click();
  await page.locator('#nextQuarter').click();
  await page.locator('#practice').click();
  await expect(page.locator('#interval')).toBeHidden();
  await expect(page.locator('#distance')).toBeEmpty();
  await expect(page.locator('#drillDeck')).toHaveAttribute('data-state','armed');
  await expect(page.locator('#practiceSource')).toHaveAttribute('data-mode','take');
  await expect(page.locator('#source')).toBeHidden();
  await page.locator('#begin').click();
  await page.waitForFunction(()=>document.querySelector('#counter').dataset.tone==='go',null,{timeout:12000});
  await page.keyboard.press('g');
  await expect(page.locator('#drillDeck')).toHaveAttribute('data-state','replay',{timeout:45000});
  await expect(page.locator('#result')).toContainText('reversed');
  await expect(page.locator('#practiceSource')).toHaveAttribute('data-mode','original');
  await page.locator('#other').click();await page.locator('#toResult').click();
  await expect(page.locator('#practiceSource')).toHaveAttribute('data-mode','take');
  await page.screenshot(frameOptions(info,'counterfactual.png'));
  await page.locator('#practice').click();await page.locator('#clear').click();
  await expect(page.locator('#takeReview')).toBeHidden();
  await expect(page.locator('#practice')).toBeEnabled();
  expect(faults).toEqual([]);expect(unexpected).toEqual([]);
});

// Only the compiler's fresh in-house synthetic job may enter this path.
const staleFilm=process.env.FRWF_EXPECT_STALE_TAKE==='1';
if(process.env.FRWF_CALIBRATION_JOB)test(staleFilm?
  'offline MP4 from another revision stays review only':
  'offline MP4 and compiled take use the same fitted counter drill',async({page},info)=>{
  test.setTimeout(300000);
  const dir=process.env.FRWF_CALIBRATION_JOB;
  const film=join(dir,'calibration-0.mp4'),motion=join(dir,'take.frwm');
  const take=await decodeTake(await readFile(motion));
  const current=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
  expect(take.header.revision!==current,'Use a fresh job from this revision, or opt in to the stale-take test.').toBe(staleFilm);
  expect(take.header.source).toBe('engine-simulation');
  expect(take.header.rightsRef).toBe('fresh-engine-calibration');
  expect(take.header.views[0].sha256).toBe(createHash('sha256').update(await readFile(film)).digest('hex'));
  const faults=[];
  page.on('pageerror',e=>faults.push(e.message));
  await page.setViewportSize({width:1440,height:960});
  await page.goto('/motion-lab');
  await expect(page.locator('#practice')).toBeEnabled({timeout:120000});
  if(take.header.seat)await page.locator('#seat').selectOption('1');
  await expect(page.locator('#openSource')).toBeEnabled({timeout:120000});
  await page.locator('#openSource').click();
  await page.locator('#videoFile').setInputFiles(film);
  await page.locator('#packet').setInputFiles(motion);
  await page.locator('#authorized').check();await page.locator('#attach').click();
  await expect(page.locator('#takeReview:visible,#error:not(:empty)')).toBeVisible({timeout:90000});
  expect(await page.locator('#error').textContent()).toBe('');
  await expect(page.locator('#takeIdentity')).toContainText(take.sha256.slice(0,12));
  if(staleFilm){
    await expect(page.locator('#takeDecision')).toContainText('recompile for this build');
    for(const id of ['reviewedTake','acceptTake','practice'])
      await expect(page.locator('#'+id)).toBeDisabled();
    expect(faults).toEqual([]);
    return;
  }
  await expect(page.locator('#reviewedTake')).toBeEnabled();
  for(const angle of ['ringside','reverse']){
    await page.locator('#angle').selectOption(angle);
    for(const {tick} of take.ep.marks){
      await page.locator('#seek').evaluate((e,t)=>{e.value=t;e.dispatchEvent(new Event('input'));},tick);
      await expect(page.locator('#guideLabel')).toContainText('Source '+tick+'.00');
      await expect(page.locator('#source')).toHaveAttribute('data-pending','false');
      await page.locator('#stage').screenshot(frameOptions(info,'mp4-'+angle+'-'+tick+'.png'));
    }
  }
  await page.locator('#reviewedTake').check();await page.locator('#acceptTake').click();
  await page.locator('#practice').click();
  await expect(page.locator('#drillDeck')).toHaveAttribute('data-state','armed');
  await page.locator('#begin').click();
  await expect(page.locator('#drillDeck')).toHaveAttribute('data-state','replay',{timeout:45000});
  await page.locator('#toResult').click();
  await expect(page.locator('#practiceSource')).toHaveAttribute('data-mode','take');
  await page.screenshot(frameOptions(info,'mp4-practice.png'));
  await page.locator('#other').click();await page.locator('#toResult').click();
  await expect(page.locator('#practiceSource')).toHaveAttribute('data-mode','original');
  expect(faults).toEqual([]);
});
