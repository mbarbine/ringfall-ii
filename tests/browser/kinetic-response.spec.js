import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/kinetic-response.spec.js
import {test,expect} from '@playwright/test';
import {readSourceIdentity} from './source-identity.mjs';
import {strikeBaseline,freshStrike} from './fresh-strike.mjs';
import {observedMove} from './observed-move.mjs';

const software=process.env.FRWF_SOFTWARE_COMPOSITOR==='1';
const poll={timeout:software?30000:15000,intervals:[32,64,120]};
const report=page=>page.evaluate(()=>({
  gameplay:window.frwfGameplayEvidence?.(false)??null,
  visual:window.frwfVisualAudit?.()??null,
  trace:window.frwfKineticJourney?.read()??[],
  coach:document.querySelector('#coach')?.textContent??'',
  pace:document.querySelector('#pace')?.textContent??null,
}));
const sequence=r=>Math.max(0,...r.gameplay.receipts.filter(row=>row.slot===0).map(row=>row.seq));
const upright=new Set(['ready','attack','stun','taunt','dodge','jump']);

function monitor(page){
  const errors=[],assets=[],logs=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('crash',()=>errors.push('Browser page crashed'));
  page.on('console',message=>{
    if(['error','warning'].includes(message.type())&&logs.length<150)
      logs.push({level:message.type(),text:message.text().slice(0,2000)});
  });
  page.on('response',response=>{
    if(response.status()>=400&&/\.(glb|gltf|wasm)(?:[?#]|$)/i.test(response.url()))
      assets.push({status:response.status(),url:response.url()});
  });
  page.on('requestfailed',request=>{
    if(/\.(glb|gltf|wasm)(?:[?#]|$)/i.test(request.url()))
      assets.push({error:request.failure()?.errorText,url:request.url()});
  });
  return {errors,assets,logs};
}

async function observeCues(page){
  // Report cue changes and trusted key delivery. Only the Node test driver
  // sends native input; this observer never changes the game or its clock.
  await page.evaluate(()=>{
    const coach=document.querySelector('#coach'),rows=[];
    let serial=0,armed=null;
    const sample=(kind,event)=>{
      const report=window.frwfGameplayEvidence?.(true);
      const rect=coach?.getBoundingClientRect(),style=coach&&getComputedStyle(coach);
      const row={serial:++serial,kind,at:performance.now(),code:event?.code??null,
        trusted:event?.isTrusted??null,repeat:event?.repeat??null,
        cue:coach?.textContent??'',visible:!!rect?.width&&!!rect?.height&&
          style?.visibility==='visible'&&!coach?.closest('[hidden]'),
        tick:report?.latest?.tick??null,actor:report?.latest?.players?.[0]??null,
        target:report?.latest?.players?.[1]??null,
        policy:report?.metadata?.kineticPolicy??null};
      rows.push(row);
      if(rows.length>600)rows.shift();
      if(kind==='cue'&&armed!==null&&row.visible&&row.actor?.mode==='dodge'&&
          row.cue==='Queue Punch or Kick'){
        const attempt=armed;armed=null;
        void window.frwfNotifyKineticCue({attempt,sample:row}).catch(error=>{
          rows.push({serial:++serial,kind:'notification-error',error:error.message});
        });
      }
    };
    const key=event=>{if(['KeyQ','KeyK'].includes(event.code))sample('keydown',event);};
    const observer=new MutationObserver(()=>sample('cue'));
    observer.observe(coach,{childList:true,characterData:true,subtree:true});
    window.addEventListener('keydown',key,true);
    window.frwfKineticJourney={read:()=>structuredClone(rows),arm:attempt=>{armed=attempt;},
      disarm:()=>{armed=null;},stop:()=>{
      armed=null;observer.disconnect();window.removeEventListener('keydown',key,true);
    }};
    sample('installed');
  });
}

async function nativeCueDriver(page){
  const pending=new Map();
  // A pre-armed notification removes a poll/result round trip from the short
  // cue window. The assertion still judges the cue at actual native keydown.
  await page.exposeBinding('frwfNotifyKineticCue',(source,notification)=>{
    if(source.page!==page||source.frame!==page.mainFrame())return;
    const reply=pending.get(notification.attempt);
    if(!reply)return;
    pending.delete(notification.attempt);
    clearTimeout(reply.timer);
    reply.attempt.cueNotification=notification;
    reply.flight=page.keyboard.press('k');
    void reply.flight.then(reply.resolve,reply.reject);
  });
  return async attempt=>{
    let reply;
    const delivered=new Promise((resolve,reject)=>{
      reply={attempt,resolve,reject,flight:null,arming:null,timer:null};
      pending.set(attempt.number,reply);
      reply.timer=setTimeout(()=>reject(new Error('No cue-triggered native reply within the observation budget')),
        software?12000:6000);
    });
    reply.arming=(async()=>{
      await page.evaluate(number=>window.frwfKineticJourney.arm(number),attempt.number);
      await page.keyboard.down('q');
    })();
    try{
      await Promise.all([delivered,reply.arming]);
    }finally{
      clearTimeout(reply.timer);pending.delete(attempt.number);
      await reply.arming.catch(error=>{attempt.armingError=error.message;});
      if(reply.flight)await reply.flight.catch(error=>{attempt.deliveryError=error.message;});
      await page.keyboard.up('q');
      await page.keyboard.up('k');
      await page.evaluate(()=>window.frwfKineticJourney.disarm());
    }
  };
}

async function capture(page,info,log,attempts,accepted){
  const before=await report(page).catch(error=>({readError:error.message}));
  const graphics=await page.evaluate(()=>{
    const canvas=document.querySelector('#arena'),gl=canvas?.getContext('webgl2');
    const debug=gl?.getExtension('WEBGL_debug_renderer_info');
    return {renderer:gl?.getParameter(debug?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)??null,
      canvasWidth:canvas?.width??null,canvasHeight:canvas?.height??null,
      devicePixelRatio:window.devicePixelRatio,userAgent:navigator.userAgent};
  }).catch(error=>({readError:error.message}));
  const payload={...readSourceIdentity(),browser:page.context().browser()?.version(),
    viewport:page.viewportSize(),softwareCompositor:software,graphics,
    input:'ordinary match-desk clicks; held native Q and a one-shot cue notification to the Node driver for native K',
    clock:'real browser performance.now(); no clock installation or advancement',
    attempts,accepted,...log,observers:before,screenshotError:null,afterTick:null};
  try{
    await info.attach('kinetic-response',{body:await page.screenshot({timeout:software?30000:10000}),contentType:'image/png'});
  }catch(error){payload.screenshotError=error.message;}
  payload.afterTick=(await report(page).catch(()=>null))?.gameplay?.latest?.tick??null;
  await info.attach('kinetic-response-evidence',{body:JSON.stringify(payload,null,2),contentType:'application/json'});
}

async function startLocal(page){
  await page.goto('/?gameplayEvidence=1&visualAudit=1');
  await page.locator('#controls').click();
  await page.locator('#graphics').selectOption('performance');
  await page.locator('#entrances').uncheck();
  await page.locator('#close-help').click();
  await openDeskSection(page,"custom-match");
  await page.locator('[data-mode="singles"]').click();
  await page.locator('#venue').selectOption('dome');
  await page.locator('#player').selectOption('chad');
  await page.locator('#opponent').selectOption('dale');
  await page.locator('#difficulty').selectOption('rookie');
  await observeCues(page);
  await page.locator('#start').click();
  await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
  await expect(page.locator('#intro')).toBeHidden();
  await expect(page.locator('#pace')).toHaveText('1×');
  await expect.poll(async()=>(await report(page)).gameplay?.totalFrames??0,poll).toBeGreaterThan(0);
  const initial=await report(page);
  expect(initial.gameplay.metadata).toMatchObject({rules:39,mode:'singles',venue:'dome',kineticPolicy:'timing-v3'});
  expect(initial.gameplay.latest.phase).toBe('live');
  await expect(page.locator('#coach')).toBeVisible();
  return initial;
}

test('real-clock local Dodge cue admits one queued Kick with its own rendered outcome',async({page},info)=>{
  test.setTimeout(software?360000:180000);
  const log=monitor(page),attempts=[];
  let accepted=null;
  try{
    const sendReply=await nativeCueDriver(page);
    await startLocal(page);
    // A CPU interruption or a missed six-tick window is a retained attempt,
    // never a passing substitute for the queued, rendered reply required below.
    for(let number=1;number<=6&&!accepted;number++){
      const attempt={number,status:'waiting',before:null,cue:null,after:null};
      attempts.push(attempt);
      await expect.poll(async()=>{
        const r=(await report(page)).gameplay,[a,b]=r.latest.players;
        return r.latest.phase==='live'&&a.mode==='ready'&&a.stamina>=12&&
          !a.outside&&!b.outside&&!b.eliminated&&upright.has(b.mode);
      },poll).toBe(true);
      const before=await report(page);
      attempt.before={tick:before.gameplay.latest.tick,seq:sequence(before),
        actor:before.gameplay.latest.players[0],target:before.gameplay.latest.players[1],
        traceSerial:before.trace.at(-1)?.serial??0,visual:strikeBaseline(before.visual)};
      try{
        await sendReply(attempt);
      }catch(error){
        attempt.status='cue notification did not deliver a native reply';attempt.error=error.message;
        const missed=await report(page);
        attempt.after={tick:missed.gameplay.latest.tick,receipts:missed.gameplay.receipts.filter(r=>r.slot===0&&r.seq>attempt.before.seq),
          trace:missed.trace.filter(r=>r.serial>attempt.before.traceSerial)};
        continue;
      }
      // Notification does not qualify the attempt. The capture listener must
      // still observe that same visible cue and Dodge at native key delivery.
      let after;
      await expect.poll(async()=>{
        after=await report(page);
        return after.gameplay.receipts.some(r=>r.slot===0&&r.seq>attempt.before.seq&&r.act==='kick'&&
          ['started','rejected','canceled','expired'].includes(r.status));
      },poll).toBe(true);
      const receipts=after.gameplay.receipts.filter(r=>r.slot===0&&r.seq>attempt.before.seq&&r.act==='kick');
      const trace=after.trace.filter(r=>r.serial>attempt.before.traceSerial);
      const keys=trace.filter(r=>r.kind==='keydown'&&r.code==='KeyK');
      expect(keys).toHaveLength(1);
      expect(keys[0]).toMatchObject({trusted:true,repeat:false,policy:'timing-v3'});
      attempt.cue=keys[0];attempt.after={tick:after.gameplay.latest.tick,receipts,trace};
      const queued=receipts.filter(r=>r.status==='queued'),starts=receipts.filter(r=>r.status==='started');
      expect(starts.length,'one physical Kick must never start twice').toBeLessThanOrEqual(1);
      if(queued.length!==1||starts.length!==1||keys[0].cue!=='Queue Punch or Kick'||
          !keys[0].visible||keys[0].actor?.mode!=='dodge'){
        attempt.status='reply not admitted inside the displayed Dodge window';
        continue;
      }
      const started=starts[0];
      expect(queued[0]).toMatchObject({pressId:started.pressId,reason:'recovery'});
      expect(receipts.map(r=>r.status)).toEqual(['queued','started']);
      expect(started.pressedAt).toBe(queued[0].tick);
      expect(started.tick).toBeGreaterThan(queued[0].tick);
      expect(started.tick-queued[0].tick).toBeLessThanOrEqual(6);
      let rendered,move,outcomes;
      try{
        await expect.poll(async()=>{
          after=await report(page);
          rendered=freshStrike(after.visual,attempt.before.visual,'kick');
          move=observedMove(after.gameplay,{slot:0,move:started.move,afterTick:started.tick});
          outcomes=after.gameplay.events.filter(e=>(e.attacker??e.slot)===0&&e.move===started.move&&e.t>=started.tick&&e.outcome);
          return rendered?.pressId===started.pressId&&move?.started.pressId===started.pressId&&
            move.frames>=2&&move.articulation>.02&&outcomes.length>0;
        },poll).toBe(true);
      }catch(error){
        attempt.status='queued reply lacked complete rendered outcome';attempt.error=error.message;
        attempt.rendered=rendered;attempt.motion=move;attempt.outcomes=outcomes;
        continue;
      }
      expect(outcomes).toHaveLength(1);
      expect(outcomes[0].defender??outcomes[0].target).toBe(1);
      expect(['hit','block','miss','short','evade','evaded','dodge','whiff']).toContain(outcomes[0].outcome);
      if(!['hit','block'].includes(outcomes[0].outcome))expect(outcomes[0].loss??0).toBe(0);
      expect(after.gameplay.receipts.filter(r=>r.slot===0&&r.pressId===started.pressId&&r.status==='started')).toHaveLength(1);
      expect(after.visual.rows.filter(r=>r.status==='started'&&r.actionInstance===started.actionInstance)).toHaveLength(1);
      attempt.status='qualified';
      accepted={number,queued:queued[0],started,rendered,motion:move,outcome:outcomes[0],
        keyDelivery:keys[0],policy:after.gameplay.metadata.kineticPolicy};
    }
    expect(accepted,'No real-clock attempt satisfied the displayed cue, queued receipt, distinct motion and outcome; '+
      JSON.stringify(attempts.map(a=>({number:a.number,status:a.status})))).not.toBeNull();
    const final=await report(page),r=final.gameplay;
    expect(final.pace).toBe('1×');
    expect(r.metadata.kineticPolicy).toBe('timing-v3');
    expect(r.invalid,JSON.stringify(r.issues)).toBe(0);
    expect(final.visual.invalid).toBe(0);
    expect(r.faults).toEqual([]);expect(log.errors).toEqual([]);expect(log.assets).toEqual([]);
    expect(log.logs.filter(l=>/FRWF runtime fault|shader error|error compiling|validate_status/i.test(l.text))).toEqual([]);
    expect(r.impactIntegrity.duplicates).toBe(0);
    expect(r.impactIntegrity.invalidLoss).toBe(0);
    expect(r.impactIntegrity.lossOnMiss).toBe(0);
  }finally{
    await capture(page,info,log,attempts,accepted);
    await page.evaluate(()=>window.frwfKineticJourney?.stop()).catch(()=>{});
  }
});
