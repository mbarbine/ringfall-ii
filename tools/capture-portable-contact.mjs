// tools/capture-portable-contact.mjs
// Matched shipping actors and props, camera and light, with native input frames.
import assert from 'node:assert/strict';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
import {chromium} from '@playwright/test';
import {portableContactScene} from './portable-contact-scenes.mjs';

const verb=process.env.FRWF_CAPTURE_VERB??'sweep';
assert.ok(['sweep','thrust'].includes(verb),'Select sweep or thrust');
const dir=resolve(process.argv[2]??(verb==='sweep'?'test-results/portable-contact':'test-results/portable-thrust'));
await mkdir(dir,{recursive:true});
const root=process.env.FRWF_CAPTURE_ROOT??process.cwd();
const {readSourceIdentity}=await import(pathToFileURL(resolve(root,'tests/browser/source-identity.mjs')).href);
const identity={...readSourceIdentity(),renderRoot:root,files:await Promise.all(['src/object-pose.js','src/prop-presentation.js','src/environment-render.js',
 'src/actors.js','src/ensemble.js','src/simulation.js','src/environment-moves.js','src/object-combat.js','public/kit/folding-chair.glb','public/kit/galvanized-trash-bin.glb'].map(async path=>
 ({path,sha256:createHash('sha256').update(await readFile(resolve(root,path))).digest('hex')})))};
const filters=new Set((process.env.FRWF_CAPTURE_CASES??'').split(',').filter(Boolean));
const seat=Number(process.env.FRWF_CAPTURE_SEAT??0);
assert.ok(seat===0||seat===1,'Capture seat must be 0 or 1');
const server=await createServer({root,cacheDir:resolve(root,'test-results/.vite-portable-'+seat),
 optimizeDeps:{noDiscovery:true,include:[]},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.FRWF_CHROMIUM||undefined,
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']});
 const page=await browser.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,600))}});
 await page.route('**/portable.capture.html',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));
 await page.goto(server.resolvedUrls.local[0]+'portable.capture.html');
 await page.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js');
  const {loadActor}=await import('/src/actors.js');
  const {poseCard}=await import('/src/ensemble.js');
  const {stageEquipment,drawEquipment}=await import('/src/environment-render.js');
  const {loadVenueAsset,fitVenueAsset}=await import('/src/scenery.js');
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(960,720);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,4/3,.05,30);
  scene.background=new T.Color(0x242932);
  const key=new T.DirectionalLight(0xffe4cd,2.7),rim=new T.DirectionalLight(0x9bcaff,3.05);
  scene.add(key,rim,new T.HemisphereLight(0xfff1df,0x485666,1.22));
  const floor=new T.Mesh(new T.PlaneGeometry(40,40),new T.MeshStandardMaterial({color:0x474951,roughness:1}));
  floor.rotation.x=-Math.PI/2;floor.position.y=-.67;scene.add(floor);
  const props=new T.Group();scene.add(props);
  const equipment=await stageEquipment(loadVenueAsset,fitVenueAsset,props,false,{});
  window.contact=async ({ids,frames,kind,outcome,impact},mode)=>{
   const actors=await Promise.all(ids.map(id=>loadActor(id)));
   for(const actor of actors)actor.lightRig=mode==='light';
   scene.add(...actors.map(a=>a.root));
   const shots={},stats=[];
   try{
    for(const {m,label} of frames){
     const before=JSON.stringify(m);poseCard(actors,m,true,mode==='reduced');drawEquipment(equipment,m,actors,mode==='reduced');
     if(JSON.stringify(m)!==before)throw Error('Renderer changed the recorded match');
     for(const [id,model] of Object.entries(equipment.models))if(id!==kind)model.visible=false;
     if(!label)continue;
     const center=actors[0].bones.pelvis.getWorldPosition(new T.Vector3())
      .lerp(actors[1].bones.pelvis.getWorldPosition(new T.Vector3()),.5);center.y=.38;
     for(const [angle,yaw] of [['front',Math.PI/2+.32],['reverse',-Math.PI/2-.32]]){
      camera.position.set(0,.9,5.4).applyAxisAngle(new T.Vector3(0,1,0),yaw).add(center);camera.lookAt(center);
      key.position.set(-2,4,3);rim.position.set(2,3,-3);renderer.render(scene,camera);
      if(renderer.getContext().getError()!==0)throw Error('WebGL error');
      const name=[kind,outcome,mode,label,angle].join('-');
      shots[name]=renderer.domElement.toDataURL('image/webp',.96).split(',')[1];
      stats.push({name,tick:m.tick,impact,mode,kind,outcome,triangles:renderer.info.render.triangles});
     }
    }
    return {shots,stats};
   }finally{for(const actor of actors){scene.remove(actor.root);actor.release()}}
  };
 });
 const stats=[],receipts=[];
 for(const kind of ['bin','chair'])for(const outcome of ['hit','guard','miss']){
  const scene=portableContactScene({kind,outcome,seat,verb});
  const expected=outcome==='guard'?'block':outcome==='miss'&&verb==='thrust'?'evade':outcome;
  assert.equal(scene.contact?.outcome??'miss',expected);
  if(outcome==='miss')assert.equal(scene.final.players[1-seat].hp,100);
  assert.equal(scene.nextMode,'dodge');
  receipts.push({kind,seat,outcome,started:scene.started,impact:scene.impact,recovery:scene.recovery,nextMode:scene.nextMode,contact:scene.contact});
  for(const mode of ['normal','light','reduced']){
   if(filters.size&&!filters.has([kind,outcome,mode].join(':')))continue;
   const result=await page.evaluate(args=>window.contact(...args),[scene,mode]);
   assert.equal(result.stats.length,6);
   for(const [name,b64] of Object.entries(result.shots))await writeFile(dir+'/'+name+'.webp',Buffer.from(b64,'base64'));
   stats.push(...result.stats);console.log(kind,outcome,mode,result.stats.length);
  }
 }
 assert.deepEqual(errors,[]);
 await writeFile(dir+'/run.json',JSON.stringify({identity,verb,browser:browser.version(),scope:'Fitted-pair isolated browser evidence; timing-v3 native commands, real shipping models. Not human/device or whole-arena acceptance.',stats,receipts},null,2)+'\n');
}finally{await browser?.close();await server.close()}
