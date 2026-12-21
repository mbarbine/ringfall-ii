// tools/verify-grip-pad.mjs
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {existsSync,readFileSync} from 'node:fs';

// Run the real shortcut component and CSS on a paused simulation tick so
// that a slow compositor cannot step over the 16-tick response window.
const browser=await chromium.launch({executablePath:process.env.FRWF_CHROMIUM||undefined});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
 const settleLayout=()=>page.evaluate(()=>new Promise(resolve=>
  requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin!=='http://localhost')return route.abort();
  if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:readFileSync('index.html','utf8')
    .replace('<script type="module" src="/src/main.js"></script>','')});
  const path='.'+url.pathname;
  if(!existsSync(path))return route.fulfill({status:404,body:''});
  return route.fulfill({path});
 });
 await page.goto('http://localhost/');
 await page.evaluate(async()=>{
  const {attachCalls}=await import('/src/call-pad.js');
  const {attachContextLayout}=await import('/src/context-control-layout.js');
  const {guidance}=await import('/src/controls.js');
  const {createMatch,step}=await import('/src/simulation.js');
  const {rearSequence}=await import('/tools/rear-sequence.js');
  const {gripPolicy}=await import('/src/grip-policy.js');
  const $=id=>document.getElementById(id);
  $('desk').hidden=true;$('game').hidden=false;
  const input={keys:{},aim:{}},root=$('calls'),paint=attachCalls(root,input);
  attachContextLayout($('game'));
  const m=createMatch({mode:'singles',ids:['chelsea','wrecking_ball'],gripPolicy,seed:17});
  const [a,b]=m.players;
  Object.assign(a,{x:-.5,z:0,angle:Math.PI/2});
  Object.assign(b,{x:.5,z:0,angle:-Math.PI/2});
  step(m,[{act:'grapple'},{}]);
  while(m.tick<24)step(m,[{},{}]);
  step(m,[{act:'smack'},{guard:true}]);
  while(m.tick<32)step(m,[{},{guard:true}]);
  if(a.inside?.outcome!=='block')throw Error('Need a real block');
  window.padCase=(seat,expanded)=>{
   $('moves-tray').hidden=!expanded;
   $('game').classList.toggle('expanded',expanded);
   const who=m.players[seat],tip=guidance(m,who,{});
   $('coach').textContent=tip.cue;
   paint(m,who,m.players[1-seat],tip,null,false);
  };
  let rear;
  window.rearCase=(id,slot,expanded)=>{
   $('moves-tray').hidden=!expanded;
   $('game').classList.toggle('expanded',expanded);
   rear={id,slot};
   rearSequence(id,{slot,limit:29,observe(match,other,owner){
    if(match.tick===29)paint(match,owner,other,guidance(match,owner,{}),null,false);
   }});
   delete root.dataset.result;
  };
  const {ropeSequence}=await import('/tools/rope-sequence.js');
  let rope;
  window.ropeCase=(name,slot,expanded)=>{
   $('moves-tray').hidden=!expanded;
   $('game').classList.toggle('expanded',expanded);
   const [opts,t,receiver]={
    'Irish whip':[{},29,false],Clothesline:[{},120,true],Splash:[{corner:true,press:0},111,false],
    'Stop short':[{corner:true},143,false],Slip:[{corner:true},174,true]
   }[name];
   rope={slot,opts,t,receiver};
   input.aim.guard=name==='Irish whip';
   ropeSequence({...opts,slot,limit:t,live:true,observe(match,b,a){
    if(match.tick!==t)return;
    const who=receiver?b:a;
    paint(match,who,receiver?a:b,guidance(match,who,input.aim),null,false);
   }});
   delete root.dataset.result;
  };
  root.addEventListener('click',event=>{
   const cmd=input.resolveCall(event.target.dataset.control);
   if(rope){
    const {slot,opts,t,receiver}=rope;
    const r=ropeSequence({...opts,slot,live:true,[receiver?'defend':'commands']:{[t+1]:cmd}});
    const receipt=(receiver?r.target:r.owner).find(e=>e.pressId===t+1&&e.status==='started');
    root.dataset.result=receipt?r.events.at(-1).type:'refused';
    return;
   }
   if(rear){
    const r=rearSequence(rear.id,{slot:rear.slot,limit:46,inputs:{30:cmd}});
    root.dataset.result=r.launch?.act;
    return;
   }
   step(m,[{},cmd]);
   root.dataset.result=[a.mode,b.mode,b.rear].join('/');
  });
 });
 for(const [width,height] of [[390,844],[844,390],[375,667]]){
  await page.setViewportSize({width,height});
  for(const seat of [0,1])for(const expanded of [false,true]){
   await page.evaluate(([s,x])=>window.padCase(s,x),[seat,expanded]);
   await settleLayout();
   const checks=await page.locator('#calls button:visible').evaluateAll(items=>items.map(item=>{
    const r=item.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    const obstructions=[...document.querySelectorAll('#moves-tray button,#director button,.buttons button')].filter(el=>{
     const z=el.getBoundingClientRect();
     return z.width&&z.height&&r.right>z.left&&r.left<z.right&&r.bottom>z.top&&r.top<z.bottom;
    }).map(n=>n.textContent.trim());
    return {label:item.textContent,visible:r.height>=44&&r.width>=44&&item.contains(document.elementFromPoint(x,y)),obstructions};
   }));
   assert.equal(checks.length,seat?2:4);
   for(const check of checks)assert.ok(check.visible&&!check.obstructions.length,JSON.stringify({width,seat,expanded,check}));
  }
 }
 await page.locator('#calls').getByText('Reverse',{exact:true}).first().tap({timeout:4000});
 assert.equal(await page.locator('#calls').getAttribute('data-result'),'held/grip/true');
 for(const [width,height] of [[390,844],[844,390],[375,667]]){
  await page.setViewportSize({width,height});
  for(const slot of [0,1])for(const expanded of [false,true]){
   for(const [i,id] of [[0,'german_suplex'],[1,'full_nelson_slam'],[3,'olympic_slam']]){
    await page.evaluate(args=>window.rearCase(...args),[id,slot,expanded]);
    await settleLayout();
    const button=page.locator('#calls button').nth(i);
    const box=await button.boundingBox();
    assert.ok(box&&box.height>=44&&box.width>=44);
    assert.ok((await button.textContent()).toLowerCase().includes(id.split('_')[0]));
    await button.tap({timeout:4000});
    assert.equal(await page.locator('#calls').getAttribute('data-result'),id);
   }
  }
 }
 for(const [width,height] of [[390,844],[844,390],[375,667]]){
  await page.setViewportSize({width,height});
  for(const slot of [0,1])for(const expanded of [false,true]){
   for(const [name,end] of Object.entries({'Irish whip':'rope',Clothesline:'punch',Splash:'splash','Stop short':'rush-check',Slip:'pad-crash'})){
    await page.evaluate(args=>window.ropeCase(...args),[name,slot,expanded]);
    const button=page.locator('#calls').getByText(name,{exact:true}).first();
    await button.tap({timeout:4000});
    assert.equal(await page.locator('#calls').getAttribute('data-result'),end,[width,slot,expanded,name].join('/'));
   }
  }
 }
 assert.deepEqual(errors,[]);
 console.log('Clinch shortcuts visible and clear at three touch sizes, both roles and tray states. Reverse and all 36 rear and 60 rope selections matched.');
}finally{await browser.close()}
