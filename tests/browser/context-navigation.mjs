// tests/browser/context-navigation.mjs
// Reach a measured location with real controls; never write match state.
import {expect} from '@playwright/test';

const report=page=>page.evaluate(()=>window.frwfGameplayEvidence?.(true)??null);
const actor=r=>r.latest.players[0];
const poll={timeout:25000,intervals:[32,64,120]};

export async function settle(page){
  await expect.poll(async()=>actor(await report(page)).speed,poll).toBeLessThan(.1);
}

export async function moveAxis(page,axis,goal,tolerance){
  // Recheck after braking: crossing a coordinate alone does not prove arrival.
  for(let attempt=0;attempt<8;attempt++){
    const before=actor(await report(page))[axis];
    if(Math.abs(goal-before)<=tolerance)return;
    const sign=Math.sign(goal-before),key=axis==='x'?(sign>0?'d':'a'):(sign>0?'s':'w');
    const precise=attempt>0||Math.abs(goal-before)<1.25;
    if(precise){
      const bounds=await page.locator('#stick').boundingBox();
      expect(bounds).not.toBe(null);
      const magnitude=Math.min(.18,Math.max(.06,tolerance*.45));
      const radiusFraction=.14+.65*magnitude;
      await page.mouse.move(bounds.x+bounds.width/2+(axis==='x'?sign*bounds.width/2*radiusFraction:0),
        bounds.y+bounds.height/2+(axis==='z'?sign*bounds.height/2*radiusFraction:0));
      await page.mouse.down();
    }else await page.keyboard.down(key);
    try{
      await expect.poll(async()=>sign*(goal-actor(await report(page))[axis]),
        {...poll,timeout:35000,message:'Walking '+axis+' toward '+goal}).toBeLessThan(tolerance);
    }finally{
      if(precise)await page.mouse.up();
      else await page.keyboard.up(key);
    }
    await settle(page);
  }
  expect(Math.abs(goal-actor(await report(page))[axis]),'Settled '+axis+' position').toBeLessThanOrEqual(tolerance);
}

export async function walkTo(page,x,z,tolerance=.36){
  const current=(await report(page)).latest,f=current.players[0],p=current.players[1];
  const between=p.x>=Math.min(f.x,x)-.95&&p.x<=Math.max(f.x,x)+.95;
  if(Math.abs(x-f.x)>tolerance&&between&&Math.abs(f.z-p.z)<1.05)
    await moveAxis(page,'z',Math.max(f.z,z,p.z+1.3),.2);
  await moveAxis(page,'x',x,tolerance);
  await moveAxis(page,'z',z,tolerance);
  await settle(page);
}
