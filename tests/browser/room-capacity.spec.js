// tests/browser/room-capacity.spec.js
import {test,expect} from '@playwright/test';
import {readFrame} from '../../src/broadcast.js';

// Invites and rotating tickets must not be retained in browser artifacts.
test.use({trace:'off',screenshot:'off',deviceScaleFactor:1});

test('Play with friends keeps the selected roster for every private room size',async({page})=>{
  await page.goto('/');
  for(const [kind,count] of [['online-trios',6],['online-royale-3',3],['online-tag',4],['online-royale-5',5],['online',2]]){
    await page.locator('#play-friends').click();
    await page.locator('#friend-kind').selectOption(kind);
    await page.locator('#friend-customize').click();
    await expect(page.locator('#room-size')).toHaveValue(kind);
    await expect(page.locator('#tag-field select:visible')).toHaveCount(count-2);
    await page.locator('#play-friends').click();
    await expect(page.locator('#friend-kind')).toHaveValue(kind);
    await page.locator('#friends-close').click();
  }
});

function observe(page){
  const state={errors:[],commands:[],starts:0,samples:0,decisions:[],sockets:0};
  page.on('pageerror',e=>state.errors.push(e.name));
  page.on('crash',()=>state.errors.push('crash'));
  page.on('websocket',ws=>{
    if(!new URL(ws.url()).pathname.startsWith('/api/rooms/'))return;
    state.sockets++;
    ws.on('framesent',({payload})=>{
      const input=JSON.parse(String(payload));
      if(input.act)state.commands.push(input);
    });
    ws.on('framereceived',({payload})=>{
      const packet=JSON.parse(String(payload));
      if(packet.type==='seat'){state.slot=packet.slot;state.capacity=packet.capacity;}
      if(packet.type==='start')state.starts++;
      if(packet.match)state.frame=packet.match;
      if(packet.type==='sample'){
        state.frame=readFrame(state.frame,packet.frame);
        state.samples++;
      }
      for(const row of state.frame?.players[state.slot]?.inputReceipts??[])
        if(row.status==='started'&&!state.decisions.some(d=>d.seq===row.seq))state.decisions.push(row);
    });
  });
  return state;
}

const roster=['chad','dale','sonny','mondo','gil','atlas'];
const presentation=process.env.FRWF_ROOM_TRIOS_PRESENTATION==='1';
test('six private browser seats receive the booked roster and live updates',async({browser,baseURL})=>{
  await playTrios(browser,baseURL,false);
});

// Keep the full graphics run separate so admission failures are distinguishable
// from a GPU that cannot render six arenas concurrently.
if(presentation)test('six seats meet the touch, keyboard and visible attack budgets',async({browser,baseURL})=>{
  await playTrios(browser,baseURL,true);
});

