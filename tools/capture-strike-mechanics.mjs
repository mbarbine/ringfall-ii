// tools/capture-strike-mechanics.mjs
// Browser input and frame-by-frame paired WebGL evidence from the same takes.
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {createServer} from "vite";
import {chromium} from "@playwright/test";
const dir=resolve(process.argv[2]??"test-results/strike-mechanics");
await mkdir(dir,{recursive:true});
const server=await createServer({cacheDir:resolve(dir,".vite"),optimizeDeps:{noDiscovery:true,include:[]},
  server:{host:"127.0.0.1",port:0},logLevel:"error"});
let browser;
try{
  await server.listen();
  browser=await chromium.launch({executablePath:process.env.FRWF_CHROMIUM||undefined,
    args:["--enable-unsafe-swiftshader","--use-angle=swiftshader","--disable-dev-shm-usage"]});
  const page=await browser.newPage({hasTouch:true}),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",msg=>{if(msg.type()==="error")errors.push(msg.text())});
  await page.route("**/strike.capture.html",route=>route.fulfill({contentType:"text/html",body:
    '<!doctype html><div id="game"><div id="stick" style="width:120px;height:120px;touch-action:none;margin-bottom:48px"></div>'+
    '<button style="width:90px;height:64px;touch-action:none" data-control="guard">Guard</button><button id="more-moves">More</button><div id="moves-tray" hidden></div></div>'}));
  await page.goto(server.resolvedUrls.local[0]+"strike.capture.html");
  await page.evaluate(async()=>{
    const T=await import("/node_modules/three/build/three.module.js");
    const {loadActor}=await import("/src/actors.js");
    const {poseCard}=await import("/src/ensemble.js");
    const {Input}=await import("/src/input.js");
    const {createMatch,step}=await import('/src/simulation.js');
    const {localCombatCommand}=await import('/src/local-combat-context.js');
    const {venues}=await import('/src/league.js');
    const input=new Input(()=>true);
    const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
    renderer.setSize(640,448);
    renderer.toneMapping=T.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.07;
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,640/448,.05,30);
    scene.background=new T.Color(0x172230);
    const key=new T.DirectionalLight(0xffe1cf,3),rim=new T.DirectionalLight(0x8dcaff,3.1);
    scene.add(key,rim,new T.HemisphereLight(0xfff1df,0x485666,1.38));
    const floor=new T.Mesh(new T.PlaneGeometry(40,40),new T.MeshStandardMaterial({color:0x344050,roughness:1}));
    floor.rotation.x=-Math.PI/2;floor.position.y=-.004;scene.add(floor);
    const grid=new T.GridHelper(18,36,0x64778b,0x445060);
    scene.add(grid);
    window.prepare=({pair,range})=>{
      input.clear();
      const m=createMatch({mode:'singles',ids:pair,venue:'dome',seed:17,directRoutes:'ring-v2',ringside:'ringside-v1'});
      const [a,b]=m.players;
      Object.assign(a,{x:-range/2,z:0,angle:Math.PI/2,stamina:100});
      Object.assign(b,{x:range/2,z:0,angle:-Math.PI/2,stamina:100});
      window.take={m,a,b};
    };
    window.film=async({pair,id,end,back})=>{
      const {m,a,b}=window.take;
      const actors=await Promise.all(pair.map(p=>loadActor(p)));
      scene.add(...actors.map(a=>a.root));
      const sign=back?-1:1,frames=[];
      let move,contact,anchor;
      try{
        for(let tick=-12;tick<=end;tick++){
          const edge=tick===0?localCombatCommand(m,a,b,input.sample(a,m.version),venues.dome):{};
          step(m,[edge,{}]);
          const state=JSON.stringify(m);
          poseCard(actors,m,true,false);
          if(JSON.stringify(m)!==state)throw Error("Pose overwrote simulation");
          if(tick===0)move=a.action;
          if(tick<0)continue;
          if(contact==null && m.events.some(e=>e.t===m.tick && e.outcome==='hit'))contact=tick;
          if(tick%2 && tick!==contact)continue;
          anchor??={x:(a.x+b.x)*.5,z:(a.z+b.z)*.5};
          camera.position.set(anchor.x+1.65*sign,1.74,anchor.z+4.8*sign);
          camera.lookAt(anchor.x,1.04,anchor.z);
          key.position.set(-2,4,sign*3);
          rim.position.set(3,3,-sign*3);
          renderer.render(scene,camera);
          if(renderer.getContext().getError()!==0 || renderer.info.render.triangles<5000)throw Error("Bad WebGL draw");
          frames.push({tick,image:renderer.domElement.toDataURL("image/webp",.88)});
        }
        if(m.events.filter(e=>e.move===move && e.outcome).length!==1 || contact==null)throw Error(id+' expected one hit');
        return {id,pair,move,contact,frames};
      }finally{
        for(const actor of actors){scene.remove(actor.root);actor.release()}
      }
    };
  });
  const rows=[
    ['high','W','K',38,1.38,'rio_roundhouse'],
    ['front','I','K',35,.98,'front_kick'],
    ['jab','','J',28,1.26,'jab'],
    ['hook','A','J',28,1,'left_hook'],
    ['heavy','DS','J',26,1,'heavy'],
    ['close','','H',35,.64,'headbutt'],
    ['step','','H',35,.92,'headbutt'],
    ['drive','','H',35,1.14,'headbutt'],
    ['other','','H',35,.96,'headbutt',['chelsea','atlas']],
    ['tall','','H',32,.92,'headbutt',['atlas','chelsea']]
  ];
  const filter=process.argv[3]?.split(',');
  if(filter)for(const id of filter)assert.ok(rows.some(r=>r[0]===id),'unknown sequence '+id);
  for(const [id,keys,act,end,range,expected,pair=['chad','dale']] of rows){
    if(filter && !filter.includes(id))continue;
    const row={id,keys,act,end,range,pair,back:process.env.FRWF_REVERSE==='1'};
    await page.evaluate(row=>prepare(row),row);
    for(const k of keys)await page.keyboard.down('Key'+k);
    await page.keyboard.press('Key'+act);
    const data=await page.evaluate(row=>film(row),row);
    for(const k of keys)await page.keyboard.up('Key'+k);
    assert.equal(data.move,expected,id);
    console.log(id,data.move,data.contact,data.frames.length);
    await writeFile(resolve(dir,id+'.json'),JSON.stringify({...row,...data}));
  }
  assert.deepEqual(errors,[]);
}finally{await browser?.close();await server.close()}
