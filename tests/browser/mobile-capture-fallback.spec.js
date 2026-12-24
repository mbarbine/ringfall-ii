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
  const result=await page.evaluate(()=>{
    const run=document.querySelector('[data-control="run"]');
    const guard=document.querySelector('[data-control="guard"]');
    const canvas=document.querySelector("canvas");
    // Deliberately deny capture and release elsewhere in the real game DOM.
    for(const button of [run,guard])button.setPointerCapture=()=>{throw new DOMException("Interrupted","NotFoundError");};
    const fire=(el,type,id)=>el.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:id,pointerType:"touch",button:0}));
    const held=button=>button.classList.contains("held");
    fire(run,"pointerdown",71);
    fire(guard,"pointerdown",72);
    const both=[held(run),held(guard)];
    fire(canvas,"pointercancel",72);
    const afterCancel=[held(run),held(guard)];
    fire(canvas,"pointerup",71);
    return {both,afterCancel,afterRelease:[held(run),held(guard)]};
  });
  expect(result).toEqual({both:[true,true],afterCancel:[true,false],afterRelease:[false,false]});
  expect(errors).toEqual([]);
});
