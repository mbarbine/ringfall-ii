import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/focus-queue-ownership.spec.js
// Compare the same native queued-input ownership boundary through two public launchers.
import {test,expect} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {installChainObserver,instanceObservation} from './chain-observer.mjs';
import {balance,moveAt} from '../../src/league.js';

test.use({
  viewport:{width:1280,height:800},deviceScaleFactor:1,hasTouch:false,isMobile:false,
  reducedMotion:'no-preference',
  trace:{mode:'retain-on-failure',screenshots:false,snapshots:false,sources:true,attachments:true},
});

function sourceIdentity(){
  const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
  const files=git('ls-files','-z','--cached','--others','--exclude-standard','--','src','package-lock.json')
    .split('\0').filter(Boolean).sort();
  const runtime=createHash('sha256');
  for(const file of files)runtime.update(file+'\0').update(createHash('sha256').update(readFileSync(file)).digest());
  return {revision:git('rev-parse','HEAD'),tree:git('rev-parse','HEAD^{tree}'),
    dirty:!!git('status','--porcelain','--','src','package-lock.json'),
    runtimeSourceSha256:runtime.digest('hex'),runtimeFiles:files.length,
    mainSha256:createHash('sha256').update(readFileSync(new URL('../../src/main.js',import.meta.url))).digest('hex')};
}
const terminal=new Set(['started','rejected','canceled','expired']);
const poll={timeout:15000,intervals:[100,250,500]};

function latestReceipts(full,after=0){
  const byPress=new Map();
  for(const row of full.receipts??[])
    if(row.slot===0&&row.seq>after&&Number.isSafeInteger(row.pressId))byPress.set(row.pressId,row);
  return [...byPress.values()].sort((a,b)=>a.pressId-b.pressId);
}

function installPauseBoundaryObserver(){
  const events=[];
  const capture=event=>{
    const button=event.target.closest?.('button');
    const boundary=button?.id==='pause'?'pause':
      button?.closest('#overlay-actions')&&button.textContent.trim()==='Resume'?'resume':null;
    if(!boundary)return;
    events.push({boundary,trusted:event.isTrusted,at:performance.now(),
      pointer:{button:event.button,detail:event.detail,x:event.clientX,y:event.clientY,
        pointerType:event.pointerType??null,targetId:button.id},
      gameplay:window.frwfGameplayEvidence('poll'),audit:window.frwfVisualAudit(),
      arena:window.frwfArenaEvidence()});
  };
  document.addEventListener('click',capture,true);
  window.frwfExternalPauseBoundary={report:()=>structuredClone(events),
    stop:()=>document.removeEventListener('click',capture,true)};
}

const read=(page,{boundaries=false}={})=>page.evaluate(includeBoundaries=>{
  // Retain receipts and faults on every poll; collect fitted history once at export.
  const full=window.frwfGameplayEvidence('poll');
  return {sample:window.frwfExternalChainObserver.snapshot(full,{includeGameplay:false}),full,
    ...(includeBoundaries?{boundaries:window.frwfExternalPauseBoundary.report()}:{}),
    gym:{visible:!document.querySelector('#gym-bar').hidden,
      lesson:document.querySelector('#gym-choice').value,
      practice:document.querySelector('#gym-try').getAttribute('aria-pressed'),
      pace:document.querySelector('#gym-speed').textContent.trim()},
  };
},boundaries);

function quality(observation,{paused=false}={}){
  const {sample,full}=observation;
  expect(full.metadata).toMatchObject({rules:39,mode:'training',drill:'ten',venue:'dome'});
  expect(sample.seed).toBe(full.metadata.seed);
  expect(sample.players.map(player=>player.id)).toEqual(['chad','dale']);
  expect(sample.controls).toMatchObject({quality:'cinema',reduced:false,pace:'1×',
    gameVisible:true,overlayVisible:paused,documentHidden:false});
  expect(sample.arena).toMatchObject({rules:39,quality:'cinema',effectiveQuality:'cinema',reduced:false});
  expect(sample.arena.camera.cssViewport).toEqual({width:1280,height:800});
  expect(sample.arena.camera.drawingBuffer).toEqual({width:1600,height:1000});
  expect(sample.arena.render).toMatchObject({pixelRatio:1.25,qualityCap:2,shadows:true});
  expect(sample.arena.render.calls).toBeGreaterThan(0);
  expect(sample.arena.render.triangles).toBeGreaterThan(0);
  expect(full.graphics.blocked).toBe(false);
  expect(full.invalid).toBe(0);expect(full.faults).toEqual([]);
  expect(sample.audit.invalid).toBe(0);
}

