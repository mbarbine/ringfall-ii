import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/full-speed-liveness.spec.js
import {test,expect} from '@playwright/test';
import {performance} from 'node:perf_hooks';
import {readSourceIdentity} from './source-identity.mjs';
import {pinQuickOpeningSeed} from './quick-opening-booking.mjs';

// DOM snapshots on every key can cost more than an entire escape window.
// Keep trace calls and attachments, including the actual rendered match.
test.use({trace:{mode:'retain-on-failure',screenshots:false,snapshots:false,sources:true,attachments:true}});

// Wall time alone cannot cover a trigger on the frozen 60 Hz authority clock.
const activeMs=30_000,requiredAuthorityTicks=600,authorityHz=60,stallMs=5_000;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function bounded(work,label){
  let timer;
  try{
    return await Promise.race([work(),new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(new Error(label+' did not respond within '+stallMs+' ms')),stallMs);
    })]);
  }finally{clearTimeout(timer);}
}
const read=page=>bounded(()=>page.evaluate(()=>({
  gameplay:window.frwfGameplayEvidence?.(true)??null,
  visual:window.frwfVisualAudit?.()??null,
  pace:document.querySelector('#pace')?.textContent,
  clock:document.querySelector('#clock')?.textContent,
  overlay:!document.querySelector('#overlay')?.hidden,
})),'Gameplay observer');
const distribution=values=>{
  const sorted=values.filter(Number.isFinite).sort((a,b)=>a-b);
  return {samples:sorted.length,p50Ms:sorted[Math.ceil(sorted.length*.5)-1]??null,
    p95Ms:sorted[Math.ceil(sorted.length*.95)-1]??null,maxMs:sorted.at(-1)??null};
};

