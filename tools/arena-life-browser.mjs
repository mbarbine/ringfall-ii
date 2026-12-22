// tools/arena-life-browser.mjs
// Start the dev server and browser in the same process namespace. The lab
// renders actual seeded CPU bouts; normal-input journeys are a separate test.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {chromium} from 'playwright';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

const root=path.resolve(process.env.FRWF_REVIEW_ROOT??'.');
const out=path.resolve(process.env.FRWF_REVIEW_OUT??'test-results/arena-life/rendered');
await fs.mkdir(out,{recursive:true});
const server=await createServer({root,server:{host:'127.0.0.1',port:4197,strictPort:true},logLevel:'error'});
await server.listen();
let browser,page;
const errors=[],assets=[];
try {
  browser=await chromium.launch({executablePath:process.env.FRWF_CHROMIUM??'/tmp/chromium',headless:true,
    args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader',
      '--disable-gpu-compositing','--num-raster-threads=2','--disable-dev-shm-usage']});
  page=await browser.newPage({viewport:{width:1100,height:700}});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)assets.push({url:r.url(),status:r.status()});});
  await page.goto('http://127.0.0.1:4197/tools/arena-life-lab.html');
  await page.waitForFunction(()=>window.reviewReady,null,{timeout:90000});
  const reports=[];
  const picks=JSON.parse(await fs.readFile(path.join(root,'test-results/arena-life/native-bouts.json'),'utf8'));
  const bookingFor=(venue,seed)=>{
    const bout=picks.find(b=>b.options.venue===venue&&b.options.seed===seed);
    assert.ok(bout,'Record the native booking before rendering: '+venue+'/'+seed);
    return bout;
  };
  const momentTick=(bout,kind)=>{
    const tick=kind==='result'?bout.tick:bout.picks[kind]?.t;
    assert.ok(Number.isFinite(tick),'The recorded booking has no '+kind+': '+bout.options.venue+'/'+bout.options.seed);
    return tick;
  };
  const plan=process.env.FRWF_REVIEW_POLISH==='1'?
    [{venue:'dome',seed:89,kind:'count',offset:30,views:['crowd','referee','board']},
      {venue:'dome',seed:89,kind:'count',offset:30,quality:'cinema',views:['crowd']},
      {venue:'dome',seed:89,kind:'count',offset:30,reduced:true,views:['crowd','referee']},
      {venue:'dome',seed:89,kind:'near-fall',offset:30,views:['wide','referee','board']},
      {venue:'dome',seed:89,kind:'result',offset:48,views:['wide','referee']}]:process.env.FRWF_REVIEW_CONFIRM==='1'?
    [{venue:'dome',seed:89,kind:'near-fall',offset:30,views:['board','reverse']},
      {venue:'dome',seed:89,kind:'count',offset:12,views:['reverse']}]:process.env.FRWF_REVIEW_BASELINE==='1'?
    [{venue:'dome',seed:89,kind:'near-fall',offset:30,views:['wide','referee','crowd','board']}]:
    [{venue:'dome',seed:89,kind:'near-fall',offset:30,views:['wide','referee','crowd','board']},
      {venue:'dome',seed:89,kind:'count',offset:12,views:['broadcast','referee']},
      {venue:'dome',seed:89,kind:'result',offset:48,views:['wide','referee']},
      {venue:'yard',seed:31,kind:'break',offset:25,views:['wide','crowd']},
      {venue:'turkey_dome',seed:29,kind:'reversal',offset:26,views:['wide']},
      {venue:'underground',seed:71,kind:'near-fall',offset:30,views:['wide']},
      {venue:'backstage',seed:103,kind:'near-fall',offset:30,views:['wide']},
      {venue:'dome',seed:89,kind:'near-fall',offset:30,reduced:true,views:['referee','crowd']},
      {venue:'dome',seed:89,kind:'near-fall',offset:30,quality:'cinema',views:['crowd','board']}];
  let previous='';
  for(const item of plan) {
    const booking=JSON.stringify({ids:['chad','dale'],venue:item.venue,seed:item.seed,reduced:!!item.reduced,quality:item.quality??'performance'});
    if(booking!==previous){await page.evaluate(o=>window.arenaLifeReview.load(o),JSON.parse(booking));previous=booking;}
    const bout=bookingFor(item.venue,item.seed);
    const tick=momentTick(bout,item.kind)+item.offset;
    for(const view of item.views) {
      const report=await page.evaluate(({tick,view})=>window.arenaLifeReview.seek(tick,view),{tick,view});
      assert.equal(report.authorityUnchanged,true,'Arena presentation mutated native match');
      const detached=await page.evaluate(()=>{
        const before=JSON.stringify(window.arenaLifeReview.report()),probe=window.arenaLifeReview.report();
        if(probe.events[0])probe.events[0].t=-1234;
        if(probe.result)probe.result.winner=-99;
        if(probe.board)probe.board.line='Probe only';
        if(probe.signs[0]?.cue)probe.signs[0].cue.line='Probe only';
        return JSON.stringify(window.arenaLifeReview.report())===before;
      });
      assert.equal(detached,true,'Review metadata retained a live nested reference');
      const name=[item.venue,item.seed,item.kind,view,item.reduced?'reduced':item.quality==='cinema'?'dense-motion':'compact-motion'].join('-');
      await page.screenshot({path:path.join(out,name+'.png'),timeout:30000});
      reports.push({...report,name,detached});
      console.log(name,report.tick,report.board?.cue?.kind??'legacy',report.official.call??'legacy');
    }
  }
  const films=[];
  if(process.env.FRWF_REVIEW_FILM==='1'){
    // Recenter the film on this source's observed shoulder-up. A later
    // simulation revision may move the same booking to a different tick.
    const startTick=Math.max(0,momentTick(bookingFor('dome',89),'near-fall')-60);
    for(const view of ['referee','crowd']){
      await page.evaluate(()=>window.arenaLifeReview.load({ids:['chad','dale'],venue:'dome',seed:89,quality:'performance'}));
      const folder=path.join(out,'film-'+view),frames=[];
      await fs.mkdir(folder,{recursive:true});
      for(let frame=0;frame<45;frame++){
        const state=await page.evaluate(({frame,view,startTick})=>frame===0?window.arenaLifeReview.seek(startTick,view):window.arenaLifeReview.advance(4,view),{frame,view,startTick});
        assert.equal(state.authorityUnchanged,true);
        await page.screenshot({path:path.join(folder,'frame-'+String(frame).padStart(3,'0')+'.png'),timeout:30000});
        frames.push(state);
      }
      const file='native-near-fall-'+view+'.mp4';
      await promisify(execFile)('ffmpeg',['-hide_banner','-loglevel','error','-y','-framerate','15','-i',path.join(folder,'frame-%03d.png'),
        '-c:v','libx264','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',path.join(out,file)]);
      films.push({file,view,fps:15,nativeTicksPerFrame:4,frames,description:'Silent actual renderer frames from a native CPU bout; 1× simulation time. Review camera.'});
      console.log('film',view,frames[0].tick,frames.at(-1).tick,'45 frames');
    }
  }
  const renderer=await page.evaluate(()=>window.arenaLifeReview.renderer());
  const result={browser:await browser.version(),renderer,root,errors,assets,reports,films};
  await fs.writeFile(path.join(out,'report.json'),JSON.stringify(result,null,2));
  assert.deepEqual(errors,[]);assert.deepEqual(assets,[]);
}catch(error){
  await fs.writeFile(path.join(out,'failure.json'),JSON.stringify({error:error.stack??error.message,errors,assets},null,2));
  if(page)await page.screenshot({path:path.join(out,'failure.png'),timeout:15000}).catch(()=>{});
  throw error;
}finally{await browser?.close();await server.close();}
