import {readFile} from "node:fs/promises";
import {expect,test} from "@playwright/test";

test("native Web Audio distinguishes room and impact, and cancels a scheduled cue on mute",async({page})=>{
  await page.goto("about:blank");
  const source=await readFile(new URL("../../src/sound.js",import.meta.url),"utf8");
  const result=await page.evaluate(async code=>{
    const url=URL.createObjectURL(new Blob([code],{type:"application/javascript"}));
    try {
      const {soundEvents,muteEffects}=await import(url);
      async function render(kind,venue,muted=false){
        const ctx=new OfflineAudioContext(2,48000,48000);
        const strike=kind==="guard"||kind==="clean";
        const event={type:strike?"kick":kind,n:9,deck:[3,0,1.3],impulse:1,zone:"body",outcome:kind==="dive-miss"?"miss":kind==="guard"?"block":"hit"};
        soundEvents(ctx,[event],.15,venue);
        if(muted)muteEffects(ctx);
        const b=await ctx.startRendering();
        let peak=0,tail=0;
        for(let channel=0;channel<2;channel++){
          const data=b.getChannelData(channel);
          for(let i=0;i<data.length;i++){
            peak=Math.max(peak,Math.abs(data[i]));
            if(i>=19200)tail+=data[i]**2;
          }
        }
        return {peak,tail};
      }
      return {
        dome:await render("dive-hit","dome"),yard:await render("dive-hit","yard"),
        hit:await render("dive-hit","backstage"),miss:await render("dive-miss","backstage"),
        guard:await render("guard","dome"),clean:await render("clean","dome"),
        reversal:await render("reversal","dome"),
        mute:await render("dive-hit","backstage",true),
      };
    }finally{URL.revokeObjectURL(url);}
  },source);
  expect(result.dome.tail).toBeGreaterThan(result.yard.tail);
  expect(result.hit.peak).toBeGreaterThan(result.miss.peak);
  expect(result.clean.peak).toBeGreaterThan(result.guard.peak);
  expect(result.reversal.peak).toBeGreaterThan(0);
  expect(result.reversal.peak).toBeLessThan(result.hit.peak);
  expect(result.mute).toEqual({peak:0,tail:0});
});
