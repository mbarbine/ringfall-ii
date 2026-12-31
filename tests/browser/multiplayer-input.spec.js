// tests/browser/multiplayer-input.spec.js
// Verify native desktop and touch input against the real v4 room authority.
import {test,expect} from '@playwright/test';
import {readFrame} from '../../src/broadcast.js';
import {roomMotionView} from '../../src/room-input-readout.js';
import {readSourceIdentity} from './source-identity.mjs';
import {fresh,save,json} from '../../tools/dockyard/workspace.mjs';
import {join} from 'node:path';
import {nativeFocus} from './native-focus.mjs';
import {installDeliveryProbe} from './room-delivery.mjs';
import {watchGraphics,registerGraphicsEvents,captureGraphics} from './room-graphics-observer.mjs';
import {socketCadence} from '../../tools/renaissance/room-cadence.mjs';
import {watchRoomClient} from '../../tools/renaissance/room-client-clock.mjs';

// An automatic browser trace or failure screenshot can include a host URL,
// invite or rotating resume ticket. Retain only the scoped observations below.
test.use({viewport:{width:1280,height:800},deviceScaleFactor:1,reducedMotion:'no-preference',
  trace:'off',screenshot:'off'});

function observeRoom(page) {
  const observation={cadence:socketCadence(),seat:null,connections:0,sent:[],inputOrder:[],decisions:[],errors:[],transport:[],samples:0,latest:null,lastFrames:[]};
  page.on('pageerror',error=>observation.errors.push(String(error)));
  page.on('crash',()=>observation.errors.push('Browser page crashed'));
  page.on('websocket',socket=>{
    const url=new URL(socket.url());
    if(!url.pathname.startsWith('/api/rooms/'))return;
    observation.connections++;
    observation.transport.push({event:'connected',at:Date.now()});
    observation.protocol=url.searchParams.get('v');
    socket.on('socketerror',error=>observation.transport.push({event:'socket-error',error:String(error),at:Date.now()}));
    socket.on('close',()=>observation.transport.push({event:'closed',at:Date.now()}));
    socket.on('framesent',({payload})=>{
      const value=JSON.parse(String(payload));
      if(Number.isSafeInteger(value.seq))observation.inputOrder.push({at:Date.now(),seq:value.seq,
        neutral:value.neutral===true,act:value.act??null});
      if(observation.inputOrder.length>256)observation.inputOrder.shift();
      if(value.act)observation.sent.push({sentAt:Date.now(),act:value.act,pressId:value.pressId,seq:value.seq});
    });
    socket.on('framereceived',({payload})=>{
      const value=JSON.parse(String(payload));
      if(['seat','start','lobby','connection','error'].includes(value.type))
        observation.transport.push({event:value.type,at:Date.now(),slot:value.slot,waiting:value.waiting,
          count:value.count,total:value.total,resumed:value.resumed,error:value.error});
      if(value.type==='seat')observation.seat=value.slot;
      if(value.type==='start'||value.type==='frame')observation.latest=value.match;
      if(value.type==='sample'&&observation.latest)observation.latest=readFrame(observation.latest,value.frame);
      const frame=observation.latest;
      const ownReceipts=roomMotionView(frame,observation.seat)?.inputReceipts;
      if(['start','frame','sample'].includes(value.type)&&frame){
        const at=performance.timeOrigin+performance.now();
        observation.cadence.frame(at,frame.tick);
        observation.localClock?.(frame.tick,at);
        observation.samples++;
        observation.lastFrames.push({type:value.type,receivedAt:Date.now(),tick:frame.tick,viewer:frame.viewer,
          phase:frame.phase,ownMode:frame.players[observation.seat]?.mode,
          ownReceipts});
        if(observation.lastFrames.length>10)observation.lastFrames.shift();
      }
      if(!frame||frame.viewer!==observation.seat)return;
      for(const row of ownReceipts??[]) {
        if(!observation.decisions.some(prior=>prior.seq===row.seq))observation.decisions.push({...row});
      }
    });
  });
  return observation;
}

async function quality(page,profile='cinema') {
  await page.locator('#controls').click();
  await page.locator('#graphics').selectOption(profile);
  await page.getByRole('checkbox',{name:'Reduce motion and disable flashes',exact:true}).uncheck();
  await page.getByRole('checkbox',{name:'Wrestler entrances',exact:true}).uncheck();
  await page.getByRole('checkbox',{name:'Show frame time, input queue and press to pose',exact:true}).check();
  await page.getByRole('button',{name:'Back',exact:true}).click();
}

