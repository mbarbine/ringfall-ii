// Run against an existing build. No game state writes, seeded matches,
// frame throttling, wall clock substitution, simulated device or screenshots.
import {preview} from 'vite';
import {chromium} from '@playwright/test';
import {parseArgs} from 'node:util';
import {execFileSync} from 'node:child_process';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';
import {openDeskSection} from '../../tests/browser/desk-navigation.mjs';
import {createLatencyLedger,latencyTarget} from './latency.mjs';

const {values:v}=parseArgs({options:{mode:{type:'string'},quality:{type:'string'},
  'draw-timing':{type:'boolean',default:false},out:{type:'string'},root:{type:'string',default:'.'}}});
const responsive=v.mode==='responsiveness',drawTiming=v['draw-timing'];
v.quality??=responsive?'auto':'cinema';
const plans={benchmark:[30000,600,'standard'],combat:[600000,36000,'ironman-5'],rematch:[1800000,0,'sprint'],
  responsiveness:[0,0,'standard']};
if(!Object.hasOwn(plans,v.mode)||!['cinema','performance','auto','cinematic'].includes(v.quality)||!v.out)
  throw Error('Use --mode benchmark|combat|rematch|responsiveness --quality cinema|auto|performance|cinematic --out NEW_DIRECTORY');
const [duration,minTicks,format]=plans[v.mode],root=resolve(v.root),out=resolve(v.out);
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
const revision=git('rev-parse','HEAD');
if(git('status','--porcelain'))throw Error('Use a clean candidate checkout.');
const asset=await readFile(join(root,'dist/index.html'));
const runtime=responsive?await import(pathToFileURL(join(root,'src/simulation.js')).href):null;
const latency=responsive?createLatencyLedger(runtime.HZ,runtime.DT):null;
const result={schema:1,kind:'renaissance-endurance',mode:v.mode,revision,
  indexSha256:createHash('sha256').update(asset).digest('hex'),quality:v.quality,format,
  drawTiming,desktop:{width:960,height:540},input:'Playwright keyboard',venue:'dome',ids:['chad','dale'],authorityHz:runtime?.HZ??60,wallTargetMs:duration,
  tickTarget:minTicks,errors:[],cards:[],rematches:0,passed:false,startedAt:new Date().toISOString()};
