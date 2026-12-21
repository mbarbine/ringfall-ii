// tools/verify-perch-pad.mjs
// Staged paused-tick DOM/input/native-stepper evidence; no game renderer is started.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,relative,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';

const args=process.argv.slice(2),project=fileURLToPath(new URL('../',import.meta.url));
const output=resolve(args.find(arg=>!arg.startsWith('--'))??'test-results/perch-pad-component');
const reportPath=resolve(output,'results.json'),screenshots=args.includes('--screenshot');
assert.ok(!existsSync(reportPath),'Preserve earlier evidence: choose an unused output directory.');
mkdirSync(output,{recursive:true});
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const git=(...command)=>execFileSync('git',command,{cwd:project,encoding:'utf8'}).trim();
const report={schema:1,scope:'Staged paused-tick DOM/input/native-stepper component evidence. Not a normal gameplay journey or WebGL test.',
 started:new Date().toISOString(),status:'running',revision:process.env.FRWF_EVIDENCE_REVISION??null,
 localHead:git('rev-parse','HEAD'),dirty:Boolean(git('status','--porcelain')),
 sourceManifest:process.env.FRWF_EVIDENCE_SOURCE_MANIFEST??null,
 toolSha256:hash(readFileSync(fileURLToPath(import.meta.url))),
 environment:{node:process.version,platform:process.platform,arch:process.arch},
 method:{fixture:'Staged native corner climb; challenger and climber use the current local policies.',
  input:'Playwright touchscreen tap -> real Input -> attachCalls -> Input.sample -> native step.',
  clock:'Simulation advances only at explicit harness steps; layout uses ordinary browser animation frames.',
  warning:'The harness paints arenaContextAdvice with the real context layout; main.js is not loaded.',
  interruption:'A third attacker is positioned near the challenger, then a real primary Punch tap starts the native interruption.'},
 cases:[],errors:[],requestsFailed:[],servedSources:[]};
const sources=new Map();
const save=()=>{report.servedSources=[...sources.values()].sort((a,b)=>a.path.localeCompare(b.path));
 writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');};
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json',
 '.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff','.png':'image/png',
 '.jpg':'image/jpeg','.webp':'image/webp'};