// Keep both real connections, touch dispatch and the browser's event loop.
// Delay only callbacks registered by this page, including the already queued
// frame. The outer safety timer always releases the page on a failed check.
function installFrameHold(){
  const request=window.requestAnimationFrame.bind(window);
  const cancel=window.cancelAnimationFrame.bind(window);
  const queued=new Map();
  let armed=false,active=false,start=null,skipped=0;
  window.requestAnimationFrame=callback=>{
    const id=request(function deliver(t){
      if(active){
        skipped++;
        queued.set(id,request(deliver));
        return;
      }
      queued.delete(id);
      callback(t);
    });
    return id;
  };
  window.cancelAnimationFrame=id=>{
    cancel(queued.get(id)??id);
    queued.delete(id);
  };
  addEventListener('pointerdown',e=>{
    if(!armed || e.pointerType!=='touch')return;
    armed=false;active=true;start=performance.now();
    setTimeout(()=>{active=false;},3000);
  },true);
  window.holdDisplay={
    arm(){armed=true;},
    release(){
      const observation={active,start,skipped,end:performance.now()};
      active=false;
      return observation;
    }
  };
}

function installRoomPad(){
  const pad={id:'Local controller',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],
    buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
}

async function attack(page,observation,{touch=false,act='punch',gamepad=false,concurrent=false}={}) {
  if(!concurrent)await page.bringToFront();
  const before=observation.sent.length;
  if(gamepad)await page.evaluate(button=>new Promise(resolve=>{
    const b=navigator.getGamepads()[0].buttons[button];
    b.pressed=true;b.value=1;
    setTimeout(()=>{b.pressed=false;b.value=0;resolve();},85);
  }),act==='punch'?0:1);
  else if(touch)await page.getByRole('button',{name:act==='punch'?'Punch':'Kick',exact:true}).tap();
  else await page.keyboard.press(act==='punch'?'j':'k');
  await expect.poll(()=>observation.sent.length,{timeout:10000}).toBeGreaterThan(before);
  const edge=observation.sent[before];
  expect(edge.act).toBe(act);expect(Number.isSafeInteger(edge.pressId)).toBe(true);
  await expect.poll(()=>observation.decisions.find(row=>row.pressId===edge.pressId&&
    ['started','rejected','canceled','expired'].includes(row.status)),{timeout:10000}).toBeTruthy();
  const decision=observation.decisions.find(row=>row.pressId===edge.pressId&&
    ['started','rejected','canceled','expired'].includes(row.status));
  if(decision.status==='started'){
    // The server can acknowledge an attack the renderer never submitted.
    // Keep the seat foregrounded through recovery and inspect that edge.
    let presented;
    await expect.poll(async()=>{
      presented=await page.evaluate(id=>window.frwfCombatTrace()?.rows.find(r=>r.pressId===id),edge.pressId);
      return presented?.end?.mode;
    },{timeout:15000}).toBe('ready');
    expect(presented.seat).toBe(observation.seat);
    expect(presented.input.device).toBe(gamepad?'gamepad':touch?'touch':'keyboard');
    expect(presented.start.instance).toBe(decision.actionInstance);
    expect(presented.start.tick).toBe(decision.tick);
    expect(presented.presentation?.frames).toBeGreaterThanOrEqual(2);
    expect(presented.presentation?.motionM).toBeGreaterThan(.02);
    expect(presented.results).toHaveLength(1);
    const result=presented.results[0];
    expect(observation.latest.events.find(e=>e.n===result.n)).toMatchObject({
      attacker:observation.seat,move:decision.move,t:result.tick,outcome:result.outcome
    });
    expect(result.outcome).toBe('short');
    expect(result.hud).toMatchObject({outcome:result.outcome,visible:true});
    expect(result).not.toHaveProperty('reaction');
  }
  return decision;
}

