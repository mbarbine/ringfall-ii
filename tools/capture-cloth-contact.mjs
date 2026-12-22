// tools/capture-cloth-contact.mjs
// Frame the moving garment. Keep the same camera and lights when
// comparing revisions. Both fighters stay visible during the slam sequence.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createServer} from 'vite';
import {chromium} from '@playwright/test';
import {gripSequence} from './grip-sequence.mjs';
import {batches} from './cloth-scenes.mjs';

const flags=process.argv.slice(2);
const dir='test-results/cloth-contact';
await mkdir(dir,{recursive:true});
const server=await createServer({cacheDir:'test-results/.vite-contacts',server:{host:'127.0.0.1',port:0},logLevel:'error'});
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
    const {fighters}=await import('/src/league.js');
    const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
    renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(27,1,.05,18);
    scene.background=new T.Color(0x242932);
    const key=new T.DirectionalLight(0xffe4cd,2.7),rim=new T.DirectionalLight(0x9bcaff,3.05);
    scene.add(key,rim,new T.HemisphereLight(0xfff1df,0x485666,1.22));
    window.contact=async (ids,frames,slug)=>{
      const [id]=ids;
      const actors=await Promise.all(ids.map(fid=>loadActor(fid)));
      const [actor,partner]=actors;
      scene.add(...actors.map(a=>a.root));
      const shots={},stats=[];
      const height=fighters[id].physics.standingHeightM;
      const draw=(name,angle,wide)=>{
        const center=actor.bones.pelvis.getWorldPosition(new T.Vector3());
        center.lerp(partner.bones.pelvis.getWorldPosition(new T.Vector3()),.5);
        center.y=wide?Math.max(.98,center.y+.18)-.07:center.y+.08+.065*height;
        if(actors.some(a=>!a.ringwear.cloth.visible))throw Error('Missing garment on '+ids);
        const width=768,px=558;
        renderer.setSize(width,px);
        camera.aspect=width/px;camera.updateProjectionMatrix();
        const yaw=angle;
        const aim=(v,x,y,z)=>v.set(x,y,z).applyAxisAngle(new T.Vector3(0,1,0),yaw);
        aim(camera.position,0,wide?.66:.29,wide?6.95:3.18).add(center);
        camera.lookAt(center);
        aim(key.position,-.93,.93,.77);aim(rim.position,.92,.51,-.78);
        renderer.render(scene,camera);
        const gl=renderer.getContext();
        if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL error at '+name);
        shots[name]=renderer.domElement.toDataURL('image/webp',.96).split(',')[1];
        stats.push({id,name,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles});
      };
      try{
        for(const {m,label,wide} of frames){
          poseCard(actors,m);
          if(label){
            draw(slug+'-'+label,.27,wide);
            draw(slug+'-'+label+'-back',3.44,wide);
          }
        }
        return {shots,stats};
      }finally{for(const a of actors){scene.remove(a.root);a.release();}}
    };
  });
  const stats=[];
  for(const [slug,move,ids,labels] of batches){
    if(flags.length&&!flags.includes(slug))continue;
    const frames=[];
    gripSequence(move,{ids,until:Math.max(...Object.keys(labels))-1,observe(i,m){
      const wide=move!=='Rear hold'&&i>=29;
      frames.push({m:structuredClone(m),label:labels[m.tick],wide});
    }});
    const result=await page.evaluate(args=>window.contact(...args),[ids,frames,slug]);
    assert.equal(result.stats.length,2*Object.keys(labels).length,slug);
    for(const [key,b64] of Object.entries(result.shots))
      await writeFile(dir+'/'+key+'.webp',Buffer.from(b64,'base64'));
    stats.push(...result.stats);
    console.log(slug,result.stats.length);
  }
  assert.deepEqual(errors,[]);
  await writeFile(dir+'/run.json',JSON.stringify(stats,null,2)+'\n');
}finally{await browser?.close();await server.close();}