let browser,page,current;
try{
 browser=await chromium.launch({executablePath:process.env.FRWF_CHROMIUM||undefined,headless:true,
  args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--num-raster-threads=2']});
 report.environment.browser=browser.version();
 page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1});
 page.setDefaultTimeout(10000);
 page.on('pageerror',error=>report.errors.push(error.message));
 page.on('crash',()=>report.errors.push('Browser page crashed'));
 page.on('requestfailed',request=>report.requestsFailed.push({url:request.url(),error:request.failure()?.errorText}));
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin!=='http://localhost')return route.abort();
  let file=resolve(project,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
  if(!file.startsWith(project))return route.abort();
  if(!existsSync(file))file=resolve(project,'public','.'+url.pathname);
  if(!file.startsWith(project)||!existsSync(file))return route.fulfill({status:404,body:''});
  const original=readFileSync(file),name=relative(project,file).split(sep).join('/');
  let body=original;
  if(url.pathname==='/'){
   const html=original.toString().replace('<script type="module" src="/src/main.js"></script>','');
   assert.ok(!html.includes('src="/src/main.js"'),'The component check must not start the game renderer.');
   body=Buffer.from(html);
  }
  sources.set(name,{path:name,sha256:hash(original),servedSha256:hash(body),bytes:body.length});
  await route.fulfill({contentType:mime[extname(file)]??'application/octet-stream',body});
 });
 await page.goto('http://localhost/',{waitUntil:'load',timeout:30000});
 await page.evaluate(async()=>{
  const {Input}=await import('/src/input.js');
  const {attachCalls}=await import('/src/call-pad.js');
  const {attachContextLayout}=await import('/src/context-control-layout.js');
  const {arenaContextAdvice}=await import('/src/arena-context-calls.js');
  const {previewContextTarget}=await import('/src/context-target.js');
  const {guidance}=await import('/src/controls.js');
  const {simpleCombatInput}=await import('/src/simple-combat-input.js');
  const {canContextCover}=await import('/src/context-command.js');
  const {heldPiece}=await import('/src/environment.js');
  const {createMatch,step}=await import('/src/simulation.js');
  const {venues}=await import('/src/league.js');
  const {gripPolicy}=await import('/src/grip-policy.js');
  const {kineticPolicy}=await import('/src/kinetic-recovery.js');
  const {displayName}=await import('/src/creations.js');
  const {attachScore}=await import('/src/scoreboard.js');
  const $=id=>document.getElementById(id);
  $('desk').hidden=true;$('game').hidden=false;
  document.title='Staged perch-pad component check';
  const input=new Input(()=>true,undefined,undefined,()=>39),paint=attachCalls($('calls'),input);
  attachContextLayout($('game'));
  let match,challenger,climber,controlled,tape,fixture,score=[];
  const idle=()=>Object.fromEntries(match.players.map(p=>[p.slot,{}]));
  const advance=commands=>{tape.push({tick:match.tick+1,commands});step(match,{...idle(),...commands});};
  const snapshot=()=>({tick:match.tick,controlled,challenger:challenger.slot,climber:climber.slot,
   players:match.players.map(p=>({slot:p.slot,mode:p.mode,action:p.action,actionInstance:p.actionInstance,
    age:p.age,hp:p.hp,stamina:p.stamina,falls:p.falls,x:p.x,z:p.z,target:p.target,perchReach:p.perchReach,
    receipts:p.inputReceipts})),events:match.events,captures:input.recentCaptures(match.players[controlled]),
   coach:$('coach').textContent,more:$('more-moves').getAttribute('aria-expanded'),tape,fixture});
  function paintRole(slot=controlled){
   controlled=slot;
   const f=match.players[controlled],p=previewContextTarget(match,f),aim=input.aim;
   const tip=guidance(match,f,input.keys,aim,p),advice=arenaContextAdvice(match,f,p,aim.guard,aim);
   $('coach').textContent=advice?.cue??tip.cue??'';
   for(const [act,word] of Object.entries({action:advice?.action??tip.action??'Action',
    grapple:advice?.grab??tip.grab??'Grab'}))
    document.querySelector('.buttons [data-control="'+act+'"]').textContent=word;
   paint(match,f,p,tip,heldPiece(match,controlled),false,false);
   for(const p of match.players)score[p.slot]?.(p);
   return {advice,...snapshot()};
  }
  window.perchPad={
   setup(seat,mode='singles'){
    input.clear();tape=[];
    match=createMatch({rules:39,mode,venue:'dome',ids:['chad','dale','mondo','sonny'],
     seed:1723,gripPolicy,kineticPolicy,directRoutes:'ring-v2'});
    challenger=match.players[seat];climber=match.players[1-seat];controlled=seat;
    const v=venues.dome;
    Object.assign(climber,{x:v.x-.3,z:v.z-.3,angle:-3*Math.PI/4,stamina:40,vx:0,vz:0,speed:0});
    Object.assign(challenger,{x:climber.x-.8,z:climber.z-.8,angle:Math.PI/4,stamina:40,vx:0,vz:0,speed:0});
    for(const p of match.players)if(p!==challenger&&p!==climber)Object.assign(p,{x:-3,z:-2});
    fixture={options:match.options,positions:match.players.map(p=>({slot:p.slot,x:p.x,z:p.z,angle:p.angle,stamina:p.stamina}))};
    advance({[climber.slot]:{act:'action',pressId:1}});
    if(climber.mode!=='perched')throw Error('The fixture must reach its perch through a native climb.');
    $('fighters-hud').replaceChildren();score=[];
    for(const p of match.players){
     const box=document.createElement('div');box.className='fighter-ui';
     box.innerHTML='<span class="hud-tag"></span><h3></h3><div class="meter"><b></b><i></i></div><div class="meter stam"><i></i></div><span class="fighter-stats"></span>';
     box.querySelector('h3').textContent=displayName(p).replace(/\s*[“"][^”"]*[”"]\s*/,' ');
     box.querySelector('.hud-tag').textContent='PLAYER '+(p.slot+1);
     box.querySelector('.fighter-stats').textContent='100 HP · 0 HYPE';
     box.classList.toggle('your-seat',p.slot===seat);
     score[p.slot]=attachScore(box);$('fighters-hud').append(box);
    }
    $('range').textContent='1.13 m';$('venue-name').textContent=venues.dome.name;
    $('feed').textContent='Paused-tick component check';
    return paintRole();
   },
   paint:paintRole,
   dispatch(){
    const f=match.players[controlled],raw=input.sample(f,match.version);
    if(!raw.act||!Number.isSafeInteger(raw.pressId))throw Error('Expected one real browser Input edge.');
    const p=previewContextTarget(match,f,raw),sent=simpleCombatInput(match,f,p,raw,venues.dome,()=>false,canContextCover);
    input.noteTranslation(raw,sent);advance({[controlled]:sent});input.observeAuthority(f);
    const duplicate=input.sample(f,match.version);
    return {raw,sent,duplicate,...paintRole()};
   },
   run(ticks){for(let i=0;i<ticks;i++)advance({});return paintRole();},
   recover(){for(let i=0;i<170&&[challenger,climber].some(p=>p.mode!=='ready');i++)advance({});return paintRole();},
   stageInterrupter(){
    const other=match.players[2];
    Object.assign(other,{x:challenger.x-.7,z:challenger.z,angle:Math.PI/2,stamina:40});
    fixture.interrupter={tick:match.tick,slot:other.slot,x:other.x,z:other.z,angle:other.angle,stamina:other.stamina};
    return paintRole(other.slot);
   },
   interrupt(){for(let i=0;i<16&&challenger.action==='grapple_miss';i++)advance({});return paintRole(climber.slot);}
  };
 });
 const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
 const pull=()=>page.locator('#calls').getByRole('button',{name:'Pull off ropes',exact:true});
 const primary=act=>page.locator('.buttons [data-primary][data-control="'+act+'"]');
 const tapPull=async()=>{
  await pull().tap();const result=await page.evaluate(()=>window.perchPad.dispatch());
  assert.deepEqual({...result.raw,pressId:undefined},{act:'grapple',x:0,z:0,guard:false,run:false,pressId:undefined});
  assert.deepEqual(result.sent,result.raw);assert.equal(result.duplicate.act,null);
  const f=result.players[result.challenger],c=result.players[result.climber];
  assert.equal(f.action,'grapple_miss');assert.equal(f.perchReach?.slot,c.slot);
  assert.equal(f.receipts.filter(r=>r.pressId===result.raw.pressId&&r.status==='started'&&r.move==='grapple_miss').length,1);
  return result;
 };
 const showWarning=async climber=>{
  const state=await page.evaluate(slot=>window.perchPad.paint(slot),climber);
  assert.match(state.coach,/Opponent reaching for you/);assert.equal(state.advice.action,'Climb down');
  if(state.more==='true')await page.locator('#more-moves').tap();
  await settle();assert.equal(await page.locator('#coach').isVisible(),true);
  assert.match(await page.locator('#coach').textContent(),/Opponent reaching for you/);
  assert.equal(await primary('action').textContent(),'Climb down');
  return state;
 };
 for(const [width,height] of [[390,844],[844,390],[375,667]]){
  await page.setViewportSize({width,height});
  for(const seat of [0,1])for(const expanded of [false,true]){
   current={kind:'pull',viewport:{width,height},seat,expanded,status:'running'};report.cases.push(current);
   current.before=await page.evaluate(slot=>window.perchPad.setup(slot),seat);
   if(expanded)await page.locator('#more-moves').tap();
   await settle();assert.equal(await page.locator('#more-moves').getAttribute('aria-expanded'),String(expanded));
   current.geometry=await pull().evaluate(button=>{
    const r=button.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    const blocked=[...document.querySelectorAll('#moves-tray button,#director button,.buttons button,#stick,#more-moves,#pause')]
     .filter(el=>{const s=el.getBoundingClientRect();return s.width&&s.height&&getComputedStyle(el).visibility!=='hidden'&&
      r.right>s.left&&r.left<s.right&&r.bottom>s.top&&r.top<s.bottom;}).map(el=>el.textContent.trim());
    return {label:button.textContent,x:r.x,y:r.y,width:r.width,height:r.height,
     inside:r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,
     centerClear:button.contains(document.elementFromPoint(x,y)),blocked,
     textFits:button.scrollWidth<=button.clientWidth+1&&button.scrollHeight<=button.clientHeight+1};
   });
   const g=current.geometry;
   assert.equal(g.label,'Pull off ropes');assert.ok(g.width>=44&&g.height>=44&&g.inside&&g.centerClear&&g.textFits,JSON.stringify(g));
   assert.deepEqual(g.blocked,[]);
   current.started=await tapPull();
   assert.equal(current.started.more,String(expanded));
   current.warning=await showWarning(current.started.climber);
   if(screenshots&&!report.screenshot){
    report.screenshot='perch-pad-warning.png';await page.screenshot({path:resolve(output,report.screenshot),timeout:10000});
   }
   current.resolved=await page.evaluate(()=>window.perchPad.run(18));
   const falls=current.resolved.events.filter(e=>e.type==='perch-takedown');
   assert.equal(falls.length,1);assert.equal(falls[0].t,current.started.tick+18);
   assert.equal(falls[0].slot,seat);assert.equal(falls[0].target,current.started.climber);
   assert.deepEqual(current.resolved.players.map(p=>p.hp),current.before.players.map(p=>p.hp));
   assert.equal(current.resolved.players[current.started.climber].falls,1);
   assert.doesNotMatch(current.resolved.coach,/reaching for you/i);
   current.recovered=await page.evaluate(()=>window.perchPad.recover());
   assert.ok(current.recovered.players.every(p=>p.mode==='ready'));
   assert.equal(current.recovered.events.filter(e=>e.type==='perch-takedown').length,1);
   current.status='passed';save();
  }
 }
 await page.setViewportSize({width:390,height:844});
 for(const seat of [0,1])for(const answer of ['dismount','interruption']){
  current={kind:'warning-removal',viewport:{width:390,height:844},seat,answer,status:'running'};report.cases.push(current);
  current.before=await page.evaluate(([slot,mode])=>window.perchPad.setup(slot,mode),[seat,answer==='interruption'?'royale':'singles']);
  await settle();current.started=await tapPull();current.warning=await showWarning(current.started.climber);
  if(answer==='dismount'){
   await primary('action').tap();current.response=await page.evaluate(()=>window.perchPad.dispatch());
   assert.equal(current.response.raw.act,'action');assert.equal(current.response.duplicate.act,null);
   assert.equal(current.response.players[current.started.climber].mode,'ready');
  }else{
   current.staging=await page.evaluate(()=>window.perchPad.stageInterrupter());
   await settle();await primary('punch').tap();current.punch=await page.evaluate(()=>window.perchPad.dispatch());
   assert.equal(current.punch.raw.act,'punch');assert.equal(current.punch.duplicate.act,null);
   current.response=await page.evaluate(()=>window.perchPad.interrupt());
   assert.ok(current.response.events.some(e=>e.attacker===2&&e.defender===seat&&e.outcome==='hit'));
   assert.notEqual(current.response.players[seat].action,'grapple_miss');
   assert.equal(current.response.players[current.started.climber].mode,'perched');
  }
  assert.doesNotMatch(current.response.coach,/reaching for you/i);
  current.after=await page.evaluate(()=>window.perchPad.run(30));
  assert.equal(current.after.events.filter(e=>e.type==='perch-takedown').length,0);
  assert.equal(current.after.players[current.started.climber].hp,current.before.players[current.started.climber].hp);
  current.status='passed';save();
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.requestsFailed,[]);
 assert.equal(sources.has('src/main.js'),false);
 report.status='passed';report.passed=report.cases.length;
 console.log('Passed '+report.passed+' staged paused-tick perch-pad component cases. No normal gameplay or WebGL claim.');
}catch(error){
 if(current)current.status='failed';
 report.status='failed';report.failure={message:error.message,stack:error.stack};
 console.error(error.stack??error.message);process.exitCode=1;
}finally{
 report.finished=new Date().toISOString();save();
 if(browser)await browser.close();
 console.log(reportPath);
}
