import {openDeskSection} from "./desk-navigation.mjs";
import {test,expect} from "@playwright/test";

test.use({viewport:{width:844,height:390},isMobile:true,hasTouch:true});

test("interrupted mobile modifier releases clear the controls without swallowing the other thumb",async({page})=>{
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto("/");
  await page.locator("#controls").click();
  await page.locator("#graphics").selectOption("performance");
  await page.locator("#close-help").click();
  await openDeskSection(page,"practice");
  await page.getByRole("button",{name:"Learn your first exchange"}).click();
  await expect(page.locator("#gym-line")).toContainText("Move with the stick",{timeout:60000});
  await page.locator("#more-moves").tap();
  await expect(page.locator('[data-control="run"]')).toBeVisible();
  await expect(page.locator('[data-control="guard"]')).toBeVisible();
  const result=await page.evaluate(()=>{
    const run=document.querySelector('[data-control="run"]');
    const guard=document.querySelector('[data-control="guard"]');
    const canvas=document.querySelector("canvas");
    const fire=(el,type,id)=>el.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,
      pointerId:id,pointerType:"touch",button:0,buttons:type==="pointerdown"?1:0}));
    const held=button=>button.classList.contains("held");
    // A retired pointer will send no future release. A live contact that
    // lost the ability to capture can still be cancelled on the canvas.
    let failure="NotFoundError";
    for(const button of [run,guard])button.setPointerCapture=()=>{throw new DOMException("Interrupted",failure);};
    fire(run,"pointerdown",68);
    fire(guard,"pointerdown",69);
    const retired=[held(run),held(guard)];
    failure="InvalidStateError";
    fire(run,"pointerdown",71);
    fire(guard,"pointerdown",72);
    const both=[held(run),held(guard)];
    fire(canvas,"pointercancel",72);
    const afterCancel=[held(run),held(guard)];
    fire(canvas,"pointerup",71);
    for(const button of [run,guard])delete button.setPointerCapture;
    return {retired,both,afterCancel,afterRelease:[held(run),held(guard)]};
  });
  expect(result).toEqual({retired:[false,false],both:[true,true],afterCancel:[true,false],afterRelease:[false,false]});
  expect(errors).toEqual([]);
});