async function punch(page,report){
  const index=await page.evaluate(()=>window.frwfExternalChainObserver.deliveryCount());
  await page.keyboard.press('j');
  const delivered=await page.evaluate(index=>window.frwfExternalChainObserver.deliveriesSince(index),index);
  report.inputs.push({key:'j',code:'KeyJ',delivered});
  expect(delivered.filter(row=>row.type==='keydown'&&row.code==='KeyJ')).toHaveLength(1);
  expect(delivered.filter(row=>row.type==='keyup'&&row.code==='KeyJ')).toHaveLength(1);
  expect(delivered.every(row=>row.trusted&&!row.repeat&&row.seed===report.seed)).toBe(true);
  return delivered.find(row=>row.type==='keydown');
}

async function punchBurst(page,report){
  const session=await page.context().newCDPSession(page);
  let originalFailure=null,detachTimer;
  try{
    const index=await page.evaluate(()=>window.frwfExternalChainObserver.deliveryCount());
    const commands=Array.from({length:10},(_,i)=>({type:i%2?'keyUp':'keyDown',
      key:'j',code:'KeyJ',windowsVirtualKeyCode:74,nativeVirtualKeyCode:74,
      modifiers:0,autoRepeat:false,...(i%2?{}:{text:'j',unmodifiedText:'j'})}));
    report.burst={transport:'Ordered native CDP Input.dispatchKeyEvent messages; no DOM dispatch or match/clock writes.',
      commands,firstDelivery:index,acknowledgments:[],delivered:[]};
    // Send one ordered down/up stream before awaiting responses, so observer and
    // renderer round-trips do not turn a short native burst into five long holds.
    const pending=[];
    for(const command of commands)pending.push(session.send('Input.dispatchKeyEvent',command));
    const results=await Promise.allSettled(pending);
    report.burst.acknowledgments=results.map((result,i)=>({ordinal:i+1,status:result.status,
      ...(result.status==='rejected'?{error:String(result.reason)}:{})}));
    const delivered=await page.evaluate(index=>window.frwfExternalChainObserver.deliveriesSince(index),index);
    report.burst.delivered=delivered;
    expect(results.every(result=>result.status==='fulfilled')).toBe(true);
    expect(delivered).toHaveLength(10);
    for(let i=0;i<10;i++){
      expect(delivered[i]).toMatchObject({type:i%2?'keyup':'keydown',code:'KeyJ',
        trusted:true,repeat:false,shift:false,ctrl:false,alt:false,meta:false,seed:report.seed});
      expect(delivered[i].heldBefore).toEqual(i%2?['KeyJ']:[]);
      if(i)expect(delivered[i].captureId).toBeGreaterThan(delivered[i-1].captureId);
    }
    for(let i=0;i<5;i++)report.inputs.push({key:'j',code:'KeyJ',burstOrdinal:i+1,delivered:delivered.slice(i*2,i*2+2)});
  }catch(error){originalFailure=error;throw error;}
  finally{
    try{
      await Promise.race([session.detach(),new Promise((_,reject)=>{
        detachTimer=setTimeout(()=>reject(Error('Native input session detach exceeded 10000ms')),10000);
      })]);
      if(report.burst)report.burst.sessionDetached=true;
    }catch(error){
      report.burst??={};report.burst.detachError=error.message;
      if(!originalFailure)throw error;
    }finally{clearTimeout(detachTimer);}
  }
}

