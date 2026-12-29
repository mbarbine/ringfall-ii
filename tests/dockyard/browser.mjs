// Run against temporary synthetic footage, never user media.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm,mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {chromium} from '@playwright/test';
import {serve} from '../../tools/dockyard/serve.mjs';

const folder=await mkdtemp(join(tmpdir(),'frwf-review-'));
const out=process.env.FRWF_DOCKYARD_SCREENSHOTS??'test-results/dockyard-browser';
const takes=process.env.FRWF_DOCKYARD_TAKES;
const packages=process.env.FRWF_DOCKYARD_PACKAGES;
assert.equal(Boolean(takes),Boolean(packages));
let browser,server;
try{
  await mkdir(out,{recursive:true});
  const pin=process.env.FRWF2_NATIVE_SOURCE_MANIFEST;
  execFileSync(process.env.PYTHON??'python3',['-B','-c',`
import sys,json,pathlib
sys.path.insert(0,'tests/dockyard')
from test_packet import fixture
d=pathlib.Path(sys.argv[1])
pin=pathlib.Path(sys.argv[2]) if sys.argv[2] else None
sample=fixture(d,pin)
(d/'packet.json').write_text(json.dumps(sample))
from test_intake import sample_spec,intake,pipeline
out=pipeline.new_folder(d/'images',[])
intake.measure(out,d/'bars.mp4',sample_spec(d/'bars.mp4',sample['expires_at']),
               pipeline.write,pipeline.git('rev-parse','HEAD'))
`,folder,pin??''],{stdio:'inherit'});
  const packet=JSON.parse(await readFile(join(folder,'packet.json'),'utf8'));
  server=serve(0);
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({...(process.env.FRWF_CHROMIUM?{executablePath:process.env.FRWF_CHROMIUM}:{}),
    args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  if(pin){
    const summary=JSON.parse(await readFile(join(folder,'job/comparison/comparison-summary.json'),'utf8'));
    assert.equal(summary.binding.source_action_equivalence,false);
    assert.equal(summary.inputs.candidate_sha256,packet.candidate_sha256);
    assert.equal(summary.coverage.supplied_3d_fraction,0);
    const sourcePage=await browser.newPage();
    const errors=[];
    sourcePage.on('pageerror',e=>errors.push(e.message));
    await sourcePage.goto(pathToFileURL(join(folder,'job/review/FRWF2-Motion-Lab-v2.html')).href);
    await sourcePage.waitForFunction(()=>document.querySelector('#source').readyState>=2);
    await sourcePage.locator('#timeline').evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('input'));},packet.anchor);
    await sourcePage.waitForFunction(t=>{
      const v=document.querySelector('#source');
      return !v.seeking && v.readyState>=2 && Math.abs(v.currentTime-t)<.002;
    },packet.frames[packet.anchor].time);
    await sourcePage.click('#play');
    await sourcePage.waitForFunction(t=>document.querySelector('#source').currentTime>t+.1,packet.frames[packet.anchor].time);
    assert.deepEqual(errors,[]);
    await sourcePage.close();
    console.log('Verified synthetic five-stage job, separate native comparison and v2 embedded source seek/play.');
  }
  // Independently check the existing AI Training standalone renderer on the
  // exact native source before testing Dockyard's alternate game clock.
  if(packages)for(const event of ['slam','reversal']){
    const root=packages+'-'+event,header=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
    if(!header.upstream?.native?.included)continue;
    const packet=JSON.parse(await readFile(join(root,'reference.json'),'utf8'));
    assert.equal(header.upstream.native.motion_sha256,packet.nativeSource.motion_sha256);
    const native=await browser.newPage({viewport:{width:1344,height:880}});
    const failures=[];
    native.on('pageerror',e=>failures.push(e.message));
    native.on('request',r=>{if(/^https?:/i.test(r.url()))failures.push(r.url());});
    await native.goto(pathToFileURL(join(root,'source-native/native-review/native-review.html')).href);
    await native.waitForFunction(()=>document.querySelector('#status').textContent.includes('Native geometry ready'));
    await native.check('#skeleton');await native.check('#proxy');
    await native.locator('#scrub').evaluate((el,k)=>{el.value=String(k);el.dispatchEvent(new Event('input'));},packet.anchor);
    await native.waitForFunction(n=>document.querySelector('#frame').textContent.startsWith((n+1)+' /'),packet.anchor);
    assert.match(await native.innerText('#origin'),/Source frame/);
    await native.screenshot({path:join(out,event+'-source-native.png')});
    await native.click('#play');
    await native.waitForFunction(n=>Number(document.querySelector('#scrub').value)>n+2,packet.anchor);
    await native.click('#play');await native.click('#entry');
    await native.waitForFunction(()=>Number(document.querySelector('#scrub').value)===0);
    assert.match(await native.innerText('#origin'),/Generated interval/);
    assert.deepEqual(failures,[]);
    await native.close();
    console.log('Verified existing native source WebGL, proxy, skeleton and origin seek for '+event);
  }
  const page=await browser.newPage({viewport:{width:1440,height:960}});
  const errors=[];
  page.on('request',r=>{if(!r.url().startsWith(origin+'/')&&!r.url().startsWith('blob:'))errors.push(r.url());});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto(origin);
  const ready=()=>page.waitForSelector('#loading',{state:'hidden',timeout:60000});
  await ready();
  const capture=name=>page.screenshot({path:join(out,name+'.png')});
  const tick=async t=>page.locator('#seek').evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('input'));},t);
  const angle=x=>page.selectOption('#angle',x);
  const canvas=()=>page.locator('#ring').evaluate(el=>{
    const c=document.createElement('canvas');c.width=el.width;c.height=el.height;
    const ctx=c.getContext('2d');ctx.drawImage(el,0,0);
    const pix=ctx.getImageData(0,0,c.width,c.height).data;
    let bright=0;
    for(let i=0;i<pix.length;i+=4)if(pix[i]>60)bright++;
    if(bright<pix.length/400)throw Error('Blank fitted canvas');
    const previous=el.baseline;el.baseline=pix;
    if(!previous)return;
    let diff=0,max=0,count=0;
    pix.forEach((x,i)=>{const d=Math.abs(x-previous[i]);diff+=d;max=Math.max(max,d);if(d>4)count++;});
    return {mean:diff/pix.length,max,above4:count/pix.length};
  });
  const decoded=()=>page.waitForFunction(()=>{const v=document.querySelector('video');return v.readyState>=2&&!v.seeking;});
  assert.equal(await page.inputValue('#variant'),'native');
  await page.selectOption('#variant','raw');
  assert.match(await page.innerText('#trackLabel'),/GUIDE ONLY/);
  await page.selectOption('#variant','native');
  assert.match(await page.innerText('#donor'),/scripted control/);
  assert.equal(await page.isVisible('#source'),false);
  for(const file of ['.git/config','tools/dockyard/three-r188.json','tools/dockyard/review.mjs','tools/dockyard/reference.json','test-results/dockyard-browser/lift.png']){
    assert.equal((await page.request.get(origin+'/'+file)).status(),404);
  }
  await capture('lift');
  await tick(65);await angle('hands');await page.check('#contact');await capture('carry');
  assert.match(await page.innerText('#meshInfo'),/carry/);
  await tick(37);assert.match(await page.innerText('#meshInfo'),/mesh crossing/);
  await capture('tie-locked');
  await page.selectOption('#variant','surface');await ready();
  assert.match(await page.innerText('#trackLabel'),/SKIN STUDY/);
  assert.match(await page.innerText('#note'),/Wrist offsets/);
  assert.doesNotMatch(await page.innerText('#meshInfo'),/mesh crossing/);
  await capture('tie-surface');await tick(65);await capture('carry-surface');
  assert.doesNotMatch(await page.innerText('#meshInfo'),/mesh crossing/);
  await page.selectOption('#variant','native');
  assert.match(await page.innerText('#meshInfo'),/mesh crossing/);
  await page.uncheck('#contact');
  await tick(230);await angle('boots');await page.check('#support');await capture('rise-boot');
  await angle('reverse');await capture('recovery');
  await page.uncheck('#support');await angle('ringside');
  await page.click('#toggle');assert.equal(await page.inputValue('#variant'),'engine');
  await page.click('#toggle');assert.equal(await page.inputValue('#variant'),'native');
  await tick(68);await canvas();await tick(249);await tick(68);
  const fittedDrift=await canvas();
  console.log('Native seek pixel delta',fittedDrift);
  assert.ok(fittedDrift.mean<.05&&fittedDrift.above4<.001,'native seek drift');
  await tick(54);await page.selectOption('#variant','engine');await capture('original');
  await page.selectOption('#variant','corrected');await capture('corrected');
  await canvas();await tick(200);await tick(54);
  const drift=await canvas();console.log('Seek pixel delta',drift);await capture('rewind');
  await page.selectOption('#variant','native');await angle('face');await tick(11);await capture('face');
  await page.selectOption('#variant','engine');await capture('face-original');
  await page.selectOption('#variant','native');
  await tick(12);await capture('face-next');await canvas();
  await tick(145);await tick(12);
  const faceDrift=await canvas();
  console.log('Portrait seek pixel delta',faceDrift);
  assert.ok(faceDrift.mean<.05&&faceDrift.above4<.001);
  await page.locator('details').filter({has:page.locator('#actor')}).locator('summary').click();
  await page.selectOption('#actor','1');await capture('face-dale');
  await page.selectOption('#actor','0');
  await page.locator('details').filter({has:page.locator('#actor')}).locator('summary').click();
  await angle('cinema');await tick(95);await capture('impact');
  assert.match(await page.innerText('#stamp'),/0.44/);
  await page.check('#reduced');assert.match(await page.innerText('#stamp'),/1.00/);
  await page.uncheck('#reduced');
  await page.click('#openSource');
  await page.setInputFiles('#videoFile',join(folder,'bars.mp4'));
  await page.setInputFiles('#packet',join(folder,'packet.json'));
  await page.check('#authorized');
  await page.click('button[type=submit]');
  await page.waitForSelector('#source',{state:'visible'});
  await decoded();
  const current=()=>page.locator('video').evaluate(el=>el.currentTime);
  assert.ok(Math.abs(await current()-packet.frames[packet.anchor].time)<.002);
  await capture('overlay');
  await page.selectOption('#layout','split');await tick(65);await decoded();
  assert.ok(Math.abs(await current()-packet.frames[packet.anchor-30].time)<.002);
  await capture('split');
  await page.click('#clear');assert.equal(await page.locator('video').getAttribute('src'),null);
  // Same file, intentionally no motion annotations. A bookmark is allowed
  // to change the displayed frame only. It must never expose joint tools.
  await tick(95);
  const initial=await page.innerText('#trackLabel');
  await page.click('#openSource');
  await page.setInputFiles('#videoFile',join(folder,'bars.mp4'));
  await page.setInputFiles('#packet',join(folder,'images/intake.json'));
  await page.check('#authorized');
  await page.click('button[type=submit]');
  await page.waitForSelector('#source',{state:'visible'});
  await decoded();
  assert.equal(await page.inputValue('#layout'),'split');
  assert.equal(await page.isVisible('#annotations'),false);
  assert.ok(await page.isDisabled('#guided'));
  assert.ok(Math.abs(await current()-.9)<.002);
  await page.selectOption('#window','second');await decoded();
  assert.ok(Math.abs(await current()-88/30)<.002);
  assert.match(await page.innerText('#status'),/Timing only .*frame 88 .*No pose link/);
  assert.equal(await page.innerText('#trackLabel'),initial);
  await capture('image-only');
  await tick(0);assert.equal(await page.isVisible('#source'),false);
  await page.click('#clear');assert.equal(await page.locator('video').getAttribute('src'),null);
  assert.equal(await page.locator('#window option').count(),0);
  const nativeVideo=async (event,target)=>{
    if(!takes)return;
    const src=join(takes,event,'source.mp4'),json=packages+'-'+event+'/reference.json';
    const test=JSON.parse(await readFile(json,'utf8'));
    assert.equal(test.native.sourceKind,'synthetic');
    assert.equal(test.rights_ref,'synthetic-fitted-roster-control');
    assert.equal(test.event,event);
    await angle('ringside');await tick(target);
    await page.click('#openSource');
    await page.setInputFiles('#videoFile',join(folder,'bars.mp4'));
    await page.setInputFiles('#packet',json);
    await page.check('#authorized');await page.click('#attach');
    await page.waitForFunction(()=>document.querySelector('#error').textContent.length>0);
    assert.equal(await page.locator('video').getAttribute('src'),null);
    await page.setInputFiles('#videoFile',src);await page.click('#attach');
    await page.waitForSelector('#dialog',{state:'hidden',timeout:60000});
    await ready();await decoded();
    assert.equal(await page.inputValue('#variant'),'native');
    assert.match(await page.innerText('#donor'),/Synthetic video/);
    assert.equal(await page.isDisabled('#practice'),true);
    assert.match(await page.getAttribute('#practice','title'),/Remove the local reference/);
    assert.match(await page.innerText('#guideLabel'),/synthetic/);
    const check=async n=>{
      await tick(n);await decoded();
      const text=await page.innerText('#guideLabel');
      const ref=test.frames[Number(text.match(/Guide (\d+)/)[1])];
      assert.ok(Math.abs(await current()-ref.time)<.002);
      assert.equal(await page.locator('#source').getAttribute('data-pending'),'false');
      return ref;
    };
    assert.equal((await check(target)).index,test.anchor);
    if(event==='slam'){
      await page.selectOption('#variant','surface');await ready();
      assert.match(await page.innerText('#note'),/Wrist offsets/);
      assert.equal((await check(target)).index,test.anchor);
    }else assert.equal(await page.isDisabled('#skinStudy'),true);
    await page.selectOption('#variant','raw');
    assert.match(await page.innerText('#trackLabel'),/GUIDE ONLY.*VIDEO/);
    assert.equal((await check(target)).index,test.anchor);
    await page.selectOption('#variant','native');
    await page.check('#residuals');await page.selectOption('#layout','split');
    await capture(event+'-split');
    if(test.nativeSource){
      assert.match(await page.innerText('#donor'),/fitted FK/);
      await page.check('#annotate');
      await page.waitForSelector('#source[data-annotate=true]',{timeout:5000});
      const rect=await page.locator('#landmarks').boundingBox();
      await page.mouse.click(rect.x+rect.width/2,rect.y+rect.height/2);
      assert.match(await page.innerText('#noteState'),/1 edits/);
      await page.click('#withhold');await page.click('#undo');
      const [download]=await Promise.all([page.waitForEvent('download'),page.click('#saveNotes')]);
      const notes=JSON.parse(await readFile(await download.path(),'utf8'));
      assert.equal(notes.source_sha256,test.source_sha256);
      assert.equal(notes.training_eligible,false);
      assert.equal(notes.source_kind,'synthetic');
      assert.equal(notes.points.length,1);
      assert.equal(notes.points[0].source_frame,test.frames[test.anchor].source);
      assert.ok(notes.points[0].xy.every((v,i)=>Math.abs(v-test.size[i]/2)<2));
      await page.uncheck('#annotate');
    }
    await page.selectOption('#layout','overlay');
    const first=await check(7);await capture(event+'-overlay');
    await page.selectOption('#rate','.5');await page.click('#play');
    await page.waitForFunction(()=>Number(document.getElementById('seek').value)>20);
    await page.click('#play');await decoded();
    assert.ok(await current()>first.time);
    assert.equal((await check(7)).index,first.index);
    await page.selectOption('#rate','1');
    await tick(Number(await page.locator('#seek').getAttribute('max')));
    assert.equal(await page.isVisible('#source'),false);
    assert.match(await page.innerText('#status'),/fallback/);
    await page.click('#clear');assert.equal(await page.locator('video').getAttribute('src'),null);
    assert.match(await page.innerText('#donor'),/scripted control/);
    assert.equal(await page.inputValue('#videoFile'),'');
    assert.equal(await page.isEnabled('#practice'),true);
    console.log('Verified synthetic native guide, projection, play, backward seek, held tail and cleanup for '+event);
  };
  await nativeVideo('slam',95);
  await page.click('#reverse');await ready();
  assert.match(await page.innerText('#phase'),/Reversal/);
  await nativeVideo('reversal',34);
  await tick(80);await angle('hands');await page.check('#contact');
  assert.match(await page.innerText('#meshInfo'),/waist/);
  const comparison=page.locator('details').filter({has:page.locator('#compare')}).locator('summary');
  if(!await page.isVisible('#compare'))await comparison.click();
  assert.match(await page.innerText('#compare'),/Planted drift\s+0\.0 mm · 57\/57 ticks/);
  await angle('boots');await tick(53);await capture('waist-plant');
  await comparison.click();
  await tick(80);await angle('hands');
  await capture('waist');await page.uncheck('#contact');await tick(34);
  await angle('reverse');await page.check('#bones');await capture('reversal');
  await page.uncheck('#bones');await page.selectOption('#seat','1');await ready();
  await page.selectOption('#approach','0');await ready();await tick(95);await canvas();
  assert.match(await page.innerText('#phase'),/Both ready/);
  assert.match(await page.innerText('#note'),/Facing 3\.14 rad · fitted turn 0\.2[23] rad/);
  // Deliberately abandon a context, without calling restoreContext. The
  // viewer must recover the actual rendered pose, not just unlock controls.
  const forced=await page.locator('#ring').evaluate(el=>{
    const ext=el.getContext('webgl2').getExtension('WEBGL_lose_context');
    if(!ext)return false;
    ext.loseContext();return true;
  });
  assert.ok(forced,'This test requires WebGL context loss emulation');
  await page.waitForSelector('#loading',{state:'visible'});
  await ready();
  assert.equal(await page.inputValue('#seek'),'95');
  await canvas();
  console.log('Recovered fitted WebGL after forced loss with the same tick.');
  await page.setViewportSize({width:390,height:850});
  assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
  await capture('mobile');
  await tick(0);await page.click('#play');
  await page.waitForFunction(()=>Number(document.querySelector('#seek').value)>10);
  await page.click('#play');
  assert.deepEqual(errors,[]);
  assert.ok(drift.mean<.05 && drift.above4<.001,'seek drift');
  console.log('Passed fitted render, rewind, cinematic and reduced motion, local PTS overlay, split view, cleanup, reversal, seat change, mobile layout and playback.');
}finally{
  await browser?.close();server?.close();
  await rm(folder,{recursive:true,force:true});
}
