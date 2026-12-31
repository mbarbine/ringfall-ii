import {test,expect} from '@playwright/test';
import {openDeskSection} from './desk-navigation.mjs';
import {createMatch,step,cleanInput,currentRules} from '../../src/simulation.js';

test.use({trace:{mode:'retain-on-failure',screenshots:false,snapshots:false}});

// Use an ordinary neutral opening. The opponent earns the throw. No state,
// viewport data, player motion, DOM labels or clock values are supplied.
function overpass(){
  const m=createMatch({rules:currentRules,mode:'singles',ids:['chad','dale'],venue:'dome',seed:1,closeStart:true});
  const input=cleanInput({},currentRules),options=structuredClone(m.options);
  while(m.phase==='live'&&m.tick<197)step(m,{0:input});
  expect(m.events.find(e=>e.type==='throw')).toMatchObject({slot:1,t:81,outcome:'hit',label:'Overpass · Drive'});
  return {v:currentRules,options,changes:[[0,input]]};
}

function observe(){
  const call=document.querySelector('#broadcast-call'),feed=document.querySelector('#feed');
  const seen=window.callStudy={first:null,last:null,contact:null,settled:null,later:null,expired:null,issues:[]};
  const visible=node=>node.getClientRects().length>0&&getComputedStyle(node).visibility==='visible';
  const box=node=>{
    const {left,top,right,bottom}=node.getBoundingClientRect();
    return {left,top,right,bottom};
  };
  const controls='.buttons button,#stick,#more-moves,#pause,#director button,#calls button,#rough button,#hardline,#coach,.live-score,.clock';
  const overlap=(a,b)=>Math.min(a.right,b.right)>Math.max(a.left,b.left)&&
    Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top);
  function inspect(){
    const tick=window.frwfArenaEvidence?.()?.authorityTick;
    if(tick>=196){seen.expired={tick,visible:!!visible(call)};return;}
    if(tick>=81&&visible(call)){
      const bounds=box(call),hit=visible(feed)&&feed.dataset.outcome==='taken';
      const r={tick,text:call.textContent,bounds,hit:hit&&box(feed)};
      seen.first??=r;seen.last=r;
      if(hit)seen.contact??=r;
      if(hit&&tick>=86)seen.settled??={...r,scores:[...document.querySelectorAll('.live-score')].map(box),
        clock:box(document.querySelector('.clock')),row:box(call.parentElement)};
      if(tick>115&&!visible(feed))seen.later??=r;
      if(bounds.left<0||bounds.top<0||bounds.right>innerWidth||bounds.bottom>innerHeight||
        call.scrollWidth>call.clientWidth+1||call.scrollHeight>call.clientHeight+1||
        getComputedStyle(call).pointerEvents!=='none')seen.issues.push('bounds');
      for(const node of document.querySelectorAll(controls+',#feed')){
        if(visible(node)&&overlap(bounds,box(node)))seen.issues.push([tick,node.id||node.dataset.control||node.tagName]);
      }
    }
    requestAnimationFrame(inspect);
  }
  requestAnimationFrame(inspect);
}

for(const [label,width,height,touch] of [['keyboard',1280,800,false],['portrait',390,844,true],['landscape',844,390,true]]){
  test.describe(label,()=>{
    test.use({viewport:{width,height},deviceScaleFactor:1,hasTouch:touch,isMobile:touch});
    test('ringside captions share the throw with the outcome and stay clear of live controls',async({page},info)=>{
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(tape=>localStorage.setItem('ringfall2.replay',JSON.stringify(tape)),overpass());
      await page.goto('/?gameplayEvidence=1');
      await page.locator('#controls').click();
      await page.locator('#captions').check();
      await page.locator('#entrances').uncheck();
      await page.locator('#graphics').selectOption('cinema');
      await page.locator('#close-help').click();
      await openDeskSection(page,'custom-match');
      await page.evaluate(observe);
      await page.locator('#last-replay').click();
      await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
      await page.waitForFunction(()=>window.callStudy.first||window.callStudy.expired,null,{timeout:30000});
      await page.screenshot({path:info.outputPath('ringside-'+label+'.png'),timeout:15000});
      await page.waitForFunction(()=>window.callStudy.expired,null,{timeout:30000});
      const read=await page.evaluate(()=>window.callStudy);
      await info.attach('ringside-'+label,{contentType:'application/json',body:JSON.stringify({read,errors})});
      expect(errors).toEqual([]);
      expect(read.first?.text).toMatch(/Dale Damage · Overpass · Drive/i);
      expect(read.first.tick).toBeGreaterThanOrEqual(81);
      expect(read.contact?.hit).toBeTruthy();
      if(label==='landscape'){
        expect(read.contact.bounds.top).toBeLessThan(read.contact.hit.bottom);
        expect(read.settled?.bounds.bottom).toBeLessThan(90);
        expect(read.settled?.hit.bottom).toBeLessThan(90);
      }
      expect(read.later?.tick).toBeGreaterThan(115);
      expect(read.expired.visible).toBe(false);
      expect(read.issues).toEqual([]);
    });
  });
}
