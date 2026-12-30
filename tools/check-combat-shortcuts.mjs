// tools/check-combat-shortcuts.mjs
// Exercise the real shortcut DOM, Input and match stepper without loading
// a match desk, external assets, a server or a network session.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
try{
 const p=await b.newPage({hasTouch:true,viewport:{width:390,height:844}});
 p.setDefaultTimeout(6000);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 const index=readFileSync('index.html','utf8');
 const controls=index.match(/<div id="calls"[\s\S]*?<\/div>/)[0];
 const tray=index.match(/<div id="moves-tray"[\s\S]*?<\/div>/)[0];
 const html='<div id="game"><div id="stick" style="width:120px;height:120px;touch-action:none"></div><button id="more-moves">More</button>'+tray+controls+'</div>';
 await p.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin!=='http://frwf.test')return route.abort();
  const path=url.pathname;
  if(path==='/')return route.fulfill({contentType:'text/html',body:html});
  if(path==='/tools/ringside-routes.mjs')return route.fulfill({contentType:'text/javascript',body:readFileSync('.'+path)});
  if(!/^\/src\/[a-zA-Z0-9_./-]+\.(?:js|json)$/.test(path))return route.abort();
  try{await route.fulfill({contentType:path.endsWith('.json')?'application/json':'text/javascript',body:readFileSync('.'+path)})}
  catch(e){errors.push(e.message);await route.abort()}
 });
 await p.goto('http://frwf.test/');
 const scenarios=await p.evaluate(async()=>{
  const [{Input},{attachCalls},sim,{gripPolicy}]=await Promise.all(['/src/input.js','/src/call-pad.js','/src/simulation.js','/src/grip-policy.js'].map(f=>import(f)));
  const {venues}=await import('/src/league.js');
  const {groundStrikePolicy}=await import('/src/ground-strikes.js');
  const input=new Input(()=>true);
  Object.defineProperty(navigator,'getGamepads',{value:()=>window.pad?[window.pad]:[]});
  // Connect at rest. A held chord on a reconnected controller belongs to
  // the old card and cannot stand in for the fresh press under test.
  window.chord=(key,held)=>{
    window.pad={id:'Local shortcut fixture',index:0,connected:true,
      axes:[Number(key==='KeyD'),-Number(key==='KeyW')],
      buttons:Array.from({length:16},(_,i)=>({pressed:held&&(i===5||i===8)}))};
    input.pollGamepad(true);
  };
  const paint=attachCalls(document.getElementById('calls'),input);
  window.init=(kind,s)=>{
    const ids=s?['dale','chad']:['chad','dale'];
    const m=sim.createMatch({ids,mode:'singles',venue:'dome',seed:17,gripPolicy,groundStrikes:groundStrikePolicy,
      ...(kind==='brawl'?{format:'brawl'}:{})}),f=m.players[s],other=m.players[1-s];
    const open=kind==='open';
    if(open)sim.enableOpenRulesExhibition(m);
    const item=m.objects.find(o=>o.kind===kind);
    window.state=()=>({outside:other.outside,mode:f.mode,rear:f.rear,owner:m.lock?.owner,target:m.lock?.defender,
      events:m.events.map(e=>[e.type,e.move??e.moveId])});
    if(kind==='apron'){
      const {z}=venues[m.options.venue];
      Object.assign(f,{x:0,z:z+.5,angle:Math.PI,outside:true});
      Object.assign(other,{x:0,z:z-.55,mode:'down',age:30,duration:180,landed:true,angle:0});
    }else if(['grip','brawl','ringside'].includes(kind)){
      const outside=kind==='ringside',z=outside?venues.dome.z+1.7:0;
      Object.assign(f,{x:0,z,outside,angle:Math.PI/2});
      Object.assign(other,{x:1,z,outside,angle:-Math.PI/2});
    }else if(item){
      Object.assign(f,{x:item.x,z:item.z-.5,angle:0,outside:true});
      Object.assign(other,{x:item.x,z:item.z+1,angle:Math.PI,outside:true});
    }else{
      Object.assign(f,{x:0,z:-1.35,angle:0});
      Object.assign(other,{x:0,z:.55,mode:'down',age:30,duration:180,landed:true,angle:0});
    }
    if(kind==='league')Object.assign(f,{x:-.93,z:-.65,angle:Math.PI/2});
    if(kind==='tired')f.stamina=12;
    if(kind==='edge'){f.z=-3.86;other.z=-3.37}
    // Simulate a state change between painting and the next physical press.
    window.exhaust=()=>{f.stamina=12};
    const draw=()=>paint(m,f,other,{},null,false,false,open);
    window.play=n=>{
      const min=m.tick;
      for(let i=0;i<n;i++)(open?sim.stepOpenRulesExhibition:sim.step)(m,{[s]:input.sample(f),[1-s]:{}});
      draw();
      return m.events.filter(e=>e.t>min&&e.outcome==='hit').map(e=>e.moveId??e.move)
    };
    draw();
  }
   const {localCombatCommand}=await import('/src/local-combat-context.js');
   const {rushRoute}=await import('/src/breakneck.js');
   const {legalLocalSenton}=await import('/src/mat-exchange.js');
   const {routes,opening,resolution}=await import('/tools/ringside-routes.mjs');
   window.startRingside=(kind,verb,seat)=>{
     const run=opening(kind,verb,seat);
     const {m,a,b}=run;
     input.clear();
     window.pad=null;
     window.advanceRingside=n=>{
       for(let i=0;i<n;i++){
         const cmd=input.sample(a,m.version);
         const edge=localCombatCommand(m,a,b,cmd,venues[m.options.venue],rushRoute,sim.canCover,legalLocalSenton);
         sim.step(m,{[seat]:edge,[1-seat]:{}});
       }
     };
     window.ringsideResult=()=>({id:run.id,ticks:resolution({...run,
       events:m.events.filter(e=>(e.moveId??e.move)===run.id)}).map(e=>e.t),
       ready:a.mode==='ready'&&!m.lock});
   };
   return routes;
 });
 const touch=await p.context().newCDPSession(p);
 const steerAndThrow=async direction=>{
   await p.locator('#more-moves').tap();
   const stick=await p.locator('#stick').boundingBox();
   const button=await p.locator('#moves-tray [data-control="throw"]').boundingBox();
   const points=[];
   const send=type=>touch.send('Input.dispatchTouchEvent',{type,touchPoints:points});
   if(direction){
     points.push({id:0,x:stick.x+60,y:stick.y+60});
     await send('touchStart');
     // Steer inside the walking band. The outer edge is a sprint.
     if(direction==='KeyD')points[0].x+=36;
     else points[0].y-=36;
     await send('touchMove');
   }
   points.push({id:1,x:button.x+button.width/2,y:button.y+button.height/2});
   await send('touchStart');
   points.length=0;
   await send('touchEnd');
 };
 const press=async(label,seat)=>{
   const button=p.getByRole('button',{name:label,exact:true});
   await button.waitFor();
   assert.ok(await button.isEnabled(),label);
   const key=await button.getAttribute('aria-keyshortcuts');
   assert.match(key,/^[1-4]$/);
   if(seat)await p.keyboard.press('Digit'+key);
   else await button.tap();
 };
 for(const s of [0,1]){
  const advance=n=>p.evaluate(n=>play(n),n);
  const start=kind=>p.evaluate(([k,s])=>init(k,s),[kind,s]);
  const rejected=async(index,reason)=>{
    const button=p.locator('#calls button').nth(index-1);
    if(reason){
      assert.ok(await button.isDisabled());
      assert.match(await button.getAttribute('aria-label'),reason);
    }else assert.ok(await button.isEnabled());
    if(s)await p.keyboard.press('Digit'+index);
    else {
      // A real tap on the disabled surface must not leak a standing attack.
      const box=await button.boundingBox();
      await p.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
    }
    assert.deepEqual(await advance(1),[]);
    assert.equal((await p.evaluate(()=>state())).mode,'ready');
  };
  for(const [direction,id] of [['','ground_punch'],['KeyD','ground'],['KeyW','ground_head_bop']]){
   await start('league');
   if(s){
    if(direction)await p.keyboard.down(direction);
    await p.keyboard.press('KeyY');
    if(direction)await p.keyboard.up(direction);
   }else await steerAndThrow(direction);
   assert.deepEqual(await advance(85),[id]);
   assert.equal((await p.evaluate(()=>state())).mode,'ready');
   await start('league');
   await p.evaluate(key=>{chord('',false);chord(key,true);},direction);
   assert.deepEqual(await advance(1),[]);
   await p.evaluate(()=>chord('',false));
   assert.deepEqual(await advance(85),[id]);
   assert.equal((await p.evaluate(()=>state())).mode,'ready');
   await p.evaluate(()=>window.pad=null);
   await start('league');
   assert.deepEqual(await advance(1),[]);
   await p.evaluate(key=>chord(key,true),direction);
   assert.deepEqual(await advance(1),[]);
   assert.equal((await p.evaluate(()=>state())).mode,'ready');
   await p.evaluate(()=>chord('',false));
   assert.deepEqual(await advance(85),[]);
   await p.evaluate(()=>window.pad=null);
  }
  await start('tired');
  for(const i of [1,2,3,4])await rejected(i,/Needs [0-9]+ stamina/);
  await start('standard');
  await p.evaluate(()=>exhaust());
  await rejected(3);
  await start('edge');
  await rejected(1,/clear landing/);
  // Recreate the exact edge before each press. One tick separates the pair.
  await start('edge');
  await rejected(4,/clear landing/);
  await start('edge');
  await press('Leg drop',s);
  assert.deepEqual(await advance(110),['leg_drop']);
  await start('standard');
  await p.keyboard.down('KeyI');
  await advance(1);
  await rejected(2,/closer to lift/);
  await press('Hair drag',s);
  await advance(1);
  await p.keyboard.up('KeyI');
  const hair=await p.evaluate(()=>state());
  assert.equal(hair.mode,'mat');
  assert.ok(hair.events.some(([type,id])=>type==='clutch'&&id==='hair_drag'));
  await advance(90);
  const grip=async(kind='grip')=>{
    await p.evaluate(([k,s])=>init(k,s),[kind,s]);
    await p.keyboard.press('KeyL');
    await advance(25);
    assert.equal((await p.evaluate(()=>state())).mode,'grip');
  };
  await grip();
  await p.keyboard.press('KeyN');
  const slam=await advance(150);
  assert.deepEqual(slam,['dockyard_powerslam']);
  await grip();
  await p.keyboard.press('KeyM');
  assert.deepEqual(await advance(150),[]);
  const drag=await p.evaluate(()=>state());
  assert.ok(drag.events.some(([type])=>type==='drag'));
  assert.equal(drag.mode,'ready');
  assert.equal(drag.outside,false);
  await p.evaluate(s=>init('apron',s),s);
  await press('Pull feet',s);
  assert.deepEqual(await advance(130),['pull_out']);
  assert.equal((await p.evaluate(()=>state())).outside,true);
  for(const kind of ['brawl','ringside']){
    await grip(kind);
    await p.keyboard.press('KeyQ');
    await advance(29);
    assert.equal((await p.evaluate(()=>state())).rear,true,kind);
    await p.keyboard.down('KeyI');
    await advance(1);
    assert.equal(await p.getByRole('button',{name:'Riverbend clutch'}).count(),0,kind);
    assert.equal(await p.getByRole('button',{name:'Lift',exact:true}).count(),1,kind);
    await p.keyboard.press('KeyE');
    await advance(2);
    await p.keyboard.up('KeyI');
    const blocked=await p.evaluate(()=>state());
    assert.equal(blocked.owner,undefined,kind);
    assert.ok(!blocked.events.some(([type])=>type==='pressure'),kind);
    await advance(1);
  }
  await grip();
  await p.keyboard.press('KeyQ');
  await advance(29);
  assert.equal((await p.evaluate(()=>state())).rear,true);
  assert.equal(await p.getByRole('button',{name:'Riverbend clutch'}).count(),0);
  await p.keyboard.down('KeyI');
  await advance(1);
  await press('Riverbend clutch',s);
  await advance(1);
  await p.keyboard.up('KeyI');
  const lock=await p.evaluate(()=>state());
  assert.deepEqual([lock.owner,lock.target],[s,1-s]);
  assert.ok(lock.events.some(([type])=>type==='pressure'));
  await advance(1);
  for(const kind of ['chair','bin']){
   await p.evaluate(([k,s])=>init(k,s),[kind,s]);
   await press('Pick up '+kind,s);
   await p.evaluate(()=>play(21));
   await press((kind==='chair'?'Chair':'Bin')+' overhead',s);
   assert.deepEqual(await p.evaluate(()=>play(100)),['env_'+kind+'_overhead']);
  }
  for(const [kind,label,id] of [['open','Stomp','standing_stomp'],['standard','Leg drop','leg_drop'],['standard','Elbow drop','elbow_drop'],['standard','Head plunge','head_plunge']]){
   await p.evaluate(([k,s])=>init(k,s),[kind,s]);
   await press(label,s);
   assert.deepEqual(await p.evaluate(()=>play(110)),[id]);
  }
  for(const [label,id] of [['Head shot','mat_right'],['Elbow','mat_elbow'],['Headbutt','mat_headbutt']]){
   await p.evaluate(s=>init('open',s),s);
   await p.keyboard.down('KeyI');
   await p.keyboard.press('KeyJ');
   await p.keyboard.up('KeyI');
   await p.evaluate(()=>play(40));
   await press(label,s);
   assert.deepEqual(await p.evaluate(()=>play(40)),[id]);
  }
 }
 const ledger=readFileSync('docs/research/combat-atlas/ringside-routes.csv','utf8').trim().split('\n').slice(1);
 assert.equal(scenarios.length,79);
 const advance=n=>p.evaluate(n=>advanceRingside(n),n);
 const key=async(code,modifier)=>{
   if(modifier)await p.keyboard.down('Key'+modifier);
   await p.keyboard.press('Key'+code);
   await advance(1);
   if(modifier)await p.keyboard.up('Key'+modifier);
 };
 for(const [i,[kind,verb]] of scenarios.entries())for(const seat of [0,1]){
   await p.evaluate(args=>startRingside(...args),[kind,verb,seat]);
   if(['sweep','overhead','thrust','hurl'].includes(verb)){
     await key('F');await advance(20);
     await key(({sweep:'J',overhead:'J',thrust:'H',hurl:'Y'})[verb],verb==='overhead'?'I':null);
   }else if(kind && verb==='slam')await key('K','D');
   else if(verb==='leap')await key('U','D');
   else if(verb==='leg_drag')await key('M');
   else{
     await key('L');
     if(verb==='crash'){
       await advance(2);await key('F');await advance(28);await key('J');
     }else{
       await advance(24);
       if(verb==='clutch'){await key('Q');await advance(28)}
       await key(verb==='drop'?'Y':'N','I');
       if(verb==='clutch'){
         await advance(22);await key('E');await advance(41);await key('E');
       }
     }
   }
   await advance(150);
   const row=ledger[i].split(',');
   assert.deepEqual(await p.evaluate(()=>ringsideResult()),
     {id:row[0],ticks:[Number(row[6+seat])],ready:true},row[0]+' seat '+seat);
 }
 console.log('158/158 local ringside keyboard runs matched ledger identity, event tick and recovery');
 assert.deepEqual(errors,[]);
 console.log('6/6 held chords on controller reconnection stayed inactive through release');
 console.log('50/50 touch, keyboard and virtual controller command fixtures passed with real Input, attachCalls, step and stepOpenRulesExhibition');
}finally{await b.close()}
