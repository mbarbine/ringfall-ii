// tools/capture-ringwear.mjs
// Frame the moving garment. Keep the same camera and lights when
// comparing revisions. Both fighters stay visible during the slam sequence.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createServer} from 'vite';
import {chromium} from '@playwright/test';
import {fighters} from '../src/league.js';
import {gripSequence} from './grip-sequence.mjs';

const flags=process.argv.slice(2);
const dir='test-results/ringwear/'+(flags.includes('--before')?'before':'after');
await mkdir(dir,{recursive:true});
const server=await createServer({cacheDir:'test-results/.vite-ringwear',server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
  await server.listen();
  browser=await chromium.launch({executablePath:process.env.FRWF_CHROMIUM||undefined,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']});
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,660));}});
  await page.route('**/cloth.capture.html',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));
  await page.goto(server.resolvedUrls.local[0]+'cloth.capture.html');
  await page.evaluate(async()=>{
    const T=await import('/node_modules/three/build/three.module.js');
    const {loadActor}=await import('/src/actors.js');
    const {poseCard}=await import('/src/ensemble.js');
    const {createMatch,step}=await import('/src/simulation.js');
    const {stageMoment}=await import('/src/performance.js');
    const {fighters}=await import('/src/league.js');
    const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
    renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(27,1,.05,18);
    scene.background=new T.Color(0x242932);
    const key=new T.DirectionalLight(0xffe4cd,2.7),rim=new T.DirectionalLight(0x9bcaff,3.05);
    scene.add(key,rim,new T.HemisphereLight(0xfff1df,0x485666,1.22));
    window.ringwear=async (id,sequence,quick,kit,motion,before)=>{
      const ids=[id,id==='thomas'?'beer_bandit_bill':'thomas'];
      const actors=await Promise.all(ids.map(fid=>loadActor(fid)));
      const [actor,partner]=actors;
      scene.add(...actors.map(a=>a.root));partner.root.visible=false;
      const shots={},stats=[];
      const height=fighters[id].physics.standingHeightM;
      const draw=(name,angle,wide=false)=>{
        const center=actor.bones.pelvis.getWorldPosition(new T.Vector3());
        if(wide){
          center.lerp(partner.bones.pelvis.getWorldPosition(new T.Vector3()),.5);
          center.y=Math.max(.98,center.y+.18);
        }
        if(!before&&!actor.ringwear?.cloth.visible)throw Error('Missing garment on '+id);
        const width=wide?832:480,px=wide?480:544;
        if(!wide)center.y+=.065*height;
        renderer.setSize(width,px);
        camera.aspect=width/px;camera.updateProjectionMatrix();
        const yaw=(wide?0:actor.root.rotation.y)+angle;
        const aim=(v,x,y,z)=>v.set(x,y,z).applyAxisAngle(new T.Vector3(0,1,0),yaw);
        aim(camera.position,0,wide?1.12:.19,wide?6.48:1.41*height).add(center);
        camera.lookAt(center);
        aim(key.position,-.93,.93,.77);aim(rim.position,.92,.51,-.78);
        renderer.render(scene,camera);
        const gl=renderer.getContext();
        if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL error at '+name);
        shots[name]=renderer.domElement.toDataURL('image/webp',.96).split(',')[1];
        stats.push({id,name,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles});
      };
      try{
        const m=createMatch({ids,seed:17,venue:'turkey_dome',closeStart:true});
        actor.surfaces[0].finish.value.z=kit;
        poseCard(actors,m);draw('ready',.19);
        if(!quick)draw('back',2.86);
        poseCard(actors,stageMoment(m,1.46,false));draw('salute',-.27);
        for(let i=0;i<40;i++){
          step(m,[i===0?{act:'kick'}:{},{}]);
          poseCard(actors,m);
          if(motion&&i%2===0)draw('motion-'+i,.65);
          if(i===12)draw('kick',1.07);
        }
        if(sequence){
          partner.root.visible=true;
          for(const {frame,label} of sequence){
            poseCard(actors,frame);
            if(!label)continue;
            draw(label,.21,true);
            draw(label+'-reverse',3.42,true);
          }
        }
        return {shots,stats};
      }finally{for(const a of actors){scene.remove(a.root);a.release();}}
    };
  });
  const ids=flags.includes('--roster')?Object.keys(fighters):flags.filter(k=>!k.startsWith('--'));
  const stats=[];
  for(const id of ids.length?ids:['thomas','chad','beer_bandit_bill','chelsea','mondo']){
    assert.ok(Object.hasOwn(fighters,id));
    let sequence;
    if(flags.includes('--contact')&&['thomas','chad','beer_bandit_bill','chelsea'].includes(id)){
      sequence=[];
      gripSequence('Slam',{ids:[id,id==='thomas'?'beer_bandit_bill':'thomas'],until:85,observe(t,frame){
        const label=({4:'tie',29:'load',44:'lift',56:'release',65:'fall',70:'impact',84:'recover'})[t];
        if(label==='impact')assert.ok(frame.events.some(e=>e.t===frame.tick&&e.type==='throw'&&e.outcome==='hit'));
        sequence.push({frame:structuredClone(frame),label});
      }});
    }
    const kit=Number(flags.find(k=>k.startsWith('--kit='))?.split('=')[1]??0);
    const result=await page.evaluate(args=>window.ringwear(...args),[id,sequence,flags.includes('--quick'),kit,
      flags.includes('--motion')&&['chad','beer_bandit_bill','thomas','mondo'].includes(id),flags.includes('--before')]);
    for(const [key,b64] of Object.entries(result.shots))
      await writeFile(dir+'/'+id+'-'+key+'.webp',Buffer.from(b64,'base64'));
    stats.push(...result.stats);
    console.log(id,result.stats.length,result.stats[0].calls,result.stats[0].triangles);
  }
  assert.deepEqual(errors,[]);
  await writeFile(dir+'/run.json',JSON.stringify(stats,null,2)+'\n');
}finally{await browser?.close();await server.close();}