const seatReport=page=>page.evaluate(()=>({
  trace:window.frwfCombatTrace?.(),liveness:window.frwfGameplayEvidence?.(true)?.liveness,
  arenaAvailable:window.frwfArenaEvidence?.()!=null
})).catch(()=>null);
async function exerciseRoomInputs({page:host,browser,baseURL},info,{requireLobbyBlur,mobileHost=false,overrides,delayed=false,padSeat=null,frameHold=false}) {
  test.skip(process.env.FRWF_STATIC_PREVIEW==='1','Requires the real local Worker and two WebSockets.');
  const mixed=padSeat!==null,mobileGuest=!mixed&&!mobileHost;
  const guestContext=await browser.newContext({baseURL,viewport:mobileGuest?{width:390,height:844}:{width:1280,height:800},
    deviceScaleFactor:1,isMobile:mobileGuest,hasTouch:mobileGuest,reducedMotion:'no-preference'});
  const guest=await guestContext.newPage(),hostRoom=observeRoom(host),guestRoom=observeRoom(guest);
  const results=[];
  const focusBackend={browser:browser.browserType().name(),requireLobbyBlur,forcedFocusDisabledFor:[],
    before:null,after:null};
  const both=fn=>Promise.all([host,guest].map(fn));
  try {
    if(delayed)await both(p=>p.addInitScript(installDeliveryProbe));
    if(frameHold)await guest.addInitScript(installFrameHold);
    if(mixed)await [host,guest][padSeat].addInitScript(installRoomPad);
    await host.goto('/?mode=online&combatTrace=1&gameplayEvidence=1#custom-match');
    await quality(host);
    await host.locator('#player').selectOption(mobileHost?'holly_claw':'chad');
    await host.locator('#opponent').selectOption('dale');
    await host.locator('#venue').selectOption('dome');
    await host.locator('#start').click();
    await expect(host.locator('#overlay-title')).toHaveText('Waiting for opponent',{timeout:30000});
    const invite=await host.locator('#overlay-text').innerText();
    // The waiting overlay appears before the socket is admitted.
    await expect.poll(()=>hostRoom.seat,{timeout:10000}).toBe(0);
    if(requireLobbyBlur) {
      // A second incognito context can be a separate native window. Switch
      // the actual host tab before joining from the independent touch guest.
      focusBackend.initialOverridesDisabled=overrides();
      focusBackend.forcedFocusDisabledFor.push('host','guest');
      await host.bringToFront();
      focusBackend.before=await host.evaluate(()=>({focused:document.hasFocus(),visibility:document.visibilityState}));
      expect(focusBackend.before.focused).toBe(true);
      const beforeBlur=hostRoom.inputOrder.length;
      const blank=await host.context().newPage();
      try{
        await blank.bringToFront();
        await expect.poll(async()=>{
          focusBackend.after=await host.evaluate(()=>({focused:document.hasFocus(),visibility:document.visibilityState}));
          return {focused:focusBackend.after.focused,neutral:hostRoom.inputOrder.slice(beforeBlur).some(row=>row.neutral)};
        },{timeout:10000}).toEqual({focused:false,neutral:true});
      }finally{await blank.close();}
      await host.bringToFront();
      await expect.poll(()=>host.evaluate(()=>document.hasFocus())).toBe(true);
    }
    await guest.goto('/');
    await quality(guest);
    const joining=new URL(invite);
    joining.searchParams.set('combatTrace','1');
    joining.searchParams.set('gameplayEvidence','1');
    await guest.goto(joining.href);
    await host.bringToFront();
    await expect(host.locator('#overlay')).toBeHidden({timeout:60000});
    expect(hostRoom.seat).toBe(0);expect(hostRoom.protocol).toBe('4');
    if(delayed){
      // Start this separate post-admission comparison only once each
      // displayed match owns its seat. The ordinary immediate case below
      // continues to exercise host input during the other page's load.
      await expect(guest.locator('#overlay')).toBeHidden({timeout:60000});
      await both(p=>p.evaluate(()=>window.roomDelivery.begin()));
    }
    if(mixed){
      await expect(guest.locator('#overlay')).toBeHidden({timeout:60000});
      expect(guestRoom.seat).toBe(1);expect(guestRoom.protocol).toBe('4');
      // Each context owns an independent controller sample or keyboard edge.
      // Only the real server decides whether and when the two actions overlap.
      for(let cycle=0;cycle<3;cycle++){
        const act=cycle===1?'kick':'punch';
        const outcomes=await Promise.allSettled([host,guest].map((page,i)=>
          attack(page,[hostRoom,guestRoom][i],{act,gamepad:i===padSeat,concurrent:true})));
        const failed=outcomes.find(o=>o.status==='rejected');
        if(failed)throw failed.reason;
        const [a,b]=outcomes.map(({value:decision},seat)=>{
          results.push({cycle,seat,input:seat===padSeat?'gamepad':'keyboard',decision});
          expect(decision.status).toBe('started');
          return decision;
        });
        const traces=await both(seatReport);
        const ends=traces.map((r,i)=>r.trace.rows.find(x=>x.pressId===[a,b][i].pressId).end.tick);
        expect(Math.max(a.tick,b.tick)).toBeLessThan(Math.min(...ends));
      }
      for(const observation of [hostRoom,guestRoom])
        expect(observation.inputOrder.every((row,i,rows)=>!i||row.seq>rows[i-1].seq)).toBe(true);
    }else{
      // A ready host must retain the first edge while the phone is still loading.
      const firstHost=await attack(host,hostRoom,{touch:mobileHost});
      results.push({cycle:0,seat:0,input:mobileHost?'touch':'keyboard',decision:firstHost});
      expect(firstHost.status,JSON.stringify(firstHost)).toBe('started');
      expect(hostRoom.inputOrder.every((row,index,rows)=>!index||row.seq>rows[index-1].seq)).toBe(true);
      await guest.bringToFront();
      await expect(guest.locator('#overlay')).toBeHidden({timeout:60000});
      expect(guestRoom.seat).toBe(1);expect(guestRoom.protocol).toBe('4');
      const firstGuest=await attack(guest,guestRoom,{touch:!mobileHost});
      results.push({cycle:0,seat:1,input:mobileHost?'keyboard':'touch',decision:firstGuest});
      expect(firstGuest.status,JSON.stringify(firstGuest)).toBe('started');
      // Standing at the opening distance still starts a complete, honest miss.
      for(let cycle=1;cycle<3;cycle++) {
        for(const [page,room,touch] of [[host,hostRoom,mobileHost],[guest,guestRoom,!mobileHost]]) {
          await expect.poll(()=>room.latest?.players[room.seat]?.mode,{timeout:10000}).toBe('ready');
          const hold=frameHold&&page===guest&&cycle===1;
          if(hold)await page.evaluate(()=>window.holdDisplay.arm());
          const decision=await attack(page,room,{touch,act:cycle===1?'kick':'punch'});
          if(hold){
            const interval=await page.evaluate(()=>window.holdDisplay.release());
            const observed=(await seatReport(page)).trace.rows.find(r=>r.pressId===decision.pressId);
            expect(interval.active).toBe(true);
            expect(interval.skipped).toBeGreaterThan(1);
            expect(observed.start.atMs).toBeGreaterThanOrEqual(interval.start);
            expect(observed.presentation.atMs).toBeLessThan(interval.end);
            expect(observed.end.atMs).toBeLessThan(interval.end);
            await info.attach('held-guest-display',{body:JSON.stringify(interval),contentType:'application/json'});
          }
          results.push({cycle,seat:room.seat,input:touch?'touch':'keyboard',decision});
          expect(decision.status,JSON.stringify(decision)).toBe('started');
        }
      }
    }
    if(delayed){
      await both(p=>p.evaluate(()=>window.roomDelivery.end()));
      for(const p of [host,guest]){
        await p.bringToFront();
        await p.waitForFunction(()=>{
          const r=window.roomDelivery.read();
          return !r.pending&&r.clean>=2&&r.through>r.latest;
        },null,{timeout:15000});
        const r=await p.evaluate(()=>window.roomDelivery.read());
        expect(r).toMatchObject({rewinds:0,mismatch:0,overflow:0,pending:0});
        expect(r.scheduled).toBe(r.received-r.dropped+r.duplicates);
        expect(r.delivered).toBe(r.scheduled);
        for(const key of ['advanced','dropped','duplicates','late'])expect(r[key],key).toBeGreaterThan(0);
        expect(r.minDelayMs).toBeGreaterThanOrEqual(245);
        expect(r.maxDelayMs).toBeGreaterThanOrEqual(370);
      }
    }
    expect(hostRoom.sent).toHaveLength(3);expect(guestRoom.sent).toHaveLength(3);
    expect(hostRoom.sent.map(edge=>edge.pressId)).toEqual(guestRoom.sent.map(edge=>edge.pressId));
    expect(hostRoom.errors).toEqual([]);expect(guestRoom.errors).toEqual([]);
    await expect(host.locator('#graphics')).toHaveValue('cinema');
    await expect(guest.locator('#graphics')).toHaveValue('cinema');
    for(const [page,seat] of [[host,0],[guest,1]]){
      const report=await seatReport(page);
      expect(report.trace).toMatchObject({room:true,seat,invalid:0});
      expect(report.trace.rows).toHaveLength(3);
      expect(report.arenaAvailable).toBe(false);
      expect(report.liveness.channels.authority.advances).toBeGreaterThan(2);
      expect(report.liveness.channels.render.advances).toBeGreaterThan(2);
    }
  }finally{
    await info.attach('two-seat-input-decisions',{body:JSON.stringify({source:readSourceIdentity(),
      mobileHost,hostEvidence:await seatReport(host),guestEvidence:await seatReport(guest),
      scenario:frameHold?'touch-guest-frame-hold':mixed?'overlapping-controller-'+padSeat:delayed?'delayed-sample-callbacks':requireLobbyBlur?'lobby-focus-loss':'immediate-join',
      ...(delayed?{delivery:await both(p=>p.evaluate(()=>window.roomDelivery?.read()).catch(()=>null))}:{}),
      scope:frameHold?'Local Worker and touch guest with animation callbacks withheld during the second press. No physical scanout claim.':
        mixed?'Local Worker, virtual standard gamepad and Chromium keyboard in independent desktop contexts.':
        delayed?'Local Worker, delayed, dropped, duplicated and out-of-order compact sample callbacks. Commands unchanged. Browser touch emulation.':
        requireLobbyBlur
        ?'Real local Worker with genuine lobby focus loss and a new neutral release, independent keyboard/touch browser contexts. No native GPU or physical phone claim.'
        :'Real local Worker immediate join with independent keyboard/touch browser contexts. No prior-blur, neutral-release recovery, native GPU or physical phone acceptance claim.',
      focusBackend,results,host:{seat:hostRoom.seat,protocol:hostRoom.protocol,sent:hostRoom.sent,inputOrder:hostRoom.inputOrder,decisions:hostRoom.decisions,errors:hostRoom.errors,transport:hostRoom.transport,samples:hostRoom.samples,lastFrames:hostRoom.lastFrames},
      guest:{seat:guestRoom.seat,protocol:guestRoom.protocol,sent:guestRoom.sent,inputOrder:guestRoom.inputOrder,decisions:guestRoom.decisions,errors:guestRoom.errors,transport:guestRoom.transport,samples:guestRoom.samples,lastFrames:guestRoom.lastFrames}},null,2),contentType:'application/json'});
    await guestContext.close();
  }
}