async function preparePausePointer(page,report){
  const session=await page.context().newCDPSession(page);
  let detached=false;
  report.pausePointer={transport:'Native CDP pointer input at a previously observed visible Pause target.',
    commands:[],acknowledgments:[]};
  const detach=async originalFailure=>{
    if(detached)return;
    let timer;
    try{
      await Promise.race([session.detach(),new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(Error('Pause pointer session detach exceeded 10000ms')),10000);
      })]);
      detached=true;report.pausePointer.sessionDetached=true;
    }catch(error){report.pausePointer.detachError=error.message;if(!originalFailure)throw error;}
    finally{clearTimeout(timer);}
  };
  try{
    const target=await page.evaluate(()=>{
      const button=document.querySelector('#pause'),rect=button.getBoundingClientRect(),style=getComputedStyle(button);
      const x=rect.x+rect.width/2,y=rect.y+rect.height/2;
      return {at:performance.now(),tick:window.frwfGameplayEvidence(true).graphics.tick,
        rect:{x:rect.x,y:rect.y,width:rect.width,height:rect.height},x,y,
        viewport:{width:innerWidth,height:innerHeight},hidden:button.hidden,disabled:button.disabled,
        display:style.display,visibility:style.visibility,opacity:Number(style.opacity),pointerEvents:style.pointerEvents,
        topButtonId:document.elementFromPoint(x,y)?.closest('button')?.id??null};
    });
    report.pausePointer.target=target;
    expect(Object.values(target.rect).every(Number.isFinite)).toBe(true);
    expect(target.rect.width).toBeGreaterThan(0);expect(target.rect.height).toBeGreaterThan(0);
    expect(target.x).toBeGreaterThanOrEqual(0);expect(target.x).toBeLessThan(target.viewport.width);
    expect(target.y).toBeGreaterThanOrEqual(0);expect(target.y).toBeLessThan(target.viewport.height);
    expect(target).toMatchObject({hidden:false,disabled:false,visibility:'visible',topButtonId:'pause'});
    expect(target.display).not.toBe('none');expect(target.opacity).toBeGreaterThan(0);
    expect(target.pointerEvents).not.toBe('none');
    return {detach,click:async()=>{
      const common={x:target.x,y:target.y,button:'left',clickCount:1,pointerType:'mouse'};
      const commands=[{...common,type:'mousePressed',buttons:1},{...common,type:'mouseReleased',buttons:0}];
      report.pausePointer.commands=commands;
      // The authority-tail observation is already complete. Send both native
      // edges now without locator, scrolling, layout or render-stability waits.
      const pending=[];
      for(const command of commands)pending.push(session.send('Input.dispatchMouseEvent',command));
      const results=await Promise.allSettled(pending);
      report.pausePointer.acknowledgments=results.map((result,i)=>({ordinal:i+1,status:result.status,
        ...(result.status==='rejected'?{error:String(result.reason)}:{})}));
      expect(results.every(result=>result.status==='fulfilled')).toBe(true);
    }};
  }catch(error){await detach(error);throw error;}
}

async function start(page,route,report){
  await page.goto('/?gameplayEvidence=1&visualAudit=1&stats=1');
  await page.locator('#controls').click();
  await expect(page.locator('#bindings')).toContainText('Punch · J');
  await page.locator('#graphics').selectOption('cinema');
  await page.locator('#motion-reduced').uncheck();
  await page.locator('#entrances').uncheck();
  await page.locator('#frame-stats').check();
  await page.locator('#close-help').click();
  if(route==='ordinary-training'){
    await openDeskSection(page,"custom-match");
    await page.locator('[data-mode=training]').click();
    await page.locator('#player').selectOption('chad');
    await page.locator('#opponent').selectOption('dale');
    await page.locator('#venue').selectOption('dome');
    await page.locator('#drill').selectOption('ten');
    await page.locator('#start').click();
  }else{
    await openDeskSection(page,"practice");
    await page.locator('#gym').click();
    await expect(page.locator('#gym-bar')).toBeVisible({timeout:60000});
    await page.locator('#gym-choice').selectOption('ten');
    await expect(page.locator('#gym-try')).toHaveText('Your turn');
    await page.locator('#gym-try').click();
    await expect(page.locator('#gym-try')).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('#gym-speed')).toHaveText('1×');
  }
  await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
  await expect.poll(()=>page.evaluate(()=>window.frwfGameplayEvidence?.(true)?.totalFrames??0),
    {timeout:20000}).toBeGreaterThan(0);
  await page.evaluate(installChainObserver);
  await page.evaluate(installPauseBoundaryObserver);
  report.ready=await read(page);quality(report.ready);
  expect(report.ready.sample.players.every(player=>player.mode==='ready'&&!player.outside&&!player.eliminated)).toBe(true);
  expect(report.ready.gym.visible).toBe(route==='open-gym');
  if(route==='open-gym')expect(report.ready.gym).toMatchObject({lesson:'ten',practice:'true',pace:'1×'});
  report.seed=report.ready.full.metadata.seed;
}