for(const [seed,label] of [
  [null,'Quick match stays responsive beyond five seconds at normal pace'],
  [2895473889,'Quick match stays responsive on the recorded submission opening'],
])test(label,async({page},info)=>{
  test.setTimeout(300_000);
  const errors=[],logs=[],assets=[],samples=[],inputs=[];
  let initial=null,latest=null,renderer=null,startedAt=null,screenshotError=null,renderedAfterOpening=[];
  const source=readSourceIdentity();
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{
    if(/FRWF runtime fault|shader error|error compiling|validate_status/i.test(message.text()))logs.push(message.text());
  });
  page.on('response',response=>{
    if(response.status()>=400&&/\.(glb|gltf|wasm)(?:[?#]|$)/i.test(response.url()))assets.push({status:response.status(),url:response.url()});
  });
  page.on('requestfailed',request=>{
    if(/\.(glb|gltf|wasm)(?:[?#]|$)/i.test(request.url()))assets.push({error:request.failure()?.errorText,url:request.url()});
  });
  try{
    await page.goto('/?gameplayEvidence=1&visualAudit=1');
    await page.locator('#controls').click();
    await page.locator('#graphics').selectOption('performance');
    await page.locator('#entrances').uncheck();
    await page.locator('#close-help').click();
    await openDeskSection(page,"custom-match");
    await page.locator('#player').selectOption('chad');
    await page.locator('#opponent').selectOption('dale');
    if(seed!==null)await page.evaluate(pinQuickOpeningSeed,seed);
    await page.locator('#quick').click();
    await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
    await expect(page.locator('#pace')).toHaveText('1×');
    // Establish the first genuine strike before measuring active combat.
    await bounded(()=>page.keyboard.press('j'),'Opening Punch');
    await expect.poll(async()=>{
      initial=await read(page);
      return initial.gameplay?.liveness?.active&&initial.gameplay.totalFrames>0&&
        initial.visual?.rows.some(row=>row.act==='punch')===true;
    },{timeout:15000}).toBe(true);
    renderer=await bounded(()=>page.evaluate(()=>{
      const canvas=document.querySelector('#arena'),gl=canvas?.getContext('webgl2');
      const debug=gl?.getExtension('WEBGL_debug_renderer_info');
      return {userAgent:navigator.userAgent,renderer:gl?gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL??gl.RENDERER):null};
    }),'Renderer identity');
    initial=await read(page);
    if(seed!==null)expect(initial.gameplay.metadata.seed).toBe(seed);
    startedAt=performance.now();
    let previousAt=startedAt,turn=0;
    while(performance.now()-startedAt<activeMs||
      (latest?.gameplay?.latest?.tick??initial.gameplay.latest.tick)-initial.gameplay.latest.tick<requiredAuthorityTicks){
      // Keep fighting a real hold or cover with separate native taps. The
      // usual guarded steps leave a trapped player idle for most of a count.
      const observation=(latest??initial).gameplay.latest;
      const mode=observation.players[0].mode,escape=['held','trapped','covered'].includes(mode);
      const guard=!escape&&turn%2===1;
      const key=escape?'k':guard?['a','s','d','w'][Math.floor(turn/2)%4]:turn%4===0?'k':'j';
      inputs.push({atMs:performance.now()-startedAt,key,guard,escape,mode,tick:observation.tick});
      await bounded(async()=>{
        if(!guard)await page.keyboard.press(key);
        else{
          await page.keyboard.down('i');await page.keyboard.down(key);
          try{await sleep(300);}finally{await page.keyboard.up(key);await page.keyboard.up('i');}
        }
      },'Keyboard input');
      await sleep(escape?85:500);
      latest=await read(page);
      const now=performance.now(),r=latest.gameplay;
      const observedFrame=r?.lastFrame?.index>initial.gameplay.totalFrames;
      samples.push({atMs:now-startedAt,sampleGapMs:now-previousAt,tick:r?.latest?.tick,
        poseTick:r?.lastFrame?.poseTick,totalFrames:r?.totalFrames,frameP95Ms:r?.frameP95Ms,
        frameIndex:r?.lastFrame?.index,frameGapMs:observedFrame?r.lastFrame.gapMs:null,drawMs:r?.lastFrame?.drawMs,
        drawP95Ms:r?.drawP95Ms,liveness:r?.liveness});
      previousAt=now;
      if(!escape)turn++;
      expect(latest.overlay,'match ended before both wall-clock and simulated-time requirements were met').toBe(false);
      expect(latest.pace).toBe('1×');
      expect(r?.metadata?.mode).toBe('singles');
      expect(r?.latest?.phase).toBe('live');
      expect(r.liveness.active).toBe(true);
      expect(r.invalid,JSON.stringify(r.issues)).toBe(0);
      expect(latest.visual.invalid).toBe(0);
      expect(r.faults).toEqual([]);expect(errors).toEqual([]);expect(logs).toEqual([]);expect(assets).toEqual([]);
      // Preserve all-card startup measurements in the artifact; active
      // heartbeats and newly observed frames judge ongoing combat.
      if(observedFrame)expect(r.lastFrame.gapMs,'active observed frame gap').toBeLessThan(stallMs);
      expect(r.maxClockStallMs,'authority stalled').toBeLessThan(stallMs);
      for(const name of ['frame','input','authority','render']){
        const channel=r.liveness.channels[name];
        expect(channel.samples,name+' heartbeat missing').toBeGreaterThan(0);
        expect(channel.maxGapMs,name+' heartbeat stalled').toBeLessThan(stallMs);
        if(name==='authority'||name==='render')expect(channel.maxProgressGapMs,name+' progress stalled').toBeLessThan(stallMs);
      }
    }
    expect(samples.at(-1).atMs).toBeGreaterThanOrEqual(activeMs);
    expect(latest.gameplay.latest.tick-initial.gameplay.latest.tick,
      'insufficient authority progression to cover a simulated-time freeze').toBeGreaterThanOrEqual(requiredAuthorityTicks);
    expect(latest.gameplay.lastFrame.poseTick).toBeGreaterThan(initial.gameplay.lastFrame.poseTick);
    // The opening press cannot supply the moving-attempt evidence for later inputs.
    const openingPressIds=new Set(initial.visual.rows.map(row=>row.pressId));
    const openingInstances=new Set(initial.visual.rows.map(row=>row.actionInstance));
    renderedAfterOpening=latest.visual.rows.filter(row=>row.status==='started'&&
      ['punch','kick'].includes(row.act)&&row.pressId!=null&&!openingPressIds.has(row.pressId)&&
      Number.isSafeInteger(row.actionInstance)&&!openingInstances.has(row.actionInstance)&&
      row.frames>=2&&row.motion>.02);
    expect(renderedAfterOpening.length,'no fresh loop press produced its own articulated strike').toBeGreaterThan(0);
  }finally{
    latest=await read(page).catch(error=>({readError:error.message,previous:latest}));
    const wallMs=samples.at(-1)?.atMs??0;
    const ticks=initial&&samples.length?samples.at(-1).tick-initial.gameplay.latest.tick:null;
    try{
      await info.attach('full-speed-match',{body:await page.screenshot({timeout:5000}),contentType:'image/png'});
    }catch(error){screenshotError=error.message;}
    await info.attach('full-speed-liveness',{
      body:JSON.stringify({...source,
        browser:page.context().browser()?.version(),viewport:page.viewportSize(),renderer,requiredActiveMs:activeMs,
        requiredAuthorityTicks,authorityHz,observedWallMs:wallMs,
        startupFrameEvidence:{qualified:false,
          preObservationMaxFrameGapMs:initial?.gameplay?.maxFrameGapMs??null,
          preObservationMaxClockStallMs:initial?.gameplay?.maxClockStallMs??null,
          scope:'All-card measurements include startup before the observation window. Retained separately without cold-start qualification.'},
        observedAuthorityTicks:ticks,observedSimulatedSeconds:ticks===null?null:ticks/authorityHz,
        observedTicksPerSecond:wallMs>0&&ticks!==null?ticks*1000/wallMs:null,
        observationGaps:distribution(samples.map(sample=>sample.sampleGapMs)),
        sampledFrameGaps:distribution(samples.map(sample=>sample.frameGapMs)),
        sampledDrawTimes:distribution(samples.map(sample=>sample.drawMs)),inputs,samples,renderedAfterOpening,
        initial,latest,errors,logs,assets,screenshotError,openingSeed:seed,
        scope:'Active-combat regression requiring at least 30 wall seconds and 600 authority ticks (10 simulated seconds) at configured 1×. Not cold-start, physical-device, real-time 60 Hz, ten-minute combat or thirty-minute rematch qualification.'},null,2),
      contentType:'application/json',
    });
  }
});
