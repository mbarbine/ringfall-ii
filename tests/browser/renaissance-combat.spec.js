// Read the public game after its normal rAF submission, without replacing
// Arena, timers, RAF, simulation state, or the delivered input events.
import {test,expect} from "@playwright/test";
import {readSourceIdentity} from "./source-identity.mjs";
import {openDeskSection} from "./desk-navigation.mjs";

test.use({trace:{mode:"retain-on-failure",screenshots:false,snapshots:false}});
const review=page=>page.evaluate(()=>({
  trace:window.frwfCombatTrace(),
  audit:window.frwfVisualAudit(),
  gameplay:window.frwfGameplayEvidence("poll")
}));
const wait={timeout:20000,intervals:[32,64,120,240]};
async function observe(page){
  await page.evaluate(()=>{
    const canvas=document.getElementById("arena"),frames=new Map(),presses=[];
    const gl=canvas.getContext("webgl2");
    const ext=gl.getExtension("WEBGL_debug_renderer_info");
    const renderer=gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER);
    function press(event){
      const button=event.target.closest?.("[data-control]")?.dataset.control;
      const act=button??({KeyK:"kick",KeyJ:"punch"})[event.code];
      if(act==="kick"||act==="punch")presses.push({act,at:event.timeStamp,trusted:event.isTrusted,
        device:event.pointerType??"keyboard",repeat:!!event.repeat});
    }
    window.addEventListener("keydown",press,true);window.addEventListener("pointerdown",press,true);
    let callback;
    function sample(){
      callback=requestAnimationFrame(sample);
      const row=window.frwfCombatTrace().rows.at(-1);
      if(!row?.presentation||frames.size>=22)return;
      const result=row.results[0],phase=result?.pose?"contact":"entry";
      const id=row.pressId+"-"+phase;
      if(frames.has(id))return;
      const last=window.frwfGameplayEvidence(true).lastFrame,p=last?.players[0];
      if(!p||p.instance!==row.start.instance||p.move!==row.start.move||p.mode!=="attack"||
         (phase==="contact"?last.poseTick!==result.pose.tick:p.age<1))return;
      // Retain a bounded, aspect-correct copy before WebGL clears its
      // drawing buffer. Encode after the exercise, off the play path.
      const copy=document.createElement("canvas"),scale=Math.min(1,640/Math.max(canvas.width,canvas.height));
      copy.width=Math.round(canvas.width*scale);copy.height=Math.round(canvas.height*scale);
      copy.getContext("2d").drawImage(canvas,0,0,copy.width,copy.height);
      frames.set(id,{copy,id,pressId:row.pressId,phase,instance:p.instance,move:p.move,age:p.age,
        poseTick:last.poseTick,authorityTick:last.tick,width:copy.width,height:copy.height});
    }
    callback=requestAnimationFrame(sample);
    window.finishCombatFrames=()=>{
      cancelAnimationFrame(callback);
      window.removeEventListener("keydown",press,true);window.removeEventListener("pointerdown",press,true);
      delete window.finishCombatFrames;
      return {presses,renderer,frames:[...frames.values()].map(({copy,...row})=>({
        ...row,png:copy.toDataURL("image/png").split(",")[1]
      }))};
    };
  });
}