function monitor(page,report){
  page.on('pageerror',error=>report.errors.push(error.message));
  page.on('crash',()=>report.errors.push('Browser page crashed'));
  page.on('console',message=>{
    if(/FRWF runtime fault|shader error|error compiling|validate_status/i.test(message.text()))
      report.errors.push(message.text());
  });
  page.on('requestfailed',request=>{
    if(/\.(glb|gltf|wasm)(?:[?#]|$)/i.test(request.url()))
      report.assetFailures.push({url:request.url(),error:request.failure()?.errorText});
  });
  page.on('response',response=>{
    if(response.status()>=400&&/\.(glb|gltf|wasm)(?:[?#]|$)/i.test(response.url()))
      report.assetFailures.push({url:response.url(),status:response.status()});
  });
}

function healthy(report){
  expect(report.errors).toEqual([]);expect(report.assetFailures).toEqual([]);
  expect(report.observation.issues).toEqual([]);
  expect(report.final.full.invalid).toBe(0);expect(report.final.full.faults).toEqual([]);
  for(const key of ['missing','duplicates','mutations','invalidLoss','lossOnMiss'])
    expect(report.final.full.impactIntegrity[key],key).toBe(0);
  expect(report.final.sample.players[1].hp).toBe(report.freshProbe.damage.hpAfter);
  const reserved=new Set(report.pendingAtPause.map(row=>row.pressId));
  const history=report.final.full.receipts.filter(row=>row.slot===0&&reserved.has(row.pressId));
  report.reservedHistoryThroughFinalCapture=history;
  expect(history.filter(row=>row.status==='started'),
    'A withdrawn ID must never start, including after the fresh probe and the final screenshot').toEqual([]);
  const finalRows=latestReceipts(report.final.full).filter(row=>reserved.has(row.pressId));
  expect(finalRows.map(row=>[row.pressId,row.status,row.reason,row.tick])).toEqual(
    report.pendingAtPause.map(row=>[row.pressId,'canceled','ownership',report.pausedTick+1]));
  for(const before of report.pendingAtPause)
    expect(history.filter(row=>row.pressId===before.pressId&&terminal.has(row.status)),
      'Exactly one immutable terminal receipt must survive for reserved ID '+before.pressId).toHaveLength(1);
}

async function finish(page,info,report){
  const otherwiseComplete=report.complete;
  let finalizationFailure=null;
  try{
    report.captureBefore=await page.evaluate(()=>window.frwfArenaEvidence?.());
    await page.screenshot({path:info.outputPath('99-final-or-failure.png'),timeout:10000});
    report.captureAfter=await page.evaluate(()=>window.frwfArenaEvidence?.());
    report.screenshotFrameInterval=[report.captureBefore?.render.frame??null,report.captureAfter?.render.frame??null];
    report.exactScreenshotFrame=report.screenshotFrameInterval.every(Number.isSafeInteger)&&
      report.screenshotFrameInterval[0]===report.screenshotFrameInterval[1];
  }catch(error){report.screenshotError=error.message;finalizationFailure=error;}
  try{
    const final=await page.evaluate(()=>{
      const observer=window.frwfExternalChainObserver;
      try{
        const full=window.frwfGameplayEvidence(),observation=observer.report(full,{includeGameplay:false});
        return {observation,final:{sample:observation.snapshot,full,
          boundaries:window.frwfExternalPauseBoundary.report(),
          gym:{visible:!document.querySelector('#gym-bar').hidden,
            lesson:document.querySelector('#gym-choice').value,
            practice:document.querySelector('#gym-try').getAttribute('aria-pressed'),
            pace:document.querySelector('#gym-speed').textContent.trim()}}};
      }finally{observer.stop();window.frwfExternalPauseBoundary.stop();}
    });
    report.final=final.final;report.observation=final.observation;
    report.observersStopped=true;
    if(otherwiseComplete){quality(report.final);healthy(report);}
  }catch(error){
    finalizationFailure??=error;report.finalReadError=error.message;
    await page.evaluate(()=>{window.frwfExternalChainObserver?.stop();window.frwfExternalPauseBoundary?.stop();}).catch(()=>{});
  }
  if(finalizationFailure){report.complete=false;report.finalizationFailure={message:finalizationFailure.message,stack:finalizationFailure.stack};}
  report.finishedAt=new Date().toISOString();
  try{await info.attach('focus-queue-boundary-evidence',{body:JSON.stringify(report,null,2),contentType:'application/json'});}
  catch(error){finalizationFailure??=error;}
  if(otherwiseComplete&&finalizationFailure)throw finalizationFailure;
}

for(const route of ['ordinary-training','open-gym']){
  test('F03 ownership: queued Punches stop across Pause/Resume in '+route,async({page},info)=>{
    const source=sourceIdentity();
    const report={route,source,startedAt:new Date().toISOString(),complete:false,inputs:[],errors:[],assetFailures:[],
      inputSource:'Native trusted Playwright and CDP keyboard/pointer events; not a physical-device test.',
      scope:'Same actual Ten kicks card, five Punch edges, controlled seat0, original High detail and 1×. No injected authority, clock, pose, input-handler or renderer mutation.',
      limits:{test:180000,opening:60000,initialFrames:20000,queue:15000,pauseObservation:750,
        terminalOutcome:15000,recovery:15000,nextInput:15000},
      performanceClaim:false,physicalFocusClaim:false,userAcceptance:false};
    monitor(page,report);
    try{
      await start(page,route,report);
      const initialSeq=Math.max(0,...report.ready.full.receipts.filter(row=>row.slot===0).map(row=>row.seq));
      const pausePointer=await preparePausePointer(page,report);
      let pointerFailure=null;
      try{
        await page.evaluate(()=>window.frwfExternalChainObserver.mark('queue-five-punches'));
        await punchBurst(page,report);
        await expect.poll(async()=>{
          const observation=await read(page),rows=latestReceipts(observation.full,initialSeq);
          report.queuePrecondition={observation,rows};
          return rows.length===5&&rows.every(row=>row.act==='punch'&&['queued','started'].includes(row.status))&&
            rows.some(row=>row.status==='started')&&rows.filter(row=>row.status==='queued').length>=2;
        },{...poll,message:'All five native browser edges must reach authority, including at least two genuinely queued Punches'}).toBe(true);
        await pausePointer.click();
      }catch(error){pointerFailure=error;throw error;}
      finally{await pausePointer.detach(pointerFailure);}
      await expect(page.locator('#overlay-title')).toHaveText('Paused');
      report.paused=await read(page,{boundaries:true});quality(report.paused,{paused:true});
      const captures=report.paused.boundaries.filter(row=>row.boundary==='pause');
      expect(captures).toHaveLength(1);expect(captures[0].trusted).toBe(true);
      expect(captures[0].pointer).toMatchObject({button:0,detail:1,targetId:'pause'});
      expect(Math.abs(captures[0].pointer.x-report.pausePointer.target.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(captures[0].pointer.y-report.pausePointer.target.y)).toBeLessThanOrEqual(1);
      const pausedTick=captures[0].gameplay.graphics.tick;
      expect(Number.isSafeInteger(pausedTick)).toBe(true);
      const before=latestReceipts(captures[0].gameplay,initialSeq);
      expect(before).toHaveLength(5);
      expect(before.every(row=>row.act==='punch'&&['queued','started'].includes(row.status))).toBe(true);
      const pending=before.filter(row=>row.status==='queued'),started=before.filter(row=>row.status==='started');
      expect(pending.length,'The real Pause click must reach a still-queued authority tail').toBeGreaterThanOrEqual(2);
      expect(started.length).toBeGreaterThan(0);
      report.pausedTick=pausedTick;report.pendingAtPause=pending;report.startedAtPause=started;
      expect(report.paused.full.graphics.tick).toBe(pausedTick);
      expect(report.paused.full.liveness.active).toBe(false);
      await page.waitForTimeout(750);
      report.pausedAfterWait=await read(page);
      expect(report.pausedAfterWait.full.graphics.tick).toBe(pausedTick);
      expect(report.pausedAfterWait.full.latest.tick).toBe(report.paused.full.latest.tick);
      expect(latestReceipts(report.pausedAfterWait.full,initialSeq)).toEqual(before);
      await page.screenshot({path:info.outputPath('02-visible-pause-with-owned-tail.png'),timeout:10000});
      await page.evaluate(()=>window.frwfExternalChainObserver.mark('resume-without-combat-input'));
      await page.locator('#overlay-actions').getByRole('button',{name:'Resume',exact:true}).click();
      await expect(page.locator('#overlay')).toBeHidden();
      await expect.poll(async()=>{
        const observation=await read(page),rows=latestReceipts(observation.full,initialSeq);
        report.afterResume={observation,rows};
        const owned=rows.filter(row=>pending.some(prior=>prior.pressId===row.pressId));
        return owned.some(row=>row.status==='started')||owned.length===pending.length&&owned.every(row=>terminal.has(row.status));
      },{...poll,message:'Every reserved edge must settle after the real Resume boundary'}).toBe(true);
      const outcomes=report.afterResume.rows.filter(row=>pending.some(prior=>prior.pressId===row.pressId));
      report.ownershipOutcomes=outcomes;
      expect(outcomes.map(row=>[row.pressId,row.status,row.reason,row.tick]),
        'Pause relinquishes queued combat ownership on the first resumed native step; no reserved Punch may become a ghost attack').toEqual(
        pending.map(row=>[row.pressId,'canceled','ownership',pausedTick+1]));
      await expect.poll(async()=>{
        const observation=await read(page);report.recovered=observation;
        return observation.full.graphics.tick>=pausedTick+72&&observation.sample.players[0].mode==='ready'&&
          observation.sample.players[0].speed<.1&&!observation.sample.players[0].guard;
      },{...poll,message:'The original started attack must recover and no withdrawn tail may restart'}).toBe(true);
      quality(report.recovered);
      const recoveredRows=latestReceipts(report.recovered.full,initialSeq);
      expect(recoveredRows.filter(row=>row.status==='started').map(row=>row.pressId)).toEqual(started.map(row=>row.pressId));
      for(const row of started){
        const visual=report.recovered.sample.audit.rows.find(candidate=>candidate.pressId===row.pressId);
        expect(visual).toMatchObject({status:'started',actionInstance:row.actionInstance,move:row.move});
        expect(visual.frames).toBeGreaterThanOrEqual(2);expect(visual.motion).toBeGreaterThanOrEqual(.08);
      }
      await page.evaluate(()=>window.frwfExternalChainObserver.mark('fresh-punch-after-recovery'));
      const probeCapture=await punch(page,report),priorMax=Math.max(...before.map(row=>row.pressId));
      expect(probeCapture.players[0].mode).toBe('ready');expect(probeCapture.heldBefore).toEqual([]);
      await expect.poll(async()=>{
        const observation=await read(page),rows=observation.sample.audit.rows.filter(row=>row.pressId>priorMax);
        report.freshProbe={observation,rows,capture:probeCapture};
        return rows.length===1&&rows[0].act==='punch'&&rows[0].status==='started'&&rows[0].frames>=2&&rows[0].motion>=.08;
      },{...poll,message:'A genuinely fresh native Punch must own a new rendered action after recovery'}).toBe(true);
      await expect.poll(async()=>(await read(page)).sample.players[0].mode,poll).toBe('ready');
      const fresh=report.freshProbe.rows[0],observed=await page.evaluate(()=>window.frwfExternalChainObserver.report());
      expect(before.map(row=>row.actionInstance).filter(Number.isSafeInteger)).not.toContain(fresh.actionInstance);
      const presentation=instanceObservation(observed.frames,fresh.actionInstance,fresh.move);
      expect(presentation.poseTicks.length).toBeGreaterThanOrEqual(2);
      report.freshProbe.presentation=presentation;
      const final=await read(page),contacts=final.full.events.filter(event=>event.attacker===0&&event.defender===1&&
        event.move===fresh.move&&event.t>=fresh.tick&&typeof event.outcome==='string');
      expect(contacts).toHaveLength(1);expect(contacts[0]).toMatchObject({type:'block',outcome:'block'});
      const hpBefore=probeCapture.players[1].hp,hpAfter=final.sample.players[1].hp;
      const hpLoss=hpBefore-hpAfter,chipCeiling=moveAt(fresh.move,39).damage*balance.block.chipDamageMultiplier;
      expect(Number.isFinite(hpLoss)&&hpLoss>0).toBe(true);
      expect(hpLoss).toBeLessThanOrEqual(chipCeiling+1e-9);
      expect(Math.round(hpLoss*100)/100).toBe(contacts[0].loss);
      report.freshProbe.damage={hpBefore,hpAfter,hpLoss,chipCeiling,eventLoss:contacts[0].loss,
        accounting:'Native ordinary Guard chip is capped by move damage×catalog multiplier. Event loss is rounded to0.01 by resolveStrike; compare it to the same before/after HP difference.'};
      report.freshProbe.contact=contacts[0];
      report.complete=true;
    }catch(error){report.failure={message:error.message,stack:error.stack};throw error;}
    finally{await finish(page,info,report);}
  });
}