if(responsive){
  result.eligibleTarget=latencyTarget;
  result.scope='Local ready-state keyboard capture to observed authority start. Submission is separate. No physical switch or display latency.';
}
await mkdir(out,{mode:0o700});
let server,browser;
function requireThat(value,message){if(!value)throw Error(message);}
async function bounded(promise){
  let handle;
  try{return await Promise.race([promise,new Promise((_,reject)=>{
    handle=setTimeout(()=>{
      latency?.timeout();
      reject(Error('Observer did not respond in five seconds.'));
    },5000);
  })]);}finally{clearTimeout(handle);}
}
const moving=(previous,next)=>previous==null||next>=previous;
function summarise(card){
  if(!card.samples.length)return;
  const last=card.samples.at(-1);
  card.activeMs=last.elapsedMs;
  card.ticks=last.tick;
  card.frames=last.frames;
  card.fps=card.activeMs>0?(last.frames-card.samples[0].frames)*1000/card.activeMs:null;
  card.maxGapMs=Math.max(...card.samples.map(p=>p.maxGapMs));
  card.worstRollingP95Ms=Math.max(...card.samples.map(p=>p.frameP95Ms??0));
}
try{
  server=await preview({root,configFile:false,preview:{host:'127.0.0.1',port:0,strictPort:false},logLevel:'error'});
  const origin='http://127.0.0.1:'+server.httpServer.address().port;
  const metal=process.platform==='darwin'&&process.arch==='arm64'&&!process.env.FRWF_SWIFTSHADER;
  browser=await chromium.launch({executablePath:process.env.FRWF_CHROMIUM||undefined,
    args:metal?['--enable-gpu','--use-angle=metal']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:result.desktop,deviceScaleFactor:1,serviceWorkers:'block'});
  page.on('crash',()=>result.errors.push('Renderer crashed.'));
  page.on('pageerror',e=>result.errors.push(e.message.slice(0,300)));
  page.on('console',m=>{
    if(/runtime fault|shader error|error compiling|validate_status/i.test(m.text()))
      result.errors.push(m.text().slice(0,300));
  });
  page.on('response',r=>{
    if(r.status()>=400&&/\.(glb|gltf|wasm)(?:[?#]|$)/i.test(r.url()))result.errors.push('Asset failure '+r.status());
  });
  await page.goto(origin+'/?gameplayEvidence=1&combatTrace=1&visualAudit=1'+(drawTiming?'&drawTiming=1':''));
  await page.locator('#controls').click();
  await page.locator('#graphics').selectOption(v.quality);
  await page.locator('#entrances').uncheck();
  await page.locator('#auto-replay').uncheck();
  await page.locator('#close-help').click();
  await openDeskSection(page);
  for(const [id,value] of Object.entries({venue:'dome',player:'chad',opponent:'dale',format}))
    await page.locator('#'+id).selectOption(value);
  const start=performance.now();
  await page.locator('#start').click();
  let total=0,ticks=0,turn=0,lastProgress=-30000;
  const more=()=>responsive?!latency.complete:total<duration||ticks<minTicks;
  while(more()){
    await page.locator('#overlay').waitFor({state:'hidden',timeout:60000});
    latency?.beginCard();
    latency?.request('kick');
    if(responsive)await bounded(page.keyboard.press('k'));
    else await page.keyboard.press('k');
    await page.waitForFunction(()=>window.frwfGameplayEvidence?.(true)?.latest?.tick>0,null,{timeout:30000});
    if(!result.graphics){
      result.firstPlayableMs=performance.now()-start;
      result.graphics=await page.evaluate(()=>{
        const c=document.querySelector('#arena'),gl=c.getContext('webgl2');
        const ext=gl.getExtension('WEBGL_debug_renderer_info');
        return {renderer:gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER),
          width:c.width,height:c.height,browser:navigator.userAgent,aa:gl.getContextAttributes()?.antialias};
      });
    }
    const card={samples:[],ended:false};
    result.cards.push(card);
    const began=performance.now();
    let last=-1,lastTickAt=began,lastPressAt=began;
    for(;;){
      const state=await bounded(page.evaluate(responsive=>{
        const r=window.frwfGameplayEvidence(true),trace=window.frwfCombatTrace?.();
        const channels=r.liveness.channels,heartbeats=Object.values(channels);
        const gapSources={clock:r.maxClockStallMs,frame:r.maxFrameGapMs,
          ...Object.fromEntries(Object.entries(channels).map(([name,c])=>['heartbeat-'+name,c.maxGapMs])),
          authorityProgress:channels.authority.maxProgressGapMs,renderProgress:channels.render.maxProgressGapMs};
        return {tick:r.latest?.tick,frames:r.totalFrames,pace:document.querySelector('#pace').textContent,
          overlay:!document.querySelector('#overlay').hidden,phase:r.latest?.phase,seed:r.metadata?.seed,
          invalid:r.invalid+window.frwfVisualAudit().invalid,faults:r.faults.length,
          attempted:r.startedCount,traceInvalid:trace?.invalid,traceCard:trace?.card,
          articulated:trace?.rows.some(p=>p.start&&p.presentation?.frames>=2&&p.presentation.motionM>.02),
          keyboardToObservedP95Ms:trace?.inputToObservedStartP95Ms,
          immediateStrikeP95Ms:trace?.immediateStrikeP95Ms,immediateStrikeSamples:trace?.immediateStrikeSamples,
          startToPoseP95Ms:trace?.observedStartToPresentationP95Ms,
          frameP95Ms:r.frameP95Ms,drawP95Ms:r.drawP95Ms,gapSources,
          maxGapMs:Math.max(r.maxClockStallMs,r.maxFrameGapMs,...heartbeats.map(c=>Math.max(c.maxGapMs,c.maxProgressGapMs??0))),
          ...(responsive?{mode:r.metadata?.mode,visible:!document.hidden,losses:r.graphics.losses,
            active:r.liveness.active,channels:Object.fromEntries(Object.entries(r.liveness.channels)
              .map(([key,{samples,advances,maxGapMs,maxProgressGapMs}])=>[key,{samples,advances,maxGapMs,maxProgressGapMs}])),
            ready:r.latest?.players[0]?.mode==='ready'&&r.latest.players[0].stamina>=18,
            capture:trace&&{card:trace.card,seat:trace.seat,room:trace.room,lastTick:trace.lastTick,
              total:trace.evicted+trace.rows.length,last:trace.rows.at(-1)}}:{}),
          heapBytes:performance.memory?.usedJSHeapSize??null};
      },responsive));
      const now=performance.now(),elapsedMs=now-began;
      if(responsive){
        latency.observe(state,state.capture,now);
        delete state.capture;
      }
      card.peakGaps??={};
      for(const [key,ms] of Object.entries(state.gapSources)){
        requireThat(Number.isFinite(ms)&&ms>=0,'Invalid gap measurement for '+key);
        card.peakGaps[key]=Math.max(card.peakGaps[key]??0,ms);
      }
      delete state.gapSources;
      card.samples.push({...state,elapsedMs});
      if(total+elapsedMs-lastProgress>30000){
        lastProgress=total+elapsedMs;
        console.log('Active seconds',Math.round(lastProgress/1000),'card',result.cards.length,'tick',state.tick,'frames',state.frames);
      }
      requireThat(result.errors.length===0&&!state.faults&&!state.invalid&&!state.traceInvalid,'Runtime or evidence fault.');
      requireThat(!latency?.fault,'Invalid responsiveness trace or clock gap.');
      requireThat(state.maxGapMs<5000,'Observed heartbeat gap of five seconds.');
      requireThat(Number.isSafeInteger(state.tick)&&moving(last,state.tick),'Lost or reversed match clock.');
      if(state.tick>last){lastTickAt=now;last=state.tick;}
      if(state.overlay){
        requireThat(state.phase==='result'&&await page.getByRole('button',{name:'Rematch',exact:true}).isVisible(),'Unexpected interruption.');
        card.ended=true;break;
      }
      requireThat(now-lastTickAt<5000,'Match stopped progressing for five seconds.');
      requireThat(state.pace==='1×','Unexpected pace change.');
      if(responsive){
        if(latency.complete)break;
        requireThat(now-start<1200000,'Exceeded twenty minutes without sufficient eligible actions.');
        requireThat(latency.settled||now-lastPressAt<10000,'Keyboard action never settled.');
        if(latency.settled&&state.ready){
          const punch=turn++%2===0;
          latency.request(punch?'punch':'kick');
          lastPressAt=now;
          await bounded(page.keyboard.press(punch?'j':'k'));
        }
        await wait(150);
        continue;
      }
      if(total+elapsedMs>=duration&&ticks+state.tick>=minTicks)break;
      if(now-start>duration*6+120000)throw Error('Exceeded wall-time limit before sufficient ticks.');
      const act=['j','k','l','n','i','j','k','h','q','k','j','d'][turn++%12];
      if(act==='i'||act==='d'){
        await bounded(page.keyboard.down(act));await wait(225);await bounded(page.keyboard.up(act));
      }else await bounded(page.keyboard.press(act));
      await wait(425);
    }
    summarise(card);
    requireThat(card.maxGapMs===Math.max(...Object.values(card.peakGaps)),'Missing heartbeat peak attribution.');
    if(drawTiming){
      card.timing=await bounded(page.evaluate(()=>window.frwfDrawTiming?.()??null));
      requireThat(card.timing?.frames>0&&card.timing.invalid===0,'No complete arena draw timings.');
    }
    requireThat(card.ticks>0&&card.frames>1&&card.samples.at(-1).attempted>0,'Insufficient action evidence.');
    if(card.samples.some(s=>s.traceCard!=null)){
      requireThat(card.samples.some(s=>s.articulated),'No articulated action in the trace.');
      const prior=result.cards.at(-2)?.samples.at(-1);
      requireThat(!prior||card.samples[0].traceCard!==prior.traceCard,'No new trace after rematch.');
    }
    total+=card.activeMs;ticks+=card.ticks;
    if(more()){
      await page.getByRole('button',{name:'Rematch',exact:true}).click();
      result.rematches++;
    }
  }
  result.activeMs=total;result.authorityTicks=ticks;
  if(responsive){
    result.latency=latency.report();
    requireThat(result.latency.passed,'Responsiveness hold: '+result.latency.issues.join(', '));
  }
  requireThat(v.mode!=='rematch'||result.rematches>1,'No repeated rematch.');
  requireThat(git('rev-parse','HEAD')===revision&&!git('status','--porcelain'),'Checkout changed.');
  result.passed=true;
}catch(e){result.errors.push(e.message.slice(0,400));process.exitCode=1;}
finally{
  result.finishedAt=new Date().toISOString();
  if(responsive&&!result.latency)result.latency=latency.report();
  for(const card of result.cards)summarise(card);
  await writeFile(join(out,'endurance.json'),JSON.stringify(result)+'\n',{flag:'wx',mode:0o600});
  console.log(JSON.stringify({...result,...(responsive?{latency:{...result.latency,rows:undefined}}:{}),
    cards:result.cards.map(({samples,timing,...summary})=>summary)}));
  await browser?.close();await server?.close();
}