async function playTrios(browser,baseURL,measure){
  test.skip(process.env.FRWF_STATIC_PREVIEW==='1','Requires a local Worker');
  test.setTimeout(300000);
  const clients=[];
  try{
    for(let i=0;i<6;i++){
      const touch=i%2===1;
      const context=await browser.newContext({baseURL,hasTouch:touch,isMobile:touch,deviceScaleFactor:1,
        viewport:touch?{width:390,height:844}:{width:800,height:540}});
      const page=await context.newPage(),state=observe(page);
      clients.push({context,page,state,touch});
      await page.goto(measure?'/?combatTrace=1&gameplayEvidence=1':'/');
      await page.locator('#controls').click();
      await page.locator('#graphics').selectOption('performance');
      await page.getByRole('button',{name:'Back',exact:true}).click();
    }
    const host=clients[0].page;
    await host.locator('#play-friends').click();
    await host.locator('#friend-kind').selectOption('online-trios');
    await host.locator('#friend-customize').click();
    await host.locator('#player').selectOption('chad');
    await host.locator('#opponent').selectOption('dale');
    await host.locator('#third-red').selectOption('gil');
    await host.locator('#third-blue').selectOption('atlas');
    await host.locator('#start').click();
    await expect(host.locator('#overlay-kicker')).toContainText('1/6 joined',{timeout:20000});
    const invite=new URL(await host.locator('#overlay-text').innerText());
    if(measure){
      invite.searchParams.set('combatTrace','1');
      invite.searchParams.set('gameplayEvidence','1');
    }
    for(const [i,{page,state}] of clients.entries()){
      if(i)await page.goto(invite.href).catch(()=>{throw Error('Seat '+i+' could not open its invite');});
      await expect.poll(()=>state.slot,{timeout:20000}).toBe(i);
      expect(state.capacity).toBe(6);
      if(i<5)await expect(host.locator('#overlay-kicker')).toContainText((i+1)+'/6 joined');
    }
    if(!measure){
      await expect.poll(()=>clients.every(c=>c.state.samples>=2),{timeout:20000}).toBe(true);
      const {seed,venue}=clients[0].state.frame.options;
      for(const [i,{state}] of clients.entries()){
        expect(state.starts).toBe(1);
        expect(state.sockets).toBe(1);
        expect(state.frame.viewer).toBe(i);
        expect(state.frame.players).toHaveLength(6);
        expect(state.frame.options).toMatchObject({mode:'tag',ids:roster,seed,venue});
        expect(state.frame.tick).toBeGreaterThan(0);
        expect(state.errors).toEqual([]);
      }
      return;
    }
    // Each player acts when their own arena opens. No animation callbacks,
    // input events, sockets, clocks or authority updates are stubbed.
    const observations=await Promise.allSettled(clients.map(async({page,state,touch},i)=>{
      await page.waitForFunction(slot=>{
        const fighters=document.querySelectorAll('#fighters-hud .fighter-ui');
        return fighters.length===6 && fighters[slot].classList.contains('your-seat') &&
          document.querySelector('#overlay').hidden;
      },i,{polling:100,timeout:120000});
      expect(state.frame.viewer).toBe(i);
      expect(state.frame.options.ids).toEqual(roster);
      if(touch){
        const box=await page.getByRole('button',{name:'Kick',exact:true}).boundingBox();
        expect(box).toBeTruthy();
        await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
      }else await page.keyboard.press('j');
      await expect.poll(()=>state.decisions.length,{message:'Seat '+i+' attack start',timeout:20000}).toBe(1);
      expect(state.commands).toHaveLength(1);
      const {act,pressId}=state.commands[0];
      expect(act).toBe(touch?'kick':'punch');
      expect(state.decisions[0]).toMatchObject({act,pressId});
      await page.waitForFunction(id=>{
        const row=window.frwfCombatTrace()?.rows.find(r=>r.pressId===id);
        return row?.end?.mode==='ready' && window.frwfGameplayEvidence(true).liveness.channels.render.advances>0;
      },pressId,{polling:150,timeout:30000});
      const row=await page.evaluate(id=>window.frwfCombatTrace().rows.find(r=>r.pressId===id),pressId);
      expect(row.seat).toBe(i);
      expect(row.input.device).toBe(touch?'touch':'keyboard');
      expect(row.start.tick).toBe(state.decisions[0].tick);
      const observation={seat:i,device:row.input.device,queueMs:row.input.queueMs,
        captureToDispatchMs:row.input.dispatched.atMs-row.input.receivedAtMs,
        observedMs:row.start.observedLatencyMs,attackFrames:row.presentation?.frames??0};
      console.log('Trio room input',observation);
      return observation;
    }));
    // A server start and recovery do not prove visible contact or frame rate.
    for(const [i,{state}] of clients.entries()){
      const result=observations[i],label='seat '+i;
      console.log('Trio delivery',{seat:i,commands:state.commands.length,starts:state.decisions.length,
        updates:state.samples,errors:state.errors});
      expect.soft(state.starts,label).toBe(1);
      expect.soft(state.commands,label).toHaveLength(1);
      expect.soft(state.decisions,label).toHaveLength(1);
      expect.soft(state.sockets,label).toBe(1);
      expect.soft(state.errors,label).toEqual([]);
      if(result.status==='rejected'){
        expect.soft(result.status,label+' '+result.reason.message.split('\n')[0]).toBe('fulfilled');
        continue;
      }
      const row=result.value;
      expect.soft(row.captureToDispatchMs,label).toBeGreaterThanOrEqual(0);
      expect.soft(row.captureToDispatchMs,label).toBeLessThanOrEqual(100);
      expect.soft(row.queueMs,'browser queue, '+label).toBeLessThanOrEqual(100);
      expect.soft(row.observedMs,'observed start, '+label).toBeLessThanOrEqual(100);
      expect.soft(row.attackFrames,'visible attempt, '+label).toBeGreaterThanOrEqual(2);
    }
  }finally{
    await Promise.all(clients.map(c=>c.context.close()));
  }
}
