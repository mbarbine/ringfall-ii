import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/first-bell.spec.js
import {test, expect} from "@playwright/test";

// Pin the booking draw only. The real CPU can interrupt a kick before
// contact. Test that branch separately from a successful hit.
function pinBooking(seed) {
  const random=crypto.getRandomValues.bind(crypto);
  crypto.getRandomValues=values=>{
    if(!(values instanceof Uint32Array) || values.length!==1)return random(values);
    delete crypto.getRandomValues;
    values[0]=seed;
    return values;
  };
}
async function setBookingSeed(page,seed) {
  await page.evaluate(pinBooking,seed);
}

for(const [device,seed] of [["keyboard",1],["touch",1],["touch",133]]) {
  test("one "+device+" Kick through the entrance "+(seed===1?"connects":"reports the CPU interruption"),async({browser,baseURL})=>{
    const context=await browser.newContext({baseURL,hasTouch:device==="touch",isMobile:device==="touch",
      viewport:device==="touch"?{width:390,height:844}:{width:960,height:540}});
    try {
      const page=await context.newPage();
      const interruption=seed!==1;
      if(interruption){
        // Quick Match opens in space. Use the close pocket challenge
        // with the default King and Queen for a real interrupted wind-up.
        await page.addInitScript(pinBooking,seed);
        await page.addInitScript(()=>localStorage.setItem("ringfall2.settings",JSON.stringify({
          graphics:"performance",entrances:true,stats:true
        })));
        await page.goto("/?quick=pocket");
      }else{
        await page.goto("/?stats=1");
        // Opening Controls releases the previous lease even from the desk.
        await page.locator("#controls").click();
        await page.locator("#graphics").selectOption("performance");
        await page.locator("#entrances").check();
        await page.locator("#frame-stats").check();
        await page.locator("#close-help").click();
        await openDeskSection(page,"custom-match");
        await page.locator("#player").selectOption("chad");
        await page.locator("#opponent").selectOption("dale");
        await setBookingSeed(page,seed);
        await page.locator("#quick").click();
      }
      await expect(page.locator("#intro")).toBeVisible({timeout:60000});
      // The cue only lasts through hit stun. Observe from before the tap
      // so the round trip to the frame-time readout cannot miss it.
      if(interruption)await page.evaluate(()=>{
        const coach=document.querySelector("#coach");
        window.cues=[];
        new MutationObserver(()=>{
          if(window.cues.at(-1)!==coach.textContent)window.cues.push(coach.textContent);
        }).observe(coach,{childList:true,subtree:true,characterData:true});
      });
      if(device==="touch")await page.locator('.buttons [data-control="kick"]').tap();
      else await page.keyboard.press("k");
      await expect(page.locator("#intro")).toBeHidden();
      if(interruption){
        // An interrupted wind-up can finish before the first rendered strike.
        await expect.poll(()=>page.evaluate(()=>window.cues.join(" / ")),{timeout:12000}).toContain("Kick interrupted");
        await expect(page.locator(".fighter-stats").first()).not.toContainText("100 HP");
      }else{
        await expect(page.locator("#frame-readout")).toContainText("Press to pose",{timeout:60000});
        await expect(page.locator(".fighter-stats").nth(1)).not.toContainText("100 HP",{timeout:30000});
      }
    } finally {await context.close();}
  });
}

test("Quick match starts the clock and accepts real first inputs",async({page})=>{
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",e=>{
    if(e.type()==="error" && /shader|WebGLProgram/.test(e.text()))errors.push(e.text());
  });
  await page.goto("/?stats=1");
  await page.locator("#controls").click();
  await page.locator("#graphics").selectOption("performance");
  await page.locator("#frame-stats").check();
  await page.locator("#close-help").click();
  await openDeskSection(page,"custom-match");
  await page.locator("#player").selectOption("chad");
  await page.locator("#opponent").selectOption("dale");
  await setBookingSeed(page,1);
  await page.locator("#quick").click();
  await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
  await expect(page.locator("#pace")).toHaveText("1×");
  await expect(page.locator("#clock")).not.toHaveText("5:00",{timeout:18000});
  for(let i=0;i<12;i++){
    await page.keyboard.press(i%2?"j":"k");
    await page.waitForTimeout(320);
  }
  await expect(page.locator("#frame-readout")).toContainText("Press to pose",{timeout:65000});
  expect(errors).toEqual([]);
});

