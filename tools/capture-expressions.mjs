// tools/capture-expressions.mjs
// Controlled render checks use the spectator portrait lens and real roster assets.
import {createServer} from 'vite';
import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {fighters} from '../src/league.js';

const dir='test-results/expressions';
await mkdir(dir,{recursive:true});
const server=await createServer({server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
  await server.listen();
  browser=await chromium.launch({executablePath:process.env.FRWF_CHROMIUM||undefined,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']});
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,900));}});
  await page.route('**/faces.capture.html',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));
  await page.goto(server.resolvedUrls.local[0]+'faces.capture.html');
  await page.evaluate(async()=>{
    const T=await import('/node_modules/three/build/three.module.js');
    const {loadActor}=await import('/src/actors.js');
    const {poseCard}=await import('/src/ensemble.js');
    const {stageMoment}=await import('/src/performance.js');
    const {createMatch,step}=await import('/src/simulation.js');
    const {Portrait}=await import('/src/portrait.js');
    const worn={hp:83,hits:20,stamina:9,damageMap:{head:[.62,.59]},wear:[.74,.66]};
    const studio=new Portrait(),scene=new T.Scene();
    const renderer=new T.WebGLRenderer({antialias:true});
    renderer.toneMapping=T.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.03;
    renderer.setSize(384,384);
    studio.camera.zoom=1.18;
    const arena={renderer,camera:{aspect:1}};
    // Hold camera, fighter, gaze, light and posture fixed across the bank.
    // These are direct control studies, separate from match-selected samples.
    window.sheet=async family=>{
      const {applyFace}=await import('/src/face-rig.js');
      const {faceRecipe}=await import('/src/face-performance.js');
      if(!window.sitter){
        const m=createMatch({ids:['thomas','beer_bandit_bill'],seed:17,closeStart:true});
        const actors=await Promise.all(m.options.ids.map(id=>loadActor(id)));
        scene.add(...actors.map(a=>a.root));
        poseCard(actors,m);
        window.sitter=actors[0];
      }
      const actor=window.sitter,size=224;
      renderer.setSize(size,size);
      const sheet=document.createElement('canvas');
      sheet.width=5*size;sheet.height=8*size;
      const ctx=sheet.getContext('2d');
      for(let i=0;i<40;i++){
        applyFace(actor.surfaces[0].face,{...faceRecipe(family,i),weight:1});
        studio.render(arena,actor,.22);
        ctx.drawImage(renderer.domElement,(i%5)*size,Math.floor(i/5)*size);
      }
      return sheet.toDataURL('image/webp',.92).split(',')[1];
    };
    // Hold the time, method and camera fixed. These bookings cover all five
    // eligible healthy pinfall reactions and their low-reserve alternatives.
    window.rematches=async()=>{
      const ids=['thomas','beer_bandit_bill'];
      const actors=await Promise.all(ids.map(id=>loadActor(id)));
      const images={},rows=[];
      scene.add(...actors.map(a=>a.root));
      try{
        for(const seed of [9,10,7,16,1]){
          const row={seed};
          for(const key of ['fresh','worn','loss']){
            const m=createMatch({ids,seed,venue:'turkey_dome',closeStart:true});
            m.tick=3300;
            m.phase='result';
            m.result={winner:key==='loss'?1:0,method:'Pinfall',tick:m.tick};
            for(const p of m.players)p.clock=m.tick;
            if(key!=='fresh')Object.assign(m.players[0],worn);
            m.players[1-m.result.winner].mode='covered';
            poseCard(actors,stageMoment(m,2.35,true));
            studio.render(arena,actors[0],.22);
            row[key]=actors[0].surfaces[0].face.cue.family;
            images['rematch-'+seed+'-'+key]=renderer.domElement.toDataURL('image/webp',.95).split(',')[1];
          }
          rows.push(row);
        }
        return {images,rows};
      }finally{actors.forEach(a=>a.release());scene.clear();}
    };
    window.bout=async()=>{
      const {Arena}=await import('/src/arena.js');
      const {disposeArena}=await import('/src/arena-runtime.js');
      const {facePerformance}=await import('/src/face-performance.js');
      const {fighterCondition}=await import('/src/condition-presentation.js');
      const m=createMatch({ids:['beer_bandit_bill','thomas'],seed:17,venue:'turkey_dome',closeStart:true});
      const canvas=document.createElement('canvas');
      canvas.style.cssText='display:block;width:1280px;height:720px';
      document.body.append(canvas);
      const arena=new Arena(canvas);
      arena.configure('cinema',false);
      await arena.setCard(m.options.ids,m.options.venue);
      const images={},report={};
      function sample(key,frame){
        arena.snap=true;
        arena.poseTick=null;
        arena.draw(frame,1/60);
        images[key]=canvas.toDataURL('image/webp',.95).split(',')[1];
        report[key]=frame.players.map((p,i)=>{
          const cue=facePerformance(frame,p,fighterCondition(p));
          const face=arena.actors[i].surfaces[0].face;
          if(!cue||Math.abs(face.mouth.value.x-cue.corner*cue.weight)>1e-6)
            throw Error('Unexpected arena face for '+p.id+' at '+key);
          return {id:p.id,family:cue.family,variant:cue.variant};
        });
      }
      try{
        sample('entrance',stageMoment(m,1.44,false));
        sample('ready',m);
        while(!m.result&&m.tick<18000)step(m,{});
        if(!m.result)throw Error('CPU match did not finish');
        sample('finish',stageMoment(m,2.35,true));
        arena.configure('performance',true);
        arena.blood=false;
        sample('reduced',m);
        report.result=m.result;
        return {images,report};
      }finally{disposeArena(arena);canvas.remove();}
    };
    window.capture=async id=>{
      const actor=await loadActor(id),other=await loadActor(id==='thomas'?'beer_bandit_bill':'thomas');
      scene.add(actor.root,other.root);
      const m=createMatch({ids:[id,other.id],seed:17,venue:'turkey_dome',closeStart:true});
      const images={};
      const render=(key,state,angle=.22)=>{
        poseCard([actor,other],state);
        studio.render(arena,actor,angle);
        images[key]=renderer.domElement.toDataURL('image/webp',.95).split(',')[1];
      };
      render('intro',stageMoment(m,1.43,false));
      render('bell',m);
      render('side',m,2.8);
      m.tick=3300;
      Object.assign(m.players[0],{clock:m.tick,...worn});
      Object.assign(m.players[1],{clock:m.tick,mode:'covered',hp:41,hits:11,falls:7});
      m.phase='result';
      m.result={winner:0,tick:m.tick,method:'Pinfall'};
      render('pin',stageMoment(m,2.35,true));
      m.result.winner=1;
      render('loss',stageMoment(m,2.35,true));
      actor.release();other.release();scene.clear();
      return images;
    };
  });
  const ids=process.argv.includes('--roster')?Object.keys(fighters):process.argv.slice(2).filter(s=>!s.startsWith('--'));
  for(const id of ids.length?ids:['thomas','beer_bandit_bill','chad','chelsea','dale','mondo']){
    assert.ok(Object.hasOwn(fighters,id));
    const images=await page.evaluate(id=>window.capture(id),id);
    for(const [key,b64] of Object.entries(images))await writeFile(dir+'/'+id+'-'+key+'.webp',Buffer.from(b64,'base64'));
    console.log(id,Object.keys(images).length);
  }
  if(process.argv.includes('--bout')){
    const rematches=await page.evaluate(()=>window.rematches());
    for(const [key,b64] of Object.entries(rematches.images))await writeFile(dir+'/'+key+'.webp',Buffer.from(b64,'base64'));
    await writeFile(dir+'/rematches.json',JSON.stringify(rematches.rows,null,2)+'\n');
    const {images,report}=await page.evaluate(()=>window.bout());
    for(const [key,b64] of Object.entries(images))await writeFile(dir+'/bout-'+key+'.webp',Buffer.from(b64,'base64'));
    await writeFile(dir+'/bout.json',JSON.stringify(report,null,2)+'\n');
    console.log(report);
  }
  if(process.argv.includes('--bank')){
    const {families,faceRecipe}=await import('../src/face-performance.js');
    const recipes=[];
    for(const family of families){
      const data=await page.evaluate(key=>window.sheet(key),family);
      await writeFile(dir+'/bank-'+family+'.webp',Buffer.from(data,'base64'));
      for(let i=0;i<40;i++)recipes.push(faceRecipe(family,i));
      console.log(family,recipes.length);
    }
    await writeFile(dir+'/recipes.json',JSON.stringify(recipes));
  }
  assert.deepEqual(errors,[]);
}finally{await browser?.close();await server.close();}
