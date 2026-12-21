import {expect,test} from "@playwright/test";
import {build} from "vite";

// A blob URL cannot resolve the audio module's relative imports.
let source;
test.beforeAll(async()=>{
  const bundle=await build({configFile:false,logLevel:"silent",build:{
    write:false,lib:{entry:"src/sound.js",formats:["es"]}
  }});
  source=bundle[0].output.find(chunk=>chunk.isEntry).code;
});


test("native Web Audio distinguishes room and impact, and cancels a scheduled cue on mute",async({page})=>{
  await page.goto("about:blank");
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

test("native audio renders cabinet, rail, lamp and ring steps as spatially distinct prop contacts",async({page})=>{
  await page.goto("about:blank");
  const result=await page.evaluate(async code=>{
    const url=URL.createObjectURL(new Blob([code],{type:"application/javascript"}));
    try {
      const {soundEvents,muteEffects}=await import(url);
      async function crash(prop,{muted=false,x=-3,type="scenery-hit"}={}) {
        const ctx=new OfflineAudioContext(2,24000,48000);
        const event=Object.freeze({type,prop,x,t:20,n:11,impulse:1});
        soundEvents(ctx,[event],.02,"dome");
        if(muted)muteEffects(ctx);
        const buffer=await ctx.startRendering();
        let energy=0,tail=0,left=0,right=0,peak=0;
        for(let channel=0;channel<2;channel++){
          const data=buffer.getChannelData(channel);
          for(let i=0;i<data.length;i++){
            const power=data[i]**2;
            energy+=power;
            peak=Math.max(peak,Math.abs(data[i]));
            if(i>=9600)tail+=power;
            if(channel===0)left+=power;
            else right+=power;
          }
        }
        return {energy,tail,left,right,peak};
      }
      return {
        cabinet:await crash("speakerRight"),rail:await crash("rail"),
        steps:await crash("steps"),lamp:await crash("lampLeft",{type:"break",x:3}),
        muted:await crash("lampLeft",{type:"break",muted:true}),
      };
    }finally{URL.revokeObjectURL(url);}
  },source);
  expect(result.cabinet.energy).toBeGreaterThan(0);
  expect(result.cabinet.tail).toBe(0);
  expect(result.steps.tail).toBeGreaterThan(result.rail.tail);
  expect(result.steps.left).toBeGreaterThan(result.steps.right);
  expect(result.lamp.right).toBeGreaterThan(result.lamp.left);
  expect(result.muted.energy).toBe(0);
  expect(Math.max(...Object.values(result).map(x=>x.peak))).toBeLessThan(.73);
});
