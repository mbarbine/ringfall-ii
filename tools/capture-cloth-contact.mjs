// tools/capture-cloth-contact.mjs
// Frame the moving garment. Keep the same camera and lights when
// comparing revisions. Both fighters stay visible during the slam sequence.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createServer} from 'vite';
import {chromium} from '@playwright/test';
import {gripSequence} from './grip-sequence.mjs';
import {meshPolicy} from '../src/support-map.js';
import {batches} from './cloth-scenes.mjs';

import {stageContact} from './surface-poses.mjs';
import {currentCatalog} from './combat-motion-review.mjs';

const catalog=process.argv.includes('--catalog')?currentCatalog():null;
const dense=process.argv.includes('--dense');
const quickView=!!catalog&&process.env.FRWF_QUICK==='1';
const pairs=process.argv.includes('--pairs');
const flags=process.argv.slice(2).filter(x=>!x.startsWith('--'));
const dir=catalog?(dense?'test-results/cloth-window':'test-results/cloth-catalog'):pairs?'test-results/cloth-pairs':'test-results/cloth-contact';
const stress=[
  ['power','Powerbomb',['wrecking_ball','chelsea'],{22:'grip',34:'rise',37:'load',46:'lift',61:'top',94:'release',109:'fall'}],
  ['turn','Throw',['britt','justin'],{43:'grip',49:'lift',55:'pivot',64:'roll',73:'release'}],
  ['rear','Switch → Slam',['chad','holly_claw'],{43:'catch',52:'up',55:'turn',64:'release',85:'floor'},1],
  ['wheel','Throw',['gil','vex'],{61:'up',64:'rotate',70:'roll',73:'release'},1],
  ['drive','Throw',['chad','holly_claw'],{46:'up',58:'down'}],
  ['knee','Throw',['mondo','chelsea'],{28:'load',31:'fold',34:'release'},1]
];
await mkdir(dir,{recursive:true});
const server=await createServer({optimizeDeps:{noDiscovery:true,include:[]},cacheDir:'test-results/.vite-contacts',server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
  await server.listen();
  browser=await chromium.launch({executablePath:process.env.FRWF_CHROMIUM||undefined,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']});
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,660));}});
  await page.route('**/cloth.capture.html',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));
  const install=async quick=>{
    const T=await import('/node_modules/three/build/three.module.js');
    const {loadActor}=await import('/src/actors.js');
    const {measureCloth}=await import('/tools/cloth-intersections.mjs');
    const {poseCard}=await import('/src/ensemble.js');
    const {fighters}=await import('/src/league.js');
    const renderer=new T.WebGLRenderer({antialias:!quick,preserveDrawingBuffer:true});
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
      const shots={},stats=[],checks=[];
      const height=fighters[id].physics.standingHeightM;
      const draw=(name,angle,wide)=>{
        const center=actor.bones.pelvis.getWorldPosition(new T.Vector3());
        center.lerp(partner.bones.pelvis.getWorldPosition(new T.Vector3()),.5);
        center.y=wide?Math.max(.98,center.y+.18)-.07:center.y+.08+.065*height;
        if(actors.some(a=>!a.ringwear.cloth.visible))throw Error('Missing garment on '+ids);
        const width=quick?400:768,px=quick?300:558;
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
            checks.push({tick:m.tick,...measureCloth(actors)});
            draw(slug+'-'+label,.27,wide);
            if(!quick)draw(slug+'-'+label+'-back',3.44,wide);
          }
        }
        return {shots,stats,checks};
      }finally{for(const a of actors){scene.remove(a.root);a.release();}}
    };
  };
  const stats=[];
  let batch=0;
  const scenes=catalog?flags.map(id=>{
    assert.ok(catalog.has(id),'Unknown move '+id);
    return [id,null,['holly_claw','mondo'],[]];
  }):pairs?stress:batches;
  assert.ok(scenes.length,'Provide move IDs for --catalog');
  for(const [slug,move,ids,labels,slot=0] of scenes){
    if(flags.length&&!flags.includes(slug))continue;
    // Release the WebGL context and compiled rig programs between
    // batches on software renderers with limited graphics memory.
    if(!batch||(catalog&&batch%5===0)){
      await page.goto(server.resolvedUrls.local[0]+'cloth.capture.html');
      await page.evaluate(install,quickView);
    }
    batch++;
    const frames=[];
    if(catalog){
      const {ages,sample}=stageContact(catalog.get(slug),ids,dense);
      labels.push(...(dense?ages.map(t=>'tick-'+t):['before','contact','after']));
      ages.forEach((age,i)=>frames.push({m:structuredClone(sample(age)),label:labels[i],wide:true}));
    }else gripSequence(move,{ids,slot,until:Math.max(...Object.keys(labels))-1,observe(i,m){
      if(pairs&&i%3)return;
      const wide=pairs?i>65||slot===1:move!=='Rear hold'&&i>=29;
      const frame=structuredClone(m);
      if(pairs)frame.options.traversal=meshPolicy;
      frames.push({m:frame,label:labels[m.tick],wide});
    }});
    const result=await page.evaluate(args=>window.contact(...args),[ids,frames,slug]);
    assert.equal(result.stats.length,(quickView?1:2)*Object.keys(labels).length,slug);
    for(const [key,b64] of Object.entries(result.shots))
      await writeFile(dir+'/'+key+'.webp',Buffer.from(b64,'base64'));
    if(pairs||catalog)for(const row of result.checks)
      assert.equal(row.self+row.waist+row.pair,0,slug+' '+JSON.stringify(row));
    stats.push(...result.stats);
    console.log(slug,result.stats.length);
  }
  assert.deepEqual(errors,[]);
  await writeFile(dir+'/run.json',JSON.stringify(stats,null,2)+'\n');
}finally{await browser?.close();await server.close();}
