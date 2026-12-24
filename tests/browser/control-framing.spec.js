import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/control-framing.spec.js
import {test,expect} from '@playwright/test';
import {readSourceIdentity} from './source-identity.mjs';

const capture=page=>page.evaluate(()=>{
  const arena=window.frwfArenaEvidence(),gameplay=window.frwfGameplayEvidence(true);
  const canvas=document.querySelector('#arena').getBoundingClientRect();
  const selector='.buttons button,#stick,#pause,#more-moves,.fighter-ui,.clock,#hardline,#rough button,#calls button,#moves-tray button,#director button,#coach';
  const boxes=[...document.querySelectorAll(selector)].filter(node=>node.getClientRects().length&&
    getComputedStyle(node).visibility!=='hidden'&&(node.id!=='coach'||node.textContent.trim())).map(node=>{
      const r=node.getBoundingClientRect();
      return {id:node.id||node.dataset.control||node.className,label:node.textContent.trim(),
        left:r.left,top:r.top,right:r.right,bottom:r.bottom};
    });
  const projected=[],overlaps=[],invalid=[];
  if(!(canvas.width>0)||!(canvas.height>0))invalid.push({reason:'canvas has no visible area'});
  if(arena?.camera){
    const camera=arena.camera,tan=Math.tan(camera.fov*Math.PI/360);
    for(const actor of camera.actors)for(const landmark of actor.landmarks){
      const [x,y]=landmark.ndc,depth=-landmark.view[2];
      const pad=landmark.name==='head'?.19:.11;
      const rx=pad/(depth*tan*camera.aspect)*canvas.width/2,ry=pad/(depth*tan)*canvas.height/2;
      const cx=canvas.left+(x+1)*canvas.width/2,cy=canvas.top+(1-y)*canvas.height/2;
      const p={slot:actor.slot,id:actor.id,name:landmark.name,x:cx,y:cy,
        left:cx-rx,top:cy-ry,right:cx+rx,bottom:cy+ry};
      projected.push(p);
      if(![...landmark.view,...landmark.ndc,p.left,p.top,p.right,p.bottom].every(Number.isFinite)||
        !(depth>0)||landmark.ndc[2]<-1||landmark.ndc[2]>1)
        invalid.push({slot:actor.slot,landmark:landmark.name,reason:'invalid or unrenderable projection'});
      else if(p.left<canvas.left-.1||p.top<canvas.top-.1||
        p.right>canvas.right+.1||p.bottom>canvas.bottom+.1)
        invalid.push({slot:actor.slot,landmark:landmark.name,reason:'padded landmark leaves canvas'});
      for(const box of boxes)if(p.right>box.left&&p.left<box.right&&p.bottom>box.top&&p.top<box.bottom)
        overlaps.push({slot:actor.slot,landmark:landmark.name,control:box.id});
    }
  }else invalid.push({reason:'missing camera snapshot'});
  if(projected.length!==12)invalid.push({reason:'missing projected landmarks',count:projected.length});
  return {arena,frameId:{render:arena?.render.frame,totalFrames:gameplay.totalFrames,
    tick:arena?.tick,poseTick:arena?.frame?.poseTick},canvas:{left:canvas.left,top:canvas.top,width:canvas.width,height:canvas.height},
    clock:document.querySelector('#clock').textContent,boxes,projected,overlaps,invalid};
});

test('High detail Auto framing clears the actual ground controls and still lands the native Elbow',async({page},info)=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.setViewportSize({width:1280,height:800});
  await page.goto('/?mode=training&drill=mat&gameplayEvidence=1');
  await page.locator('#controls').click();
  await page.locator('#graphics').selectOption('cinema');
  await page.locator('#close-help').click();
  await expect(page.locator('#player')).toHaveValue('king');
  await expect(page.locator('#opponent')).toHaveValue('queen');
  await openDeskSection(page,"custom-match");
  await page.locator('#start').click();
  await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
  await expect(page.locator('#range')).toContainText('m');
  await expect(page.locator('#view-angle')).toHaveText('Cam · Auto');
  await expect(page.locator('.buttons button:visible')).toHaveCount(6);
  expect(await page.locator('.buttons button:visible').evaluateAll(nodes=>nodes.map(node=>node.dataset.control)))
    .toEqual(['punch','kick','grapple','guard','action','jump']);
  const elbow=page.locator('.buttons [data-primary][data-control="punch"]');
  await expect(page.locator('.buttons [data-primary][data-control="jump"]')).toHaveAttribute('data-command','jump');
  await expect(elbow).toHaveAccessibleName('Punch · Elbow');
  await expect(elbow).toHaveAttribute('aria-keyshortcuts','J');
  let before;
  try{
    await expect.poll(async()=>{
      before=await capture(page);
      return [...before.invalid,...before.overlaps];
    },{timeout:15000,message:'padded bodies overlap the actual visible control rectangles'}).toEqual([]);
    expect(before.arena.quality).toBe('cinema');
    expect(before.canvas).toMatchObject({width:1280,height:800});
    expect(before.arena.camera.cssViewport).toEqual({width:1280,height:800});
    expect(before.arena.camera.drawingBuffer.width).toBeGreaterThanOrEqual(1280);
    expect(before.arena.camera.drawingBuffer.height).toBeGreaterThanOrEqual(800);
    await page.screenshot({path:info.outputPath('ground-controls.png')});
    const after=await capture(page);
    const exactFrame=Number.isFinite(before.frameId.render)&&
      JSON.stringify(before.frameId)===JSON.stringify(after.frameId);
    await info.attach('ground-control-framing',{body:JSON.stringify({source:readSourceIdentity(),before,after,
      screenshot:{file:'ground-controls.png',exactFrame,identity:exactFrame?'same submitted frame':'observed capture interval'}},null,2),contentType:'application/json'});
    expect(after.invalid).toEqual([]);
    expect(after.overlaps).toEqual([]);
    expect(after.canvas).toMatchObject({width:1280,height:800});
  }catch(error){
    if(before)await info.attach('ground-control-framing-failure',{body:JSON.stringify(before,null,2),contentType:'application/json'});
    throw error;
  }
  // Retain the existing native action, damage and completion deadlines.
  await elbow.click();
  await expect(page.locator('#feed')).toContainText('Jumping elbow drop',{timeout:20000});
  await expect(page.locator('.fighter-stats').nth(1)).not.toContainText('100 HP',{timeout:20000});
  await expect(page.locator('#overlay-title')).toHaveText('Drill complete',{timeout:30000});
  expect(errors).toEqual([]);
});