test('desktop host and mobile guest can both attack through independent v4 connections',async({baseURL,launchOptions,headless},info)=>{
  test.skip(process.env.FRWF_STATIC_PREVIEW==='1','Requires the real local Worker and two WebSockets.');
  await nativeFocus({...launchOptions,headless},async(browser,overrides)=>{
    const context=await browser.newContext({baseURL,viewport:{width:1280,height:800},
      deviceScaleFactor:1,reducedMotion:'no-preference'});
    try{
      const page=await context.newPage();
      await exerciseRoomInputs({page,browser,baseURL},info,{requireLobbyBlur:true,overrides});
    }finally{await context.close();}
  });
});

test('desktop host and mobile guest can both attack immediately after joining',async({page,browser,baseURL},info)=>{
  await exerciseRoomInputs({page,browser,baseURL},info,{requireLobbyBlur:false});
});

test('a touch guest still submits its kick while animation callbacks are withheld',async({page,browser,baseURL},info)=>{
  await exerciseRoomInputs({page,browser,baseURL},info,{requireLobbyBlur:false,frameHold:true});
});

test('desktop host and touch guest paint through delayed and reordered room samples',async({page,browser,baseURL},info)=>{
  await exerciseRoomInputs({page,browser,baseURL},info,{requireLobbyBlur:false,delayed:true});
});

