import {chromium} from '@playwright/test';
import {createServer} from 'vite';
import {openDeskSection} from '../../tests/browser/desk-navigation.mjs';
import {tapPrimary} from '../../tests/browser/native-touch-observer.mjs';
import {openingCard,pinQuickOpeningSeed,readQuickOpeningBooking} from '../../tests/browser/quick-opening-booking.mjs';
import {delivery} from './standing-play-plan.mjs';
import {actionKeys} from './context-keys.mjs';

const origin='http://127.0.0.1:4206';
const host='/tools/renaissance/standing-play-';
async function harness(page,request,plan,profile){
  await page.goto(origin+host+'page.html');
  await page.waitForFunction(()=>!!window.standingPlay);
  const context=request.host==='context'?request.observer:undefined;
  await page.evaluate(r=>window.standingPlay.begin(r),{options:plan.options,seat:request.seat,
    local:plan.local,start:request.tick,arithmetic:plan.arithmetic,profile,pointer:request.pointer,book:request.book,context});
  for(const r of delivery(plan.strokes,context?actionKeys:undefined).rows){
    if(r.type==='owner')await page.locator('#owner-'+r.slot).click();
    else if(r.type==='pointerdown'){
      const bounds=await page.locator('#stick').boundingBox();
      if(!bounds||bounds.width!==128||bounds.height!==128)throw Error('Unexpected steering pad.');
      await page.mouse.move(bounds.x+64+24*r.code,bounds.y+64);
      await page.mouse.down();
    }
    else if(r.type==='pointerup')await page.mouse.up();
    else if(r.type==='keydown')await page.keyboard.down(r.code);
    else if(r.type==='keyup')await page.keyboard.up(r.code);
    else if(await page.evaluate(n=>window.standingPlay.frames(n),r.count)!==r.tick)
      throw Error('Unexpected input host tick.');
  }
  return page.evaluate(()=>window.standingPlay.finish());
}

async function desk(page,{mode,device}){
  const quick=mode==='quick';
  const query=quick?'':'&mode=training&drill=alternate';
  await page.goto(origin+'/?gameplayEvidence=1&combatTrace=1'+query);
  await page.locator('#controls').click();
  await page.locator('#graphics').selectOption('performance');
  await page.locator('#entrances').uncheck();
  await page.locator('#auto-replay').uncheck();
  await page.locator('#motion-reduced').uncheck();
  await page.locator('#close-help').click();
  await openDeskSection(page);
  const ids=quick?openingCard.ids:['holly_claw','dale'];
  await page.locator('#player').selectOption(ids[0]);
  await page.locator('#opponent').selectOption(ids[1]);
  await page.locator('#venue').selectOption('dome');
  if(quick)await page.evaluate(pinQuickOpeningSeed,openingCard.seed);
  await page.locator(quick?'#quick':'#start').click();
  await page.locator('#overlay').waitFor({state:'hidden',timeout:60000});
  await page.waitForFunction(()=>window.frwfGameplayEvidence?.(true).totalFrames>0);
  const booking=quick?await page.evaluate(readQuickOpeningBooking):null;
  await page.evaluate(async path=>(await import(path)).observeDesk(),host+'frame.mjs');
  const issues=[];
  for(const [index,act] of ['kick','punch'].entries()){
    // No retry after a dispatch. A competing AI action or a missed pose
    // stays on this card. Training has an independently observed partner.
    const eligible=await page.waitForFunction(({quick,index})=>{
      const m=window.frwfGameplayEvidence(true).latest;
      if(!m||m.phase!=='live'||m.players[0].mode!=='ready')return false;
      const [a,b]=m.players;
      return quick&&index===1||b.mode==='ready'&&Math.hypot(a.x-b.x,a.z-b.z)<=(quick?1.26:1.13);
    },{quick,index},{timeout:16000}).then(()=>true,e=>{
      if(e.name!=='TimeoutError')throw e;
      return false;
    });
    if(!eligible){issues.push('no-ready-window-'+act);break;}
    if(device==='touch')await tapPrimary(page,act);
    else await page.keyboard.press(act==='kick'?'KeyK':'KeyJ');
    const terminal=await page.waitForFunction(i=>{
      const row=window.frwfCombatTrace().rows[i];
      return i?!!row?.decision:!!row?.end||row?.decision&&row.decision.status!=='started';
    },index,{timeout:16000}).then(()=>true,e=>{
      if(e.name!=='TimeoutError')throw e;
      return false;
    });
    if(!terminal){issues.push('no-decision-'+act);break;}
  }
  return {...await page.evaluate(()=>window.finishStandingPlay()),booking,issues};
}

