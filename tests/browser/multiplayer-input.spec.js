// tests/browser/multiplayer-input.spec.js
// Verify native desktop and touch input against the real v4 room authority.
import {test,expect} from '@playwright/test';
import {readFrame} from '../../src/broadcast.js';
import {readSourceIdentity} from './source-identity.mjs';

test.use({viewport:{width:1280,height:800},deviceScaleFactor:1,reducedMotion:'no-preference',
  trace:{mode:'retain-on-failure',screenshots:false,snapshots:false,sources:true,attachments:true}});

function observeRoom(page) {
  const observation={seat:null,connections:0,sent:[],inputOrder:[],decisions:[],errors:[],transport:[],samples:0,latest:null,lastFrames:[]};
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
      if(value.act)observation.sent.push({sentAt:Date.now(),act:value.act,pressId:value.pressId,seq:value.seq,
        guard:value.guard,x:value.x,z:value.z});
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
      if(['start','frame','sample'].includes(value.type)&&frame){
        observation.samples++;
        observation.lastFrames.push({type:value.type,receivedAt:Date.now(),tick:frame.tick,viewer:frame.viewer,
          phase:frame.phase,ownMode:frame.players[observation.seat]?.mode,
          ownReceipts:frame.players[observation.seat]?.inputReceipts});
        if(observation.lastFrames.length>10)observation.lastFrames.shift();
      }
      if(!frame||frame.viewer!==observation.seat)return;
      const fighter=frame.players[observation.seat];
      for(const row of fighter.inputReceipts??[]) {
        if(!observation.decisions.some(prior=>prior.seq===row.seq))observation.decisions.push({...row});
      }
    });
  });
  return observation;
}

async function quality(page) {
  await page.locator('#controls').click();
  await page.locator('#graphics').selectOption('cinema');
  await page.getByRole('checkbox',{name:'Reduce motion and disable flashes',exact:true}).uncheck();
  await page.getByRole('checkbox',{name:'Wrestler entrances',exact:true}).uncheck();
  await page.getByRole('checkbox',{name:'Show frame time, input queue and press to pose',exact:true}).check();
  await page.getByRole('button',{name:'Back',exact:true}).click();
}

async function attack(page,observation,{touch=false,act='punch'}={}) {
  await page.bringToFront();
  const before=observation.sent.length;
  if(touch)await page.getByRole('button',{name:act==='punch'?'Punch':'Kick',exact:true}).tap();
  else await page.keyboard.press(act==='punch'?'j':'k');
  await expect.poll(()=>observation.sent.length,{timeout:10000}).toBeGreaterThan(before);
  const edge=observation.sent[before];
  expect(edge.act).toBe(act);expect(Number.isSafeInteger(edge.pressId)).toBe(true);
  await expect.poll(()=>observation.decisions.find(row=>row.pressId===edge.pressId&&
    ['started','rejected','canceled','expired'].includes(row.status)),{timeout:10000}).toBeTruthy();
  return observation.decisions.find(row=>row.pressId===edge.pressId&&
    ['started','rejected','canceled','expired'].includes(row.status));
}