for(const padSeat of [0,1])test('overlapping keyboard and gamepad in room seat '+padSeat,async({page,browser,baseURL},info)=>{
  await exerciseRoomInputs({page,browser,baseURL},info,{requireLobbyBlur:false,padSeat});
});

test.describe('touch host',()=>{
  test.use({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});
  test('mobile host and desktop guest each present their own room attacks and recover',async({page,browser,baseURL},info)=>{
    await exerciseRoomInputs({page,browser,baseURL},info,{requireLobbyBlur:false,mobileHost:true});
  });
  test('touch host and desktop guest paint through delayed and reordered room samples',async({page,browser,baseURL},info)=>{
    await exerciseRoomInputs({page,browser,baseURL},info,{requireLobbyBlur:false,mobileHost:true,delayed:true});
  });
});

// A separate, deliberate soak. One untimed room, 36,000+ live ticks AND at
// least 600 real seconds after both clients paint. Never extend a match by
// writing health, reseeding, resetting a clock or changing the rules.
if(process.env.FRWF_BRAWL_OUT)test('ten-minute uninterrupted private Brawl',async({page:host,browser,baseURL})=>{
  test.setTimeout(845000);
  const identity=readSourceIdentity();
  expect(identity.dirty).toBe(false);
  expect(identity.gitHead).toMatch(/^[0-9a-f]{40}$/);
  expect(new URL(baseURL).hostname).toBe('127.0.0.1');
  expect(process.env.FRWF_STATIC_PREVIEW).not.toBe('1');
  const dir=await fresh(process.env.FRWF_BRAWL_OUT);
  const guest=await browser.newPage({baseURL,viewport:{width:960,height:540},deviceScaleFactor:1});
  const pages=[host,guest],rooms=pages.map(observeRoom),clocks=[];
  const data={kind:'renaissance-brawl',schema:1,revision:identity.gitHead,quality:'auto',
    venue:'dome',authorityHz:60,input:'Two browser keyboards',format:'brawl',browser:browser.version(),
    passed:false,startedAt:new Date().toISOString(),clients:pages.map(()=>({samples:[],errors:0}))};
  const beat=async page=>page.evaluate(()=>{
    const r=window.frwfGameplayEvidence(true),t=window.frwfCombatTrace();
    // Full arena evidence is deliberately local only. Count the admitted
    // render submissions and separately require advancing pose time. The
    // room observer below checks phase on the real socket projection.
    const {channels,active}=r.liveness,render=channels.render;
    const service=Object.fromEntries(Object.entries(channels).map(([k,c])=>[k,{
      samples:c.samples,advances:c.advances,age:c.ageMs,stale:c.progressAgeMs,
      maxGap:c.maxGapMs,maxStale:c.maxProgressGapMs}]));
    return {seat:t.seat,card:t.card,tick:t.lastTick,active,room:t.room,service,wall:Date.now(),
      frames:render.samples,advances:render.advances,
      invalid:r.invalid+t.invalid+window.frwfVisualAudit().invalid,faults:r.faults.length,
      heap:performance.memory?.usedJSHeapSize??null,visible:!document.hidden,
      maxGapMs:Math.max(...Object.values(channels).flatMap(c=>
        [c.maxGapMs,c.maxProgressGapMs,c.ageMs??0,c.progressAgeMs??0])),losses:r.graphics.losses,
      immediateMs:t.immediateStrikeP95Ms,starts:t.startSamples,
      painted:t.rows.some(x=>x.start&&x.presentation?.frames>=2&&x.presentation.motionM>.02)};
  });
  try{
    for(const [i,p] of pages.entries()){
      if(process.env.FRWF_ROOM_CLIENT_CLOCK==='1')clocks.push(await watchRoomClient(p,rooms[i]));
      p.on('pageerror',()=>data.clients[i].errors++);
      p.on('crash',()=>data.clients[i].errors++);
    }
    await host.goto('/?mode=online&combatTrace=1&gameplayEvidence=1#custom-match');
    await quality(host,data.quality);
    for(const [id,value] of Object.entries({venue:'dome',player:'chad',opponent:'dale',format:'brawl'}))
      await host.locator('#'+id).selectOption(value);
    await host.locator('#start').click();
    await expect.poll(()=>rooms[0].seat,{timeout:20000}).toBe(0);
    const invite=new URL(await host.locator('#overlay-text').innerText());
    expect(invite.origin===new URL(baseURL).origin).toBe(true);
    invite.searchParams.set('combatTrace','1');invite.searchParams.set('gameplayEvidence','1');
    await guest.goto('/');await quality(guest,data.quality);await guest.goto(invite.href);
    for(const page of pages)await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
    for(const r of rooms)await expect.poll(()=>r.latest?.options.format,{timeout:20000}).toBe('brawl');
    for(const page of pages)await expect.poll(async()=>{
      const s=await beat(page);
      return s.room&&s.active&&s.advances>0&&s.tick>0;
    },{timeout:20000}).toBe(true);
    const start=performance.now(),advanced=[start,start],painted=[start,start];
    let round=0;
    for(;;){
      const observations=await Promise.all(pages.map(beat)),now=performance.now();
      const ms=now-start;
      for(const [i,s] of observations.entries()){
        const c=data.clients[i],r=rooms[i],prev=c.samples.at(-1);
        c.samples.push({ms,...s,wireTick:r.latest.tick,phase:r.latest.phase,messages:r.samples});
        if(!prev||s.tick>prev.tick)advanced[i]=now;
        if(!prev||s.advances>prev.advances)painted[i]=now;
        const problem=s.seat!==i||c.errors||r.errors.length||s.invalid||s.faults||s.losses||
          r.connections!==1||r.latest.phase!=='live'||!s.active||!s.room||!s.visible||
          !Number.isSafeInteger(s.tick)||!Number.isFinite(s.maxGapMs)||
          prev&&(s.tick<prev.tick||s.card!==prev.card||s.frames<prev.frames||
            s.advances<prev.advances||r.latest.tick<prev.wireTick)||
          s.maxGapMs>=5000||now-advanced[i]>=5000||now-painted[i]>=5000||prev&&ms-prev.ms>=5000;
        if(problem)throw Error('Lost Brawl continuity on seat '+i+' after '+Math.round(ms)+' ms');
      }
      if(round%30===0)console.log('Brawl active seconds',Math.round(ms/1000),'ticks',...observations.map(s=>s.tick));
      if(ms>=600000&&data.clients.every(c=>c.samples.at(-1).tick-c.samples[0].tick>=36000))break;
      // Keep both players engaged with legal edges at distance. Once a minute
      // step in behind guard, trade one strike and back out to avoid a KO.
      const i=round%2,a=pages[i],b=pages[1-i],f=rooms[0].latest.players;
      const distance=Math.hypot(f[0].x-f[1].x,f[0].z-f[1].z);
      const inward=f[i].x<f[1-i].x?'d':'a',outward=inward==='d'?'a':'d';
      if(round%60<4&&distance>1.21){
        await a.keyboard.down(inward);await a.waitForTimeout(164);await a.keyboard.up(inward);
      }else if(round%60>6&&distance<3.2){
        await a.keyboard.down(outward);await a.waitForTimeout(171);await a.keyboard.up(outward);
      }else{
        await b.keyboard.down('i');
        try{await a.keyboard.press(['k','j','j','k','h','t','k','j'][round%8]);await a.waitForTimeout(480);}
        finally{await b.keyboard.up('i');}
      }
      await a.waitForTimeout(570);round++;
    }
    for(const [i,c] of data.clients.entries()){
      const first=c.samples[0],last=c.samples.at(-1);
      c.fps=1000*(last.frames-first.frames)/(last.ms-first.ms);
      c.ticks=last.tick-first.tick;
      c.actions=rooms[i].sent.length;
      c.starts=rooms[i].decisions.filter(d=>d.status==='started').length;
      expect(c.starts).toBeGreaterThan(50);
      expect(c.samples.some(s=>s.painted)).toBe(true);
    }
    const final=readSourceIdentity();
    expect(final.dirty).toBe(false);expect(final.gitHead).toBe(identity.gitHead);
    await Promise.all(clocks.map(async(c,i)=>{data.clients[i].browserCadence=await c.finish();}));
    data.passed=true;
  }finally{
    await Promise.allSettled(clocks.map(c=>c.stop()));
    data.finishedAt=new Date().toISOString();
    data.clients.forEach((c,i)=>{c.transport=rooms[i].cadence.read();});
    await save(join(dir,'brawl.json'),json(data));
    await guest.close();
  }
});

