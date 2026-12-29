// Matched silent scripted evidence from the actual viewer. Draw every
// 60 Hz tick. Cinematic repeats use the game's existing highlight timebase.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {serve} from '../../tools/dockyard/serve.mjs';
import {simulate} from '../../tools/dockyard/episode.js';
import {highlightFrame} from '../../src/highlight-desk.js';
import {launch,silentClip} from './media.mjs';

const [dest]=process.argv.slice(2);
if(!dest)throw Error('Supply a fresh output directory.');
const out=resolve(dest),width=1440,height=810,fps=60;
await mkdir(out,{mode:0o700});
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const revision=git('rev-parse','HEAD');
const dirty=git('status','--porcelain','--','src','tools/dockyard','tests/dockyard','public/characters');
const server=serve(0),errors=[];
let browser;
try{
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await launch();
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'no-preference'});
  page.on('request',r=>{if(!r.url().startsWith(origin+'/')&&!r.url().startsWith('blob:'))errors.push(r.url());});
  page.on('pageerror',e=>{errors.push(e.message);console.error('Render error',e.message);});
  page.on('console',m=>{if(m.type()==='error'||/WEBGL|context lost/i.test(m.text()))
    console.warn(m.text().slice(0,250));});
  await page.goto(origin);
  const ready=async ()=>{
    await page.waitForFunction(()=>document.querySelector('#loading').hidden||
      document.querySelector('#loading').textContent.startsWith('Review failed'),null,{timeout:120000});
    if(await page.isVisible('#loading'))throw Error(await page.innerText('#loading'));
  };
  await ready();
  // Only change the stage dimensions. Capture the unchanged WebGL output.
  await page.addStyleTag({content:'#stage{width:100vw;height:100vh;position:fixed;top:0;left:0;z-index:8}'});
  await page.waitForFunction(([w,h])=>{
    const c=document.getElementById('ring');return c.width===w&&c.height===h;
  },[width,height]);
  const receipt={schema:'frwf2.dockyard.silent-review.v1',revision,dirty:!!dirty,node:process.version,
    browser:browser.version(),basis:'scripted transfer, no recorded performer, audio or live inputs',clips:[]};
  const control=async id=>{await page.locator('#'+id).evaluate(el=>el.click());await ready();};
  const change=async (id,value)=>{
    await page.locator('#'+id).evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('change'));},String(value));await ready();
  };
  for(const seat of [0,1]){
    if(seat){await control('slam');await change('seat',1);}
    for(const reversal of [false,true]){
      if(reversal)await control('reverse');
      const ep=simulate({seat,reversal});
      assert.equal(await page.locator('#seek').getAttribute('max'),String(ep.frames.length-1));
      const tape=ep.frames.map(r=>r.commands);
      const commands=createHash('sha256').update(JSON.stringify(tape)).digest('hex');
      for(const mode of ['normal','cinema']){
        const name=(reversal?'reversal':'slam')+'-'+seat+'-'+mode+'.mp4';
        const cinematic=mode==='cinema',frames=[];
        const result=await silentClip(join(out,name),fps,async send=>{
          let clock=0;
          for(const [t,row] of ep.frames.entries()){
            const angle=!cinematic?(seat?'reverse':'ringside'):'cinema';
            const rate=highlightFrame(ep.clip,t,cinematic)?.rate??1;
            const image=await page.evaluate(({t,angle,rate,phase})=>{
              const $=id=>document.getElementById(id);
              if(!$('source').hidden||$('variant').value!=='native'||$('loading').hidden===false||
                 $('reduced').checked)throw Error('Unexpected capture state');
              $('angle').value=angle;
              $('seek').value=t;$('seek').dispatchEvent(new Event('input'));
              if($('frame').textContent!=='T '+t||$('phase').textContent!==phase||
                 !$('stamp').textContent.endsWith(rate.toFixed(2)+'×'))throw Error('Timeline divergence');
              if($('ring').getContext('webgl2').isContextLost())throw Error('Lost WebGL context');
              return $('ring').toDataURL('image/jpeg',.97).split(',')[1];
            },{t,angle,rate,phase:row.phase});
            assert.ok(image.length>30000,'Missing image at tick '+t);
            clock+=1/rate;
            const before=frames.length;
            while(frames.length<Math.round(clock)){
              frames.push({tick:t,angle,rate});await send(image);
            }
            assert.ok(frames.length>before);
          }
        });
        assert.deepEqual([result.width,result.height],[width,height]);
        assert.equal(result.frames,frames.length);
        if(!cinematic)assert.equal(result.frames,ep.frames.length);
        receipt.clips.push({name,seat,reversal,mode,...result,commands,marks:ep.marks,ready:ep.ready,output:frames});
        console.log(name,result.frames,result.sha256);
      }
    }
  }
  assert.deepEqual(errors,[]);
  assert.equal(git('rev-parse','HEAD'),revision);
  await writeFile(join(out,'film.json'),JSON.stringify(receipt)+'\n',{mode:0o600,flag:'wx'});
}finally{await browser?.close();server.close();}