for(const touch of [false,true])test.describe(touch?"phone emulation":"desktop keyboard",()=>{
  test.use({viewport:touch?{width:390,height:844}:{width:960,height:540},
    deviceScaleFactor:1,hasTouch:touch,isMobile:touch,reducedMotion:"no-preference"});
  test("Holly Claw first Kick and ten eligible Punches each reach a submitted contact and recovery",async({page},info)=>{
    test.setTimeout(300000);
    const errors=[],browser=page.context().browser().version(),source=readSourceIdentity();
    page.on("pageerror",error=>errors.push(error.message));
    page.on("crash",()=>errors.push("Page crashed"));
    await page.goto("/?mode=training&drill=alternate&combatTrace=1&gameplayEvidence=1");
    await openDeskSection(page);
    await page.locator("#player").selectOption("holly_claw");
    await page.locator("#opponent").selectOption("dale");
    await page.locator("#venue").selectOption("dome");
    await page.locator("#controls").click();
    await page.locator("#graphics").selectOption("performance");
    await page.locator("#entrances").uncheck();
    await page.locator("#motion-reduced").uncheck();
    await page.locator("#close-help").click();
    const sound=page.locator("#audio");
    if(await sound.getAttribute("aria-pressed")!=="true")await sound.click();
    await page.locator("#start").click();
    await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
    await expect.poll(async()=>(await review(page)).gameplay.totalFrames,wait).toBeGreaterThan(0);
    await observe(page);
    let exported;
    try{
      const instances=new Set();
      for(let i=0;i<=10;i++){
        const act=i?"punch":"kick";
        await expect.poll(async()=>{
          const {latest}=await page.evaluate(()=>window.frwfGameplayEvidence(true));
          if(!latest||latest.phase!=="live"||!latest.players.every(p=>p.mode==="ready"))return false;
          const [a,b]=latest.players;
          return a.id==="holly_claw"&&b.id==="dale"&&Math.hypot(a.x-b.x,a.z-b.z)<=1.13;
        },wait).toBe(true);
        if(touch)await page.locator('[data-control="'+act+'"]').tap();
        else await page.keyboard.press(i?"j":"k");
        await expect.poll(async()=>page.evaluate(index=>window.frwfCombatTrace().rows[index]?.end?.mode,i),wait).toBe("ready");
        const {trace,audit,gameplay}=await review(page);
        expect(trace.rows).toHaveLength(i+1);expect(trace.invalid).toBe(0);
        expect(audit.invalid).toBe(0);expect(gameplay.invalid).toBe(0);
        const row=trace.rows[i],r=row.results[0],fitted=audit.rows.find(r=>r.pressId===row.pressId);
        expect(row.input).toMatchObject({act,device:touch?"touch":"keyboard",status:"dispatched"});
        expect(row.decision.status).toBe("started");
        expect(row.start.instance).toBe(fitted.actionInstance);
        expect(row.start.target).toBe(1);
        expect(row.start.move).toBe(fitted.move);
        expect(instances.has(row.start.instance)).toBe(false);instances.add(row.start.instance);
        expect(row.presentation.frames).toBeGreaterThanOrEqual(2);
        expect(row.presentation.motionM).toBeGreaterThan(.02);
        expect(row.presentation.firstMotion).toBeDefined();
        expect(row.results).toHaveLength(1);expect(r.outcome).toBe("hit");
        expect(gameplay.events.find(e=>e.n===r.n)).toMatchObject({
          attacker:0,defender:1,t:r.tick,outcome:r.outcome,move:row.start.move
        });
        expect(row.window.tick).toBeLessThanOrEqual(r.tick);
        expect(r.pose.tick).toBe(r.tick);expect(r.pose.geometry.jointGapM).toBeLessThan(.4);
        expect(r.reaction.reacted).toBe(true);expect(r.loss).toBeGreaterThan(0);
        expect(Math.abs(r.hpLoss+(r.restoredHp??0)-r.loss)).toBeLessThan(.011);
        expect(r.hud).toMatchObject({outcome:"hit",visible:true});
        if(i===0){
          expect(r.audio?.voices).toBeGreaterThan(0);
          await page.locator("#live-audio").click();
          await expect(page.locator("#live-audio")).toHaveAttribute("aria-pressed","false");
        }else expect(r.audio).toBeNull();
        expect(row.recovery.tick).toBeGreaterThan(r.tick);
        expect(row.end.tick).toBeGreaterThan(row.recovery.tick);
        expect(gameplay.faults).toEqual([]);expect(errors).toEqual([]);
      }
    }finally{
      exported=await page.evaluate(()=>window.finishCombatFrames()).catch(()=>null);
      if(exported)for(const frame of exported.frames){
        const body=Buffer.from(frame.png,"base64");
        delete frame.png;frame.bytes=body.length;
        await info.attach("press-"+frame.id,{body,contentType:"image/png"});
      }
      const result=await review(page).catch(()=>null);
      await info.attach("combat-lifecycle",{body:JSON.stringify({source,browser,touch,errors,...exported,...result,
        scope:"Training, performance graphics. Canvas before composition. Readback changes timing. Scheduled voices do not attest physical audio."},null,2),
        contentType:"application/json"});
    }
    expect(exported.presses).toHaveLength(11);
    expect(exported.presses.every(p=>p.trusted&&!p.repeat)).toBe(true);
    expect(exported.frames).toHaveLength(22);
    for(let i=0;i<11;i++){
      const [entry,contact]=exported.frames.slice(i*2,i*2+2);
      expect(entry.phase).toBe("entry");expect(contact.phase).toBe("contact");
      expect(entry.instance).toBe(contact.instance);expect(entry.pressId).toBe(contact.pressId);
      expect(entry.poseTick).toBeLessThan(contact.poseTick);
      expect(Math.min(entry.bytes,contact.bytes)).toBeGreaterThan(5000);
    }
  });
});
