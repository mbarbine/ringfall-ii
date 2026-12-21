// tools/capture-move-atlas.mjs
// Run after move-atlas.mjs. Only match-derived ticks qualify for screenshots.
import {chromium} from '@playwright/test';
import {createServer} from 'vite';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
const dir=process.argv[2]||'test-results/move-atlas';
const rows=JSON.parse(await readFile(dir+'/poses.json','utf8'));
const wanted=new Set(process.argv.slice(3));
const selected=rows.filter(r=>r.clip&&(!wanted.size||wanted.has(r.id)));
if(!selected.length||wanted.size&&wanted.size!==selected.length)throw Error('Requested move lacks a replay clip');
const revision=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const server=await createServer({configFile:false,server:{host:'127.0.0.1',port:0,open:false}});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.FRWF_CHROMIUM||undefined,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:960,height:540}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const url=server.resolvedUrls.local[0];
 await page.route(url,route=>route.fulfill({contentType:'text/html',body:'<style>body{margin:0}canvas{width:100vw;height:100vh}</style><canvas></canvas>'}));
 await page.goto(url);
 await page.evaluate(async()=>{
  const {Arena}=await import('/src/arena.js');
  const {step,createMatch}=await import('/src/simulation.js');
  const arena=new Arena(document.querySelector('canvas'));
  arena.configure('performance',false);
  let card;
  window.replayClip=async(clip,angle,tick)=>{
   const ids=clip.ids??['chad','dale'];
   if(card!==ids.join('/')){
    await arena.setCard(ids,'dome');
    card=ids.join('/');
    window.state=null;
   }
   if(!window.state||window.state.key!==clip.id+angle){
    const m=createMatch({mode:'singles',seed:clip.seed,ids,venue:'dome',spacing:'footwork-v3'});
    window.state={key:clip.id+angle,m};
    arena.angle=angle;arena.snap=true;
    for(const actor of arena.actors)actor.transition.tick=-99;
    while(m.tick<clip.start-8&&!m.result)step(m);
   }
   const m=window.state.m;
   while(m.tick<tick&&!m.result){step(m);arena.draw(m,1/60);}
   const f=m.players[clip.slot];
   const id=f.mode==='grip'?f.inside?.id:f.mode==='attack'?(f.objectMove?.moveId??f.action):f.matPlay?.id??f.action;
   if(m.tick!==tick||id!==clip.id||f.mode!==clip.mode)throw Error('Replay mismatch '+clip.id);
   if(arena.renderer.getContext().isContextLost())throw Error('Lost WebGL context');
   return {tick,id,ids,angle,slot:f.slot,seed:clip.seed,eye:arena.camera.position.toArray(),look:arena.target.toArray()};
  };
 });
 for(const {id,clip} of selected){
  const folder=dir+'/frames/'+id;
  await mkdir(folder,{recursive:true});
  for(const angle of ['Auto','Hard cam','Ringside']){
   for(const part of [0,.25,.5,.75,1]){
    const tick=clip.ticks[Math.round(part*(clip.ticks.length-1))];
    const meta=await page.evaluate(args=>window.replayClip(...args),[clip,angle,tick]);
    const path=folder+'/'+angle.replace(' ','-')+'-'+tick;
    await page.screenshot({path:path+'.png'});
    if(errors.length)throw Error(errors.join('\n'));
    await writeFile(path+'.json',JSON.stringify({...meta,revision}));
   }
  }
 }
}finally{await browser?.close();await server.close();}