for(const [id,keys] of [["skycatch",["Space","KeyL"]],["thunder",["KeyJ","KeyJ","KeyK","KeyJ"]]]) {
  test("primary buttons complete "+id+" without a simulated state override",async({page})=>{
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto("/?mode=training&drill="+id);
    await page.locator("#controls").click();
    await page.locator("#graphics").selectOption("performance");
    await page.locator("#close-help").click();
    await expect(page.locator("#drill")).toHaveValue(id);
    await openDeskSection(page,"custom-match");
    await page.locator("#start").click();
    await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
    // Exercise several independent button edges arriving in a single paint.
    await page.evaluate(({id,keys})=>{
      const send=(type,code)=>window.dispatchEvent(new KeyboardEvent(type,{code}));
      for(const [i,code] of keys.entries()){
        const mount=id==="thunder" && !i;
        if(mount)send("keydown","KeyI");
        send("keydown",code);
        send("keyup",code);
        if(mount)send("keyup","KeyI");
      }
    },{id,keys});
    await expect(page.locator("#overlay-title")).toHaveText("Drill complete",{timeout:60000});
    expect(errors).toEqual([]);
  });
}

for(const device of ["keyboard","button"]) {
  test("ten independent "+device+" taps produce ten guarded kicks",async({page})=>{
    await page.goto("/?mode=training&drill=ten");
    await page.locator("#controls").click();
    await page.locator("#graphics").selectOption("performance");
    await page.locator("#close-help").click();
    await openDeskSection(page,"custom-match");
    await page.locator("#start").click();
    await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
    const kick=page.locator('[data-control="kick"]');
    const rect=await kick.boundingBox();
    for(let i=0;i<10;i++){
      if(device==="keyboard")await page.keyboard.press("k");
      else await page.mouse.click(rect.x+rect.width/2,rect.y+rect.height/2);
    }
    await expect(page.locator("#overlay-title")).toHaveText("Drill complete",{timeout:100000});
  });
}
test("the dedicated Headbutt button lands from the Hardline opening",async({page})=>{
  await page.goto("/?mode=training&drill=hardline");
  await page.locator("#controls").click();
  await page.locator("#graphics").selectOption("performance");
  await page.locator("#close-help").click();
  await openDeskSection(page,"custom-match");
  await page.locator("#start").click();
  await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
  await page.locator("#hardline").click();
  await expect(page.locator("#overlay-title")).toHaveText("Drill complete",{timeout:40000});
});

test("Rush opens with two charged wrestlers and the running controls",async({page})=>{
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",e=>{if(e.type()==="error" && /shader|WebGLProgram/.test(e.text()))errors.push(e.text());});
  await page.goto("/?quick=rush&cam=live");
  await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
  await expect(page.locator("#coach")).toContainText("Both specials ready",{timeout:30000});
  for(const i of [0,1])await expect(page.locator(".fighter-stats").nth(i)).toContainText("75 HYPE");
  await expect(page.getByRole("button",{name:"U Fly"})).toBeVisible();
  expect(errors).toEqual([]);
});

test("Rush lets a player finish the advertised running jump from the bell",async({page})=>{
  await page.goto("/?quick=rush&cam=live");
  await expect(page.locator("#coach")).toContainText("Both specials ready",{timeout:60000});
  // React to the visible move names. No wall-clock delays or simulation edits.
  await page.evaluate(()=>{
    const fly=document.querySelector('[data-control="fly"]');
    const tap=code=>{
      for(const type of ["keydown","keyup"])window.dispatchEvent(new KeyboardEvent(type,{code}));
    };
    let jumped=false;
    const observer=new MutationObserver(()=>{
      if(!jumped && fly.textContent.includes("Fault Line")){
        jumped=true;
        tap("Space");
      }else if(jumped && fly.textContent.includes("Summit Breaker")){
        observer.disconnect();
        tap("KeyU");
      }
    });
    observer.observe(fly,{childList:true,characterData:true,subtree:true});
  });
  await page.keyboard.down("Shift");
  await page.keyboard.down("d");
  const stats=page.locator(".fighter-stats");
  await expect(stats.first()).toContainText(/\b0 HYPE/,{timeout:45000});
  await page.keyboard.up("d");
  await page.keyboard.up("Shift");
  await expect(stats.nth(1)).not.toContainText("100 HP",{timeout:45000});
  await expect(page.locator(".live-score [data-stat=hits] strong").first()).toHaveText("1");
});

test("after a portrait to landscape turn one touch Kick scores the leg in Change Levels",async({browser,baseURL})=>{
  const context=await browser.newContext({baseURL,hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
  try{
    const page=await context.newPage();
    await page.goto("/?wild=levels&cam=live");
    await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
    const kick=page.locator(".buttons [data-control=kick]");
    await expect(kick).toHaveText("Low kick");
    await page.setViewportSize({width:844,height:390});
    const direct=page.locator("#rough button, #hardline");
    await expect(direct).toHaveCount(6);
    const clear=await direct.evaluateAll(buttons=>buttons.every(button=>{
      const r=button.getBoundingClientRect();
      const target=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
      return (r.right<=innerWidth*.34 || r.left>=innerWidth*.66) &&
        r.width>=44 && r.height>=44 && target?.closest("button")===button;
    }));
    expect(clear).toBe(true);
    await kick.tap();
    await expect(page.locator("#home-points")).toHaveText("1",{timeout:40000});
    await expect(page.locator("#race-call")).toContainText("Need head + body",{timeout:15000});
  }finally{await context.close();}
});
