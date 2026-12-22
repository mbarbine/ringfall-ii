// tools/capture-guard.mjs
// Browser input and frame-by-frame paired WebGL evidence from the same takes.
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {createServer} from "vite";
import {chromium} from "@playwright/test";
import {guardCases} from "./guard-take.mjs";
import {readSourceIdentity} from "../tests/browser/source-identity.mjs";

const dir=resolve(process.argv[2]??"test-results/guard");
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
  await page.route("**/guard.capture.html",route=>route.fulfill({contentType:"text/html",body:
    '<!doctype html><div id="game"><div id="stick" style="width:120px;height:120px;touch-action:none;margin-bottom:48px"></div>'+
    '<button style="width:90px;height:64px;touch-action:none" data-control="guard">Guard</button><button id="more-moves">More</button><div id="moves-tray" hidden></div></div>'}));
  await page.goto(server.resolvedUrls.local[0]+"guard.capture.html");
  await page.evaluate(async()=>{
    const T=await import("/node_modules/three/build/three.module.js");
    const {loadActor}=await import("/src/actors.js");
    const {poseCard}=await import("/src/ensemble.js");
    const {Input}=await import("/src/input.js");
    const {setupGuardTake}=await import("/tools/guard-take.mjs");
    const {ImpactFX}=await import("/src/ringside.js");
    const {defenseBadge}=await import("/src/guard-response.js");
    const {meshPolicy}=await import("/src/support-map.js");
    const {equipmentPolicy}=await import("/src/held-combat.js");
    const input=new Input(()=>true);
    // Exercise the actual RB polling path without requiring physical hardware.
    Object.defineProperty(navigator,"getGamepads",{value:()=>window.pad?[window.pad]:[]});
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
    let take;
    window.prepare=(row,seat)=>{
      input.clear();
      take=setupGuardTake(row,{seat});
      while(take.m.tick<take.impact-(row[1]==="redirect"?8:5))take.advance({});
    };
    window.execute=()=>{
      const {advance,b,m,impact,status}=take;
      const first=input.sample(b,m.version);
      advance(first);
      while(m.tick<impact)advance(input.sample(b,m.version));
      return {first,status:status(),outcome:m.events.at(-1)?.outcome};
    };
    const fx=new ImpactFX(scene);
    window.film=async({row,seat,reverse,mode,quick,contrast})=>{
      const {m,a,b,advance,respond,impact,status}=setupGuardTake(row,{seat,
        range:contrast==="short"?1.85:1,
        options:contrast?{equipmentPolicy,traversal:meshPolicy}:{}
      });
      if(a.action!==row[0])throw Error("Unexpected move "+a.action);
      const actors=await Promise.all(m.players.map(p=>loadActor(p.id)));
      for(const actor of actors)actor.lightRig=mode==="light";
      scene.add(...actors.map(a=>a.root));
      const sign=reverse?-1:1;
      camera.position.set(.5-sign*.82,1.52,sign*4.32);
      camera.lookAt(.5,.965,0);
      key.position.set(-2,4,sign*3);rim.position.set(2,3,-sign*3);
      const frames=[];
      let result;
      try{
        while(m.tick<=impact+24){
          const t=m.tick-impact,before=JSON.stringify(m);
          poseCard(actors,m,true,mode==="reduced");
          if(contrast)fx.draw(m,actors,true,true,mode==="light");
          if(JSON.stringify(m)!==before)throw Error("Pose mutated authority");
          if(t===0)result={move:a.action,status:contrast?defenseBadge(m,b):status(),event:m.events.at(-1),lane:actors[b.slot].guardRead?.lane};
          if(!quick || [-5,0,3,10,20].includes(t)){
            renderer.render(scene,camera);
            if(renderer.getContext().getError()!==0 || renderer.info.render.triangles<5000)throw Error("Bad WebGL draw");
            frames.push({t,image:renderer.domElement.toDataURL("image/webp",.91)});
          }
          if(contrast==="break"&&t===-1)b.stamina=5;
          if(contrast)advance({guard:contrast!=="hit"});
          else respond();
        }
        if(contrast)result={...result,resolved:m.events.filter(e=>e.outcome)};
        return {row,seat,reverse,mode,impact,result,frames};
      }finally{
        for(const actor of actors){scene.remove(actor.root);actor.release()}
      }
    };
  });
  const expected={parry:"Timed block",duck:"Ducking",slip:"Slipping",check:"Shin check",redirect:"Redirect"};
  const inputs=[];
  const touch=await page.context().newCDPSession(page);
  const stick=await page.locator("#stick").boundingBox();
  const guard=await page.getByRole("button",{name:"Guard"}).boundingBox();
  for(const seat of [0,1])for(const device of ["keyboard","touch","virtual-pad"]){
    for(const row of guardCases.filter(r=>r[1]!=="cover")){
      const kind=row[1],direction=kind==="slip" || kind==="redirect"?"KeyS":kind==="parry"?null:"KeyD";
      await page.evaluate(([row,seat])=>window.prepare(row,seat),[row,seat]);
      if(device==="keyboard"){
        if(direction)await page.keyboard.down(direction);
        await page.keyboard.press("KeyI");
      }else if(device==="touch"){
        const points=[];
        if(direction){
          points.push({id:0,x:stick.x+60,y:stick.y+60});
          await touch.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:points});
          if(direction==="KeyD")points[0].x+=57;
          else points[0].y+=57;
          await touch.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:points});
        }
        points.push({id:1,x:guard.x+guard.width/2,y:guard.y+guard.height/2});
        await touch.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:points});
      }else{
        await page.evaluate(key=>{
          window.pad={axes:[Number(key==="KeyD"),Number(key==="KeyS")],
            buttons:Array.from({length:16},(_,i)=>({pressed:i===5}))};
        },direction);
      }
      const actual=await page.evaluate(()=>window.execute());
      if(direction && device==="keyboard")await page.keyboard.up(direction);
      if(device==="touch")await touch.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      if(device==="virtual-pad")await page.evaluate(()=>{window.pad=null});
      assert.equal(actual.status,expected[kind],JSON.stringify({row,device,seat,actual}));
      inputs.push({device,seat,row,...actual});
    }
  }
  console.log(inputs.length,"Guard input cases passed");
  const summary=[];
  if(process.env.FRWF_COMPARE){
    for(const contrast of ["hit","block","break","short"]){
      const row=["left_hook",contrast==="hit"?"open":"cover","punch",-1];
      const shot=await page.evaluate(opts=>window.film(opts),{row,contrast,seat:0,mode:"full",quick:true});
      const {resolved,status}=shot.result;
      assert.equal(resolved.length,1,contrast);
      assert.equal(resolved[0].outcome,contrast==="break"?"block":contrast);
      if(contrast==="break")assert.equal(status,"Guard broken");
      await writeFile(resolve(dir,contrast+".json"),JSON.stringify(shot));
      console.log(contrast,resolved[0].move,status);
    }
  }
  for(const [i,row] of guardCases.entries()){
    if(process.env.FRWF_INPUT_ONLY||process.env.FRWF_COMPARE)break;
    if(process.env.FRWF_GUARD_CASES && !process.env.FRWF_GUARD_CASES.split(",").includes(String(i)))continue;
    const mode=process.env.FRWF_RIG??"full",seat=i%2,reverse=process.env.FRWF_REVERSE==="1";
    assert.ok(["full","light","reduced"].includes(mode));
    const shot=await page.evaluate(opts=>window.film(opts),{row,seat,reverse,mode,quick:!!process.env.FRWF_QUICK});
    assert.equal(shot.result.event.t,shot.impact);
    assert.equal(shot.result.event.move,row[0]);
    assert.equal(shot.result.event.outcome,["slip","duck"].includes(row[1])?"evade":"block");
    if(expected[row[1]])assert.equal(shot.result.status,expected[row[1]]);
    const {frames,...meta}=shot;
    console.log(i,row[0],row[1],meta.result.lane,frames.length);
    await writeFile(resolve(dir,i+".json"),JSON.stringify(shot));
    summary.push(meta);
  }
  assert.deepEqual(errors,[]);
  await writeFile(resolve(dir,"summary.json"),JSON.stringify({identity:readSourceIdentity(),summary,inputs},null,2));
}finally{await browser?.close();await server.close()}
