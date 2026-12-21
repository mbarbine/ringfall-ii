// tools/capture-first-bell.mjs
// Shared controlled capture recipes preserve the historical CLI entry points.
// These pose fixtures do not qualify trusted input or real-time performance.
import {mkdir,writeFile} from "node:fs/promises";
import assert from "node:assert/strict";
import {currentRules} from "../src/league.js";

const profiles={
  "first-bell":{
    quality:"performance",angle:null,
    ticks:[1,10,17,18,29,43,56,65,73,97,111,122,142,163,180,184,187]
  },
  "ringside-review":{
    quality:"cinema",angle:"Ringside",ticks:[17,43,65,73,142,163,187]
  }
};

export function firstBellCapturePlan(profileName,argv=process.argv){
  const profile=profiles[profileName];
  assert.ok(profile,"Unknown First Bell capture profile");
  const selected=argv.find(arg=>arg.startsWith("--rules="));
  const rules=selected?Number(selected.slice(8)):currentRules;
  assert.ok([31,32,currentRules].includes(rules),"First Bell capture requires published rules31/32 or current rules");
  return {...profile,ticks:[...profile.ticks],rules,
    dest:"test-results/"+profileName+"/rules-"+rules,reel:argv.includes("--reel")};
}

export async function captureFirstBell(profileName,argv=process.argv){
  const {rules,dest,quality,angle,ticks,reel}=firstBellCapturePlan(profileName,argv);
  const [{createServer},{chromium}]=await Promise.all([import("vite"),import("@playwright/test")]);
  console.log("Controlled 30 Hz pose fixture; no trusted UI or real-time performance qualification.",{rules,dest});
  await mkdir(dest,{recursive:true});
  const server=await createServer({server:{host:"127.0.0.1",port:0},logLevel:"error"});
  let browser;
  try {
    await server.listen();
    const args=["--enable-unsafe-swiftshader","--use-angle=swiftshader"];
    if(process.env.FRWF_SOFTWARE_COMPOSITOR==="1")
      args.push("--disable-gpu-compositing","--num-raster-threads=1","--disable-dev-shm-usage",
        "--in-process-gpu","--no-zygote","--disable-gpu-shader-disk-cache");
    browser=await chromium.launch({executablePath:process.env.FRWF_CHROMIUM||undefined,args});
    const page=await browser.newPage({viewport:{width:960,height:540}}),errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.on("console",e=>{if(e.type()==="error")errors.push(e.text());});
    await page.route("**/first-bell.capture.html",route=>route.fulfill({
      contentType:"text/html",body:'<!doctype html><body style="margin:0"><canvas style="display:block;width:100vw;height:100vh"></canvas></body>'
    }));
    await page.goto(server.resolvedUrls.local[0]+"first-bell.capture.html");
    await page.evaluate(async({rules,quality,angle})=>{
      const {loadArena}=await import("/src/arena-runtime.js");
      const Arena=await loadArena(rules);
      const {createMatch,step}=await import("/src/simulation.js");
      const arena=new Arena(document.querySelector("canvas"));
      arena.configure(quality,false);
      if(angle!==null)arena.angle=angle;
      const {disciplines}=await import("/src/spotbook.js");
      const {moves}=await import("/src/league.js");
      const m=createMatch({rules,closeStart:true});
      await arena.setCard(m.options.ids,m.options.venue);
      const tap={act:"punch"};
      const commands={0:{act:"jump"},4:{act:"grapple"},73:{...tap,guard:true},74:tap,75:{act:"kick"},76:tap};
      // For review, render one frame for every two simulation ticks. The
      // lower strip sits outside the game canvas. It reads actual move IDs.
      const sheet=document.createElement("canvas");
      sheet.width=960;sheet.height=622;
      const ctx=sheet.getContext("2d");
      const takes=[
        ["Hardline headbutt","H   /   Headbutt",84,{8:{act:"headbutt"}}],
        ["Ten kicks","10 separate Kick taps",278,Object.fromEntries(Array.from({length:10},(_,i)=>[9+6*i,{act:"kick"}]))],
        ...disciplines.map((name,i)=>[name,"Punch  /  Kick  /  Punch",96,{7:tap,15:{act:"kick"},25:tap},i]),
        ["Cutter to Thunder Roll","Jump  /  Grab  /  Guard + Punch  /  Punch  /  Kick  /  Punch",214,commands]
      ];
      let cut;
      window.roll=(index,t)=>{
        const [title,buttons,end,inputs,discipline]=takes[index];
        if(!t) {
          cut=createMatch({rules,closeStart:true,discipline});
          arena.snap=true;
        }
        for(let n=0;n<2;n++)step(cut,[inputs[cut.tick]??{},{guard:index===1}]);
        arena.draw(cut,1/30);
        ctx.drawImage(document.querySelector("canvas"),0,0);
        ctx.fillStyle="#12161b";ctx.fillRect(0,540,960,82);
        ctx.fillStyle="#ff7446";ctx.fillRect(0,540,960*cut.tick/end,3);
        ctx.font="bold 24px sans-serif";ctx.textAlign="left";
        ctx.fillStyle="#fff5e5";ctx.fillText(title,22,575);
        ctx.font="16px sans-serif";ctx.fillStyle="#c5c8cb";ctx.fillText(buttons,22,602);
        ctx.textAlign="right";ctx.fillStyle="#ffad7f";ctx.font="bold 20px sans-serif";
        const last=cut.events.findLast(e=>e.outcome || e.type==="lift");
        const p=cut.players[0], hint=last?.label??moves[p.action]?.displayName??"";
        ctx.fillText(hint,936,575);
        ctx.font="bold 14px monospace";ctx.fillStyle="#e1e3e5";
        const result=index===1?"BLOCKS  "+cut.players[1].blocks+" / 10":"FRWF  /  RINGFALL II   +   RULES "+cut.version;
        ctx.fillText(result,936,601);
        return {image:sheet.toDataURL("image/jpeg",.94).split(",")[1],end:t+2===end,
          last:index===takes.length-1,title,hint,count:cut.players[1].blocks};
      };
      window.drawTo=tick=>{
        while(m.tick<tick)step(m,[commands[m.tick]??{},{}]);
        arena.draw(m,1/60);
        return m.events.map(e=>[e.t,e.label]);
      };
    },{rules,quality,angle});
    if(reel) {
      let frame=0;
      for(let i=0;;i++){
        let shot;
        for(let t=0;;t+=2) {
          shot=await page.evaluate(([i,t])=>window.roll(i,t),[i,t]);
          await writeFile(dest+"/frame-"+String(frame++).padStart(4,"0")+".jpg",Buffer.from(shot.image,"base64"));
          if(shot.end)break;
        }
        console.log(frame,shot.title,shot.hint);
        if(i===1)assert.equal(shot.count,10);
        if(shot.last){assert.equal(shot.hint,"Thunder Roll");break;}
      }
      assert.deepEqual(errors,[]);
    } else {
    let events;
    for(const tick of ticks){
      events=await page.evaluate(t=>window.drawTo(t),tick);
      if([10,17,43,65,73,111,142,163,187].includes(tick)) {
        const path=dest+"/bell-"+tick+".jpg";
        await page.screenshot({path,quality:92});
        console.log(path,events.at(-1));
      }
    }
    assert.deepEqual(events.at(-1),[184,"Thunder Roll"]);
    assert.deepEqual(errors,[]);
    }
  }finally{
    await browser?.close();
    await server.close();
  }
}
