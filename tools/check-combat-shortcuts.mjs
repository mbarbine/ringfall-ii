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
 const html='<div id="game"><div id="stick"></div><div id="moves-tray" hidden></div><button id="more-moves">More</button>'+controls+'</div>';
 await p.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin!=='http://frwf.test')return route.abort();
  const path=url.pathname;
  if(path==='/')return route.fulfill({contentType:'text/html',body:html});
  if(!/^\/src\/[a-zA-Z0-9_./-]+\.(?:js|json)$/.test(path))return route.abort();
  try{await route.fulfill({contentType:path.endsWith('.json')?'application/json':'text/javascript',body:readFileSync('.'+path)})}
  catch(e){errors.push(e.message);await route.abort()}
 });
 await p.goto('http://frwf.test/');
 await p.evaluate(async()=>{
  const [{Input},{attachCalls},sim]=await Promise.all(['/src/input.js','/src/call-pad.js','/src/simulation.js'].map(f=>import(f)));
  const input=new Input(()=>true);
  const paint=attachCalls(document.getElementById('calls'),input);
  window.init=(kind,s)=>{
    const m=sim.createMatch({ids:['chad','dale'],mode:'singles',venue:'dome',seed:17}),f=m.players[s],other=m.players[1-s];
    const open=kind==='open';
    if(open)sim.enableOpenRulesExhibition(m);
    const item=m.objects.find(o=>o.kind===kind);
    if(item){
      Object.assign(f,{x:item.x,z:item.z-.5,angle:0,outside:true});
      Object.assign(other,{x:item.x,z:item.z+1,angle:Math.PI,outside:true});
    }else{
      Object.assign(f,{x:0,z:-1.35,angle:0});
      Object.assign(other,{x:0,z:.55,mode:'down',age:30,duration:180,landed:true,angle:0});
    }
    const draw=()=>paint(m,f,other,{},null,false,false,open);
    window.play=n=>{
      const min=m.tick;
      for(let i=0;i<n;i++)(open?sim.stepOpenRulesExhibition:sim.step)(m,{[s]:input.sample(f),[1-s]:{}});
      draw();
      return m.events.filter(e=>e.t>min&&e.outcome==='hit').map(e=>e.moveId??e.move)
    };
    draw();
  }
 });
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
 assert.deepEqual(errors,[]);
 console.log('18/18 touch/keyboard command fixtures passed with real Input, attachCalls, step and stepOpenRulesExhibition');
}finally{await b.close()}
