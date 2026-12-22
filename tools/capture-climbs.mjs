// tools/capture-climbs.mjs
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createServer} from 'vite';
import {chromium} from '@playwright/test';
import {take,slamTake,comboTake,reboundTake} from './climb-sequence.mjs';

import {physicsTake} from './physics-sequence.mjs';
import {freeTake} from './free-sequence.mjs';

const physics=process.env.FRWF_PHYSICS==='1';
const audit=process.env.FRWF_MEASURE_CLOTH==='1';
const quality=process.env.FRWF_CAPTURE_QUALITY==='performance'?'performance':'standard';
const free=physics||process.env.FRWF_FREE==='1';
const dir=process.env.FRWF_CAPTURE_DIR||(physics?'test-results/physics':free?'test-results/vault':'test-results/climbs');
await mkdir(dir,{recursive:true});
const server=await createServer({cacheDir:dir+'/.vite',server:{host:'127.0.0.1',port:0,hmr:false,watch:null},logLevel:'error'});
let browser;
try{
  await server.listen();
  browser=await chromium.launch({executablePath:process.env.FRWF_CHROMIUM||undefined,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage',
      ...(process.env.FRWF_SOFTWARE_COMPOSITOR==='1'?['--disable-gpu-compositing','--num-raster-threads=2']:[])]});
  const page=await browser.newPage({viewport:{width:800,height:450}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.route('**/review.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><style>*{margin:0}canvas{width:100vw;height:100vh}</style><canvas></canvas>'}));
  await page.goto(server.resolvedUrls.local[0]+'review.html');
  await page.evaluate(async ({audit,quality})=>{
    const measure=audit?(await import('/tools/cloth-intersections.mjs')).measureCloth:null;
    const {Arena}=await import('/src/arena.js');
    const {sampleFrame}=await import('/src/broadcast.js');
    const {clearSightlines}=await import('/src/sightlines.js');
    const canvas=document.querySelector('canvas'),arena=new Arena(canvas);
    arena.configure(quality,false);
    window.card=(ids,v)=>arena.setCard(ids,v);
    window.shot=({frames,tick,kind,slot,view})=>{
      const end=frames.at(-1),m=end.tick===tick?end:sampleFrame(frames.at(-2),end,tick);
      const before=JSON.stringify(m);
      if(audit)for(const actor of arena.actors)actor.qualification={};
      for(const q of frames.slice(0,-1))arena.poseOnDeck(q);
      arena.snap=true;
      arena.draw(m,1/60,view==='live'?null:{freeze:true});
      if(view!=='live'){
        const a=m.players[slot],b=m.players[1-slot];
        const side=slot?-1:1,slam=kind==='slam'||kind==='fold',ring=kind==='tower'||kind==='table'||kind==='apron'||kind==='steps';
        const x=(a.x+b.x)/2,z=(a.z+b.z)/2,y=kind==='takeover'?2:slam?1.22:ring?.56:kind==='chain'?.97:kind==='rebound'?1.02:kind==='cage'?1.88:1.56;
        arena.target.set(x,y,z);
        arena.camera.position.set(x+(slam?side*1.7:kind==='steps'?-5.15:ring?6.15:kind==='yard'?side*3.75:side*5.48),y+(slam?1:1.4),z+(slam?5:kind==='steps'?side*3.4:ring?side*1.8:kind==='yard'?5:3.6));
        arena.camera.fov=40;arena.camera.updateProjectionMatrix();arena.camera.lookAt(arena.target);
        arena.camera.updateMatrixWorld(true);
        if(arena.scene.fog?.isFog){arena.scene.fog.near=8;arena.scene.fog.far=22;}
        arena.decoration.climbs.update(m,arena.camera.position);
        clearSightlines(arena.decoration,arena.camera.position,arena.actors,m,false,null);
        // Leave space above the higher launch and below the receiver.
        let extent=0;
        for(const actor of arena.actors)for(const k of ['head','leftFoot','rightFoot','leftHand','rightHand']){
          const v=actor.bones[k].getWorldPosition(arena.target.clone()).project(arena.camera);
          extent=Math.max(extent,Math.abs(v.x),Math.abs(v.y));
        }
        if(extent>.89){
          arena.camera.fov=2*Math.atan(Math.tan(Math.PI/9)*extent/.89)*180/Math.PI;
          arena.camera.updateProjectionMatrix();
        }
        arena.renderer.render(arena.scene,arena.camera);
      }
      const points=arena.actors.map(a=>['head','pelvis','leftFoot','rightFoot'].map(k=>{
        const v=a.bones[k].getWorldPosition(arena.target.clone());
        const height=v.y;
        v.project(arena.camera);
        return [v.x,v.y,height];
      }));
      const cloth=measure?.(arena.actors);
      const contacts=audit?arena.actors.map(a=>({
        external:a.qualification?.rigid?.external??0,swept:a.ringwear?.contact?.sweeps??0
      })):undefined;
      return {same:before===JSON.stringify(m),points,cloth,contacts,image:canvas.toDataURL('image/jpeg',.89)};
    };
  },{audit,quality});
  const summary=[];
  const scenes=physics?[['yard','ramp','punch'],['turkey_dome','steps','corner'],
    ['yard','cases','jump'],['turkey_dome','tower','jump'],['yard','railFall','check'],
    ['turkey_dome','slam','slam'],['turkey_dome','fold','powerbomb'],['yard','collapse','check']]:free?[['yard','yard','punch'],['turkey_dome','apron','kick'],
    ['yard','takeover','grapple'],['yard','check','check'],['yard','brace','brace'],['turkey_dome','slam','slam']]:[['yard','tree','jump'],['underground','cage','grapple'],
      ['backstage','wall','kick'],['turkey_dome','table','pull'],['turkey_dome','slam','slam'],['yard','chain','headbutt'],['backstage','rebound','grapple']];
  for(const [venue,kind,key] of scenes){
    for(const slot of [0,1]){
      if(process.env.SCENE&&!new RegExp(process.env.SCENE).test(kind+slot))continue;
      let s,ticks;
      if(physics)({s,ticks}=physicsTake(kind,slot));
      else if(free)({s,ticks}=freeTake(kind,slot));
      else{
        const chain=kind==='chain',slam=kind==='slam';
        s=kind==='rebound'?reboundTake(venue,'wall',slot):chain?comboTake(slot,slot?'punch':'none'):slam?slamTake(slot):take(venue,kind,slot,key);
        const event=s.m.events.find(e=>e.type===(kind==='rebound'?'scenery-hit':chain?'gear-link':slam?'throw':key==='pull'?'climb-fall':'takeoff'));
        const t=event.t;
        ticks=kind==='rebound'?[1,9,13,22,34,61,89,117,147]:chain?[16,32,40,50,57.5,65,79,100]:slam?[20,36,51,64.5,73,82,t+3,t+24]:key==='pull'?[1,13,t-10,t-1,t+11,t+30,t+84]:
          [1,Math.floor(t*.42),t-3,t+5.5,t+16,s.m.events.find(e=>e.type==='dive-hit').t+2,t+65];
      }
      if(audit&&physics&&kind==='fold')ticks=[12,33,35.5,36,62.5,111,149];
      await page.evaluate(({ids,v})=>window.card(ids,v),{ids:s.m.options.ids,v:venue});
      for(const [i,tick] of ticks.entries()){
        if(process.env.SHOTS&&!new RegExp(process.env.SHOTS).test(String(i)))continue;
        if(process.env.FRAME&&!new RegExp(process.env.FRAME).test(kind+'-'+i))continue;
        const view=(free?i===0||i===ticks.length-1:i===0||i===2||i===ticks.length-1)?'live':'side';
        const name=kind+'-'+slot+'-'+i;
        const frames=s.frames.slice(Math.max(0,Math.ceil(tick)-10),Math.ceil(tick));
        const {same,image,points,cloth,contacts}=await page.evaluate(p=>window.shot(p),{frames,tick,kind,slot,view});
        assert.ok(same && points.flat(2).every(Number.isFinite),name);
        const extent=Math.max(...points.flat().flatMap(([x,y])=>[Math.abs(x),Math.abs(y)]));
        await writeFile(dir+'/'+name+'.jpg',Buffer.from(image.split(',')[1],'base64'));
        summary.push({name,venue,kind,key,slot,tick,view,extent,points,cloth,contacts,quality});
        console.log(name,tick,extent.toFixed(2));
      }
    }
  }
  await writeFile(dir+'/results.json',JSON.stringify(summary,null,2));
  assert.deepEqual(errors,[]);
  if(audit){
    assert.ok(summary.length,'No matching captures');
    for(const slot of [0,1]){
      const fall=summary.filter(q=>q.kind==='railFall'&&q.slot===slot);
      if(fall.length===12)assert.ok(fall.some(q=>q.contacts.every(c=>c.external>0)),'No paired contacts in slot '+slot);
    }
    for(const row of summary)assert.deepEqual(row.cloth,{self:0,pair:0,waist:0},row.name+' at '+row.tick);
  }
  assert.deepEqual(summary.filter(q=>q.extent>=1).map(q=>q.name),[],'Cropped landmarks');
}finally{
  await browser?.close();await server.close();
}