// The study opens a fresh page for every independent branch. Bound GPU
// process reuse between completed pages. This never restarts a match or
// a failed observation, and does not apply to endurance/room sessions.
export function studyBrowser(launch){
  let browser=null,version=null,completed=0,active=false,closed=false,failed=false;
  async function release(){
    const owned=browser;
    browser=null;
    await owned?.close();
  }
  return {
    async observe(operation){
      if(closed||failed||active)throw Error('Study browser not available.');
      active=true;
      try{
        if(completed===24){
          await release();
          completed=0;
        }
        if(!browser){
          browser=await launch();
          version??=browser.version();
          if(browser.version()!==version)throw Error('Browser version changed during study.');
        }
        const receipt=await operation(browser);
        completed++;
        return receipt;
      }catch(error){
        failed=true;
        throw error;
      }finally{active=false;}
    },
    async close(){
      if(active)throw Error('Cannot end an active observation.');
      closed=true;
      await release();
    }
  };
}

// Refuse an unowned plan before launching a browser or consuming an attempt.
// Once admitted, every failure still retires the entire collection session.
export function playObserver(sessions,bundle,collect){
  return async (request,plan)=>{
    const permitted=request.host==='harness'||request.host==='context'&&bundle?.pin.profile==='arm-reference-v1';
    if(bundle?!permitted||plan?.arithmetic!==bundle.pin.sha256:plan?.arithmetic!==undefined)
      throw Error('Unmatched private standing authority.');
    return sessions.observe(browser=>collect(browser,request,plan));
  };
}

export async function withPlayBrowser(use,bundle=null){
  let sessions,server;
  try{
    server=await createServer({configFile:false,logLevel:'error',appType:'mpa',clearScreen:false,
      server:{host:'127.0.0.1',port:4206,strictPort:true,hmr:false,watch:null,cors:false,open:false}});
    await server.listen();
    const metal=process.platform==='darwin'&&process.arch==='arm64'&&!process.env.FRWF_SWIFTSHADER;
    sessions=studyBrowser(()=>chromium.launch({executablePath:process.env.FRWF_CHROMIUM||undefined,
      args:metal?['--enable-gpu','--use-angle=metal']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}));
    async function collect(browser,request,plan){
      const touch=request.device==='touch',errors=new Set();
      const context=await browser.newContext({hasTouch:touch,isMobile:touch,reducedMotion:'no-preference',
        viewport:touch?{width:390,height:844}:{width:960,height:request.pointer?688:594},deviceScaleFactor:1,serviceWorkers:'block'});
      let timer;
      try{
        await context.route('**/*',route=>{
          const url=route.request().url();
          if(bundle&&url===origin+host+'authority.mjs')
            return route.fulfill({contentType:'text/javascript',body:bundle.code});
          if(new URL(url).origin===origin)return route.continue();
          return route.abort();
        });
        const page=await context.newPage();
        page.on('pageerror',e=>errors.add('page-'+e.name));
        page.on('crash',()=>errors.add('renderer-crash'));
        page.on('response',r=>{if(r.status()>=400&&/\.(glb|gltf|wasm|m?js)(?:\?|$)/.test(r.url()))
          errors.add('asset-'+r.status());});
        page.on('console',m=>{if(/runtime fault|shader error|error compiling|validate_status|could not finish retiring arena resources|could not release old graphics context/i.test(m.text()))
          errors.add('render-fault');});
        page.setDefaultTimeout(30000);
        const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Standing host deadline.')),180000);});
        const receipt=await Promise.race([timeout,request.host==='desk'?desk(page,request):harness(page,request,plan,bundle?.pin.profile)]);
        // Drop GPU resources after the evidence is copied, before opening
        // the next full arena. Never replace a failed frame or attempt.
        if(request.host!=='desk')await Promise.race([timeout,page.evaluate(()=>window.standingPlay.release())]);
        return {...receipt,browser:browser.version(),errors:[...errors]};
      }finally{clearTimeout(timer);await context.close();}
    }
    return await use(playObserver(sessions,bundle,collect));
  }finally{
    try{await sessions?.close();}finally{await server?.close();}
  }
}