for(const refuseOpening of [false,true])
test('room authority and neutral input survive a local Performance canvas replacement'+
  (refuseOpening?' after an initial creation failure':''),async({page:host,browser,baseURL},info)=>{
  test.skip(process.env.FRWF_STATIC_PREVIEW==='1','Requires the real local Worker and two WebSockets.');
  const peer=await browser.newContext({baseURL,viewport:{width:960,height:540},deviceScaleFactor:1});
  const guest=await peer.newPage(),first=observeRoom(host),second=observeRoom(guest);
  const read=()=>host.evaluate(()=>window.frwfGameplayEvidence(true).graphics);
  const graphics=[watchGraphics(host),watchGraphics(guest)];
  try{
    await Promise.all([host,guest].map(p=>p.addInitScript(registerGraphicsEvents)));
    await host.goto('/?mode=online&combatTrace=1&gameplayEvidence=1#custom-match');
    await quality(host,'performance');
    await host.locator('#player').selectOption('chad');
    await host.locator('#opponent').selectOption('dale');
    await host.locator('#venue').selectOption('dome');
    await host.locator('#start').click();
    await expect(host.locator('#overlay-title')).toHaveText('Waiting for opponent',{timeout:30000});
    await expect.poll(()=>first.seat,{timeout:15000}).toBe(0);
    const invite=await host.locator('#overlay-text').innerText();
    await guest.goto('/');
    await quality(guest,'performance');
    if(refuseOpening)await host.evaluate(()=>{
      const canvas=document.querySelector('#arena');
      const get=canvas.getContext;
      // Affect only this first surface, never the new canvas or visitor.
      canvas.getContext=function(kind,...args){return kind==='webgl2'?null:get.call(this,kind,...args);};
    });
    await guest.goto(invite);
    await expect(guest.locator('#overlay')).toBeHidden({timeout:60000});
    await host.bringToFront();
    if(refuseOpening){
      await expect(host.locator('#overlay-title')).toHaveText('Arena graphics unavailable',{timeout:30000});
      const start=first.latest.tick;
      await expect.poll(()=>first.latest.tick,{timeout:15000}).toBeGreaterThan(start+20);
      await host.locator('#overlay-actions').getByRole('button',{name:'Retry in Performance mode'}).click();
      await expect.poll(async()=>(await read()).tick,{timeout:60000}).toBeGreaterThan(start+20);
    }
    await expect(host.locator('#overlay')).toBeHidden({timeout:60000});
    await expect.poll(()=>first.latest?.tick,{timeout:20000}).toBeGreaterThan(5);
    expect(second.seat).toBe(1);
    const prior=first.inputOrder.at(-1)?.seq??-1;
    await host.keyboard.down('i');
    await host.evaluate(()=>{
      const gl=document.querySelector('#arena').getContext('webgl2');
      const ext=gl.getExtension('WEBGL_lose_context');
      if(!ext)throw Error('WEBGL_lose_context unavailable');
      ext.loseContext();
    });
    await expect(host.locator('#graphics-status')).toContainText('room clock continues');
    await expect.poll(()=>first.inputOrder.some(r=>r.neutral&&r.seq>prior)).toBe(true);
    const held=await read(),actions=first.sent.length;
    expect(held.blocked).toBe(true);
    await host.keyboard.up('i');
    await host.keyboard.press('k');
    await expect.poll(()=>second.latest?.tick,{timeout:15000}).toBeGreaterThan(held.tick+20);
    await expect.poll(async()=>(await read()).tick,{timeout:15000}).toBeGreaterThan(held.tick+20);
    expect(first.sent.length).toBe(actions);
    await host.locator('#graphics-retry').click();
    await expect(host.locator('#graphics-recovery')).toBeHidden({timeout:45000});
    const resumed=await read();
    expect(resumed).toMatchObject({blocked:false,losses:1,restores:1,replacements:1,performanceRetry:true});
    expect(resumed.replacedPose).toBeGreaterThan(held.tick);
    expect(resumed.tick).toBeGreaterThanOrEqual(resumed.replacedPose);
    await expect.poll(()=>first.latest?.players[0]?.mode,{timeout:10000}).toBe('ready');
    const result=await attack(host,first,{act:'kick'});
    expect(result.status).toBe('started');
    expect(first.sent.length).toBe(actions+1);
    expect([first,second].map(r=>r.connections)).toEqual([1,1]);
    expect([first,second].map(r=>r.errors.length)).toEqual([0,0]);
    await info.attach('room-recovery',{contentType:'application/json',
      body:JSON.stringify({held,resumed,result:result.status,observations:[first.samples,second.samples]})});
  }finally{
    try{
      const reports=await Promise.all([captureGraphics(host,graphics[0],first),captureGraphics(guest,graphics[1],second)]);
      await info.attach('room-graphics-counts',{contentType:'application/json',body:JSON.stringify(reports)});
    }finally{await peer.close();}
  }
});
