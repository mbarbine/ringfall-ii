// tests/browser/first-bell.spec.js
import {test, expect} from "@playwright/test";

test("Quick match waits in reach and a real first key can score",async({page})=>{
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",e=>{
    if(e.type()==="error" && /shader|WebGLProgram/.test(e.text()))errors.push(e.text());
  });
  await page.goto("/");
  await page.locator("#controls").click();
  await page.locator("#graphics").selectOption("performance");
  await page.locator("#frame-stats").check();
  await page.locator("#close-help").click();
  await page.locator("#player").selectOption("chad");
  await page.locator("#opponent").selectOption("dale");
  await page.locator("#quick").click();
  await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
  await expect(page.locator("#coach")).toContainText("In reach");
  await expect(page.locator("#pace")).toHaveText("1×");
  await page.waitForTimeout(1200);
  await expect(page.locator("#clock")).toHaveText("5:00");
  const stats=page.locator(".fighter-stats");
  for(const i of [0,1])await expect(stats.nth(i)).toContainText("100 HP");
  await page.keyboard.press("j");
  await expect(stats.nth(1)).not.toContainText("100 HP",{timeout:30000});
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
  await page.locator("#start").click();
  await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
  await page.locator("#hardline").click();
  await expect(page.locator("#overlay-title")).toHaveText("Drill complete",{timeout:40000});
});