async function exerciseRoomInputs({page:host,browser,baseURL},info,{requireLobbyBlur}) {
  test.skip(process.env.FRWF_STATIC_PREVIEW==='1','Requires the real local Worker and two WebSockets.');
  const guestContext=await browser.newContext({baseURL,viewport:{width:390,height:844},deviceScaleFactor:1,
    isMobile:true,hasTouch:true,reducedMotion:'no-preference'});
  const guest=await guestContext.newPage(),hostRoom=observeRoom(host),guestRoom=observeRoom(guest);
  const results=[],focusSessions=[];
  const focusBackend={browser:browser.browserType().name(),requireLobbyBlur,forcedFocusDisabledFor:[],
    before:null,after:null};
  try {
    await host.goto('/?mode=online#custom-match');
    await quality(host);
    await host.locator('#player').selectOption('chad');
    await host.locator('#opponent').selectOption('dale');
    await host.locator('#venue').selectOption('dome');
    await host.locator('#start').click();
    await expect(host.locator('#overlay-title')).toHaveText('Waiting for opponent',{timeout:30000});
    const invite=await host.locator('#overlay-text').innerText();
    // The waiting overlay appears before the socket is admitted.
    await expect.poll(()=>hostRoom.seat,{timeout:10000}).toBe(0);
    if(requireLobbyBlur) {
      // The focus case requires genuine browser state and a new wire-level release.
      for(const [name,page] of [['host',host],['guest',guest]]) {
        const session=await page.context().newCDPSession(page);
        focusSessions.push(session);
        await session.send('Emulation.setFocusEmulationEnabled',{enabled:false});
        focusBackend.forcedFocusDisabledFor.push(name);
      }
      await host.bringToFront();
      focusBackend.before=await host.evaluate(()=>({focused:document.hasFocus(),visibility:document.visibilityState}));
      expect(focusBackend.before.focused).toBe(true);
      const beforeBlur=hostRoom.inputOrder.length;
      await guest.bringToFront();
      await expect.poll(async()=>{
        focusBackend.after=await host.evaluate(()=>({focused:document.hasFocus(),visibility:document.visibilityState}));
        return {focused:focusBackend.after.focused,neutral:hostRoom.inputOrder.slice(beforeBlur).some(row=>row.neutral)};
      },{timeout:10000}).toEqual({focused:false,neutral:true});
    }
    await guest.goto('/');
    await quality(guest);
    await guest.goto(invite);
    await host.bringToFront();
    await expect(host.locator('#overlay')).toBeHidden({timeout:60000});
    expect(hostRoom.seat).toBe(0);expect(hostRoom.protocol).toBe('4');
    // A ready host must retain the first edge while the phone is still loading.
    const firstHost=await attack(host,hostRoom);
    results.push({cycle:0,seat:0,input:'keyboard',decision:firstHost});
    expect(firstHost.status,JSON.stringify(firstHost)).toBe('started');
    expect(hostRoom.inputOrder.every((row,index,rows)=>!index||row.seq>rows[index-1].seq)).toBe(true);
    await guest.bringToFront();
    await expect(guest.locator('#overlay')).toBeHidden({timeout:60000});
    expect(guestRoom.seat).toBe(1);expect(guestRoom.protocol).toBe('4');
    const firstGuest=await attack(guest,guestRoom,{touch:true});
    results.push({cycle:0,seat:1,input:'touch',decision:firstGuest});
    expect(firstGuest.status,JSON.stringify(firstGuest)).toBe('started');
    // Standing at the opening distance still starts a complete, honest miss.
    for(let cycle=1;cycle<3;cycle++) {
      for(const [page,room,touch] of [[host,hostRoom,false],[guest,guestRoom,true]]) {
        await expect.poll(()=>room.latest?.players[room.seat]?.mode,{timeout:10000}).toBe('ready');
        const decision=await attack(page,room,{touch,act:cycle===1?'kick':'punch'});
        results.push({cycle,seat:room.seat,input:touch?'touch':'keyboard',decision});
        expect(decision.status,JSON.stringify(decision)).toBe('started');
      }
    }
    expect(hostRoom.sent).toHaveLength(3);expect(guestRoom.sent).toHaveLength(3);
    expect(hostRoom.sent.map(edge=>edge.pressId)).toEqual(guestRoom.sent.map(edge=>edge.pressId));
    expect(hostRoom.errors).toEqual([]);expect(guestRoom.errors).toEqual([]);
    await expect(host.locator('#graphics')).toHaveValue('cinema');
    await expect(guest.locator('#graphics')).toHaveValue('cinema');
  }finally{
    await info.attach('two-seat-input-decisions',{body:JSON.stringify({source:readSourceIdentity(),
      scenario:requireLobbyBlur?'lobby-focus-loss':'immediate-join',
      scope:requireLobbyBlur
        ?'Real local Worker with genuine lobby focus loss and a new neutral release, independent keyboard/touch browser contexts. No native GPU or physical phone claim.'
        :'Real local Worker immediate join with independent keyboard/touch browser contexts. No prior-blur, neutral-release recovery, native GPU or physical phone acceptance claim.',
      focusBackend,results,host:{seat:hostRoom.seat,protocol:hostRoom.protocol,sent:hostRoom.sent,inputOrder:hostRoom.inputOrder,decisions:hostRoom.decisions,errors:hostRoom.errors,transport:hostRoom.transport,samples:hostRoom.samples,lastFrames:hostRoom.lastFrames},
      guest:{seat:guestRoom.seat,protocol:guestRoom.protocol,sent:guestRoom.sent,inputOrder:guestRoom.inputOrder,decisions:guestRoom.decisions,errors:guestRoom.errors,transport:guestRoom.transport,samples:guestRoom.samples,lastFrames:guestRoom.lastFrames}},null,2),contentType:'application/json'});
    await Promise.allSettled(focusSessions.map(session=>session.detach()));
    await guestContext.close();
  }
}

test('desktop host and mobile guest can both attack through independent v4 connections',async({page,browser,baseURL},info)=>{
  await exerciseRoomInputs({page,browser,baseURL},info,{requireLobbyBlur:true});
});

test('desktop host and mobile guest can both attack immediately after joining',async({page,browser,baseURL},info)=>{
  await exerciseRoomInputs({page,browser,baseURL},info,{requireLobbyBlur:false});
});
