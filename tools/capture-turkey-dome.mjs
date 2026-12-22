// tools/capture-turkey-dome.mjs
import {createServer} from 'vite';
import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {sequence,chairSequence} from './turkey-dome-sequence.mjs';

const dir=process.env.FRWF_CAPTURE_DIR||'test-results/turkey-dome';
await mkdir(dir,{recursive:true});
const server=await createServer({cacheDir:dir+'/.vite',server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
  await server.listen();
  browser=await chromium.launch({executablePath:process.env.FRWF_CHROMIUM||undefined,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']});
  const page=await browser.newPage({viewport:{width:896,height:504}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,300));}});
  page.on('response',r=>{if(r.status()>=400)console.error(r.status(),r.url());});
  await page.route('**/dome.capture.html',r=>r.fulfill({contentType:'text/html',
    body:'<!doctype html><style>body{margin:0}canvas{width:100vw;height:100vh}</style><canvas></canvas>'}));
  await page.goto(server.resolvedUrls.local[0]+'dome.capture.html');
  await page.evaluate(async()=>{
    const {Arena}=await import('/src/arena.js');
    const {clearSightlines}=await import('/src/sightlines.js');
    const {drawEquipment}=await import('/src/environment-render.js');
    const {sampleFrame}=await import('/src/broadcast.js');
    const canvas=document.querySelector('canvas'),arena=new Arena(canvas);
    arena.configure('standard',false);
    window.loadCard=async ids=>arena.setCard(ids,'turkey_dome');
    window.capture=({frames,t,view,slot})=>{
      const match=frames.at(-1),m=t===match.tick?match:sampleFrame(frames.at(-2),match,t);
      const before=JSON.stringify(m);
      for(const frame of frames.slice(0,-1))arena.poseOnDeck(frame);
      arena.snap=true;
      arena.draw(m,1/60,{freeze:true});
      const a=m.players[slot],b=m.players[1-slot];
      if(view!=='broadcast'){
        const x=(a.x+b.x)/2,z=(a.z+b.z)/2;
        const outside=a.outside&&b.outside;
        const flight=view==='mat' && !!a.airFrom;
        const y=flight?1.1:view==='hoist'?1.42:view==='mat'?-.06:view==='aisle'?.34:
          view==='side'?.66:outside?.26:1.1;
        const offset=flight?[5.8,2.6,3.8]:view==='aisle'?[-5.6,2.16,1.6]:view==='hoist'?[.5,1.24,6.3]:view==='chair'?[3.7,.59,1.43]:view==='reverse'?[3.16,.76,-2.5]:
          view==='rope'?[.5,1.2,4.6]:view==='mat'?[4.7,3.1,3.1]:[5.74,2.7,4.1];
        arena.camera.position.set(x+offset[0],y+offset[1],z+offset[2]);
        arena.target.set(x,y,z);
        arena.camera.fov=39;arena.camera.updateProjectionMatrix();
        arena.camera.lookAt(arena.target);
        arena.camera.updateMatrixWorld(true);
        if(arena.scene.fog?.isFog){
          arena.scene.fog.near=arena.camera.position.distanceTo(arena.target)+2;
          arena.scene.fog.far=arena.scene.fog.near+13;
        }
        drawEquipment(arena.decoration.equipment,m,arena.actors);
        for(const rope of arena.ropes??[]){
          const axis=rope.position.x?'x':'z',plane=rope.position[axis];
          rope.visible=rope.loadedEdge || !rope.hideCatch && (arena.camera.position[axis]-plane)*(arena.target[axis]-plane)>=0;
        }
        clearSightlines(arena.decoration,arena.camera.position,arena.actors,m,false,null);
        arena.renderer.render(arena.scene,arena.camera);
      }
      return {same:before===JSON.stringify(m),tick:t,view,slot,
        retreat:arena.decoration.fans.filter(f=>f.retreat>.01).length+(arena.decoration.gallery?.review().retreating??0),
        occupied:!m.objects.some(o=>o.seat)||arena.decoration.equipment.models.chair.visible,
        cloth:arena.actors.map(a=>a.ringwear?.cloth.visible),
        image:canvas.toDataURL('image/jpeg',.9)};
    };
  });
  const results=[];
  for(const [kind,run] of [['chair',chairSequence],['match',sequence]]){
    for(const slot of [0,1]){
      if(process.env.SCENE && process.env.SCENE!==kind)continue;
      const frames=[];
      const m=run(slot,state=>frames.push(structuredClone(state)));
      const tick=id=>m.events.find(e=>e.type===id).t;
      const shots=kind==='chair'?[[20,'chair'],[33,'reverse'],[49,'chair'],[65,'chair'],[81,'reverse'],
        [97,'chair'],[106.5,'chair'],[112,'reverse'],[143,'chair']]:
        [[35,'broadcast'],[tick('punch')+4,'rope'],[tick('hoist')+27,'hoist'],[tick('lift')+19,'side'],
        [tick('break')+3,'side'],[tick('throw')+17,'side'],[tick('climb')+27,'broadcast'],
        [tick('dive-roll')+8.5,'mat'],[tick('dive-miss')+6,'mat'],[tick('dive-miss')+22,'aisle'],[524,'mat']];
      await page.evaluate(ids=>window.loadCard(ids),m.options.ids);
      for(const [t,view] of shots){
        const name=kind+'-'+slot+'-'+t+'-'+view;
        if(process.env.SHOTS&&!new RegExp(process.env.SHOTS).test(name))continue;
        const {image,...row}=await page.evaluate(params=>window.capture(params),
          {frames:frames.slice(Math.max(0,Math.ceil(t)-22),Math.ceil(t)),t,view,slot});
        assert.ok(row.same && row.occupied && row.cloth.every(Boolean),name);
        if(view==='aisle')assert.ok(row.retreat>0,name);
        results.push({name,...row});
        await writeFile(dir+'/'+name+'.jpg',Buffer.from(image.split(',')[1],'base64'));
        console.log(name,row.retreat);
      }
    }
  }
  await writeFile(dir+'/results.json',JSON.stringify(results,null,2));
  assert.deepEqual(errors,[]);
}finally{
  await browser?.close();
  await server.close();
}
