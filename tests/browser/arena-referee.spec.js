import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/arena-referee.spec.js
import {test,expect} from '@playwright/test';
import {writeFile} from 'node:fs/promises';

test.use({viewport:{width:960,height:600},isMobile:false,hasTouch:false});
const parentRevision='16ebb8ade0f544f4b890ed9c3d1f702504ff86a8';
const poll={timeout:30000,intervals:[100,200,350]};
const asset=/\.(?:glb|gltf|webp|png|jpg|jpeg|wasm)(?:[?#]|$)/i;
const read=page=>page.evaluate(()=>({
  at:performance.now(),gameplay:window.frwfGameplayEvidence?.(true)??null,
  arena:window.frwfArenaEvidence?.()??null,clock:document.querySelector('#clock')?.textContent??null,
}));
const finitePoint=value=>Array.isArray(value)&&value.length===3&&value.every(Number.isFinite);

test('ordinary Quick Match keeps the visible official and arena presentation live',async({page},info)=>{
  test.setTimeout(180000);
  const errors=[],assets=[],runtimeFaults=[],samples=[],inputs=[];
  let initial=null,latest=null,report=null,renderer=null,capture=null;
  page.on('pageerror',error=>errors.push(error.message));
  page.on('crash',()=>errors.push('Browser page crashed'));
  page.on('console',message=>{
    if(/FRWF runtime fault|shader error|error compiling|validate_status/i.test(message.text()))
      runtimeFaults.push(message.text());
  });
  page.on('response',response=>{
    if(response.status()>=400&&asset.test(response.url()))assets.push({url:response.url(),status:response.status()});
  });
  page.on('requestfailed',request=>{
    if(asset.test(request.url()))assets.push({url:request.url(),error:request.failure()?.errorText});
  });
  async function sample(stage){
    latest=await read(page);
    const g=latest.gameplay;
    if(latest.arena && samples.at(-1)?.arena.tick!==latest.arena.tick){
      samples.push({stage,at:latest.at,clock:latest.clock,arena:latest.arena,
        native:{tick:g?.latest?.tick,phase:g?.latest?.phase,players:g?.latest?.players},
        rendered:{index:g?.lastFrame?.index,poseTick:g?.lastFrame?.poseTick,
          players:g?.lastFrame?.players.map(p=>({slot:p.slot,mode:p.mode,eliminated:p.eliminated,x:p.x,z:p.z}))},
        totalFrames:g?.totalFrames,startedCount:g?.startedCount,faults:g?.faults});
      if(samples.length>180)samples.shift();
    }
    return latest;
  }
  async function screenshot(){
    const before=await sample('before screenshot').catch(()=>null),path=info.outputPath('quick-match-referee.png');
    capture={path:'quick-match-referee.png',before,after:null,error:null};
    try{
      await page.screenshot({path,timeout:20000});
      await info.attach('quick-match-referee',{path,contentType:'image/png'});
    }catch(error){capture.error=error.message;throw error;}
    finally{capture.after=await sample('after screenshot').catch(()=>null);}
  }
  try{
    await page.goto('/?gameplayEvidence=1&visualAudit=1');
    await page.locator('#controls').click();
    await page.locator('#graphics').selectOption('performance');
    await page.locator('#entrances').uncheck();
    await page.locator('#close-help').click();
    await openDeskSection(page,"custom-match");
    await page.locator('#player').selectOption('chad');
    await page.locator('#opponent').selectOption('dale');
    await page.locator('#quick').click();
    await expect(page.locator('#overlay')).toBeHidden({timeout:60000});
    await expect(page.locator('#intro')).toBeHidden();
    await expect(page.locator('#pace')).toHaveText('1×');
    initial=await sample('before opening Punch');
    inputs.push({key:'j',act:'punch',beforeTick:initial.gameplay?.latest?.tick??null});
    // Ordinary keyboard input is the only command sent to the running match.
    await page.keyboard.press('j');
    await expect.poll(async()=>{
      const r=await sample('opening Punch');
      return r.gameplay?.startedCount??0;
    },poll).toBeGreaterThan(initial.gameplay?.startedCount??0);
    await expect.poll(async()=>{
      const r=await sample('live arena');
      const visible=samples.some(s=>s.arena.official?.visible);
      const watched=samples.some(s=>s.arena.official?.visible &&
        s.arena.official.call?.watch!=null && s.arena.official.call.watchKind==='fighter');
      return visible&&watched&&r.arena?.official?.visible&&r.gameplay?.latest?.tick>=(initial.gameplay?.latest?.tick??0)+120&&
        r.gameplay.totalFrames>(initial.gameplay?.totalFrames??0)+2&&
        r.arena?.gallery?.activeInstances>0&&r.arena?.boardPaints>0;
    },{...poll,timeout:45000}).toBe(true);
    report=await page.evaluate(()=>window.frwfGameplayEvidence(false));
    const starts=report.receipts.filter(r=>r.slot===0&&r.act==='punch'&&r.status==='started'&&
      r.tick>=(initial.gameplay?.latest?.tick??0));
    expect(starts.length).toBeGreaterThan(0);
    expect(starts.every(r=>Number.isSafeInteger(r.pressId)&&Number.isSafeInteger(r.actionInstance))).toBe(true);
    expect(report.metadata).toMatchObject({rules:39,mode:'singles',venue:'dome'});
    expect(report.latest.phase).toBe('live');
    expect(latest.gameplay.lastFrame.poseTick).toBeGreaterThan(initial.gameplay?.lastFrame?.poseTick??0);
    expect(latest.arena.tick).toBeGreaterThan(initial.arena?.tick??0);
    expect(new Set(samples.map(s=>s.arena.gallery?.tick)).size).toBeGreaterThan(1);
    for(const row of samples.filter(s=>s.arena.tick>0)){
      const {arena}=row,official=arena.official;
      expect(arena.frame).toMatchObject({seed:arena.seed,venue:'dome',rules:39});
      expect(arena.frame.tick).toBe(arena.tick);
      expect(arena.gallery.tick).toBe(arena.tick);
      expect(official).not.toBeNull();
      expect(finitePoint(official.position)).toBe(true);
      expect(official.hands).toHaveLength(2);
      expect(official.hands.every(finitePoint)).toBe(true);
      if(official.call?.watch!=null){
        expect(official.call.watchKind).toBe('fighter');
        const target=row.rendered.players.find(p=>p.slot===official.call.watch);
        expect(target).toBeDefined();expect(target.eliminated).toBe(false);
        expect(Number.isFinite(target.x)&&Number.isFinite(target.z)).toBe(true);
      }
      expect(arena.board?.kind).toEqual(expect.any(String));
      expect(arena.board?.title?.length??0).toBeGreaterThan(0);
      expect(arena.signs).toHaveLength(5);
      expect(arena.signs.every(s=>s.text.length>0&&s.cue!=null)).toBe(true);
      expect(arena.frontRow.length).toBeGreaterThan(0);
      expect(arena.frontRow.every(f=>finitePoint(f.position)&&finitePoint(f.rotation))).toBe(true);
      expect(arena.render.calls).toBeGreaterThan(0);
      expect(arena.render.triangles).toBeGreaterThan(0);
    }
    renderer=await page.evaluate(()=>{
      const canvas=document.querySelector('#arena'),gl=canvas?.getContext('webgl2');
      const debug=gl?.getExtension('WEBGL_debug_renderer_info');
      return {userAgent:navigator.userAgent,renderer:gl?.getParameter(debug?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)??null,
        canvasWidth:canvas?.width,canvasHeight:canvas?.height,devicePixelRatio:window.devicePixelRatio};
    });
    await expect.poll(async()=>(await sample('visible before screenshot')).arena?.official?.visible,poll).toBe(true);
    await screenshot();
    expect(report.faults).toEqual([]);expect(errors).toEqual([]);
    expect(assets).toEqual([]);expect(runtimeFaults).toEqual([]);
    expect(latest.gameplay.faults).toEqual([]);
  }finally{
    // Preserve failed journeys as well, without changing the match or camera.
    if(!capture)await screenshot().catch(()=>{});
    report=await page.evaluate(()=>window.frwfGameplayEvidence?.(false)??null).catch(()=>report);
    const payload={parentRevision,sourceRevision:process.env.FRWF_EVIDENCE_REVISION??parentRevision+'+working-tree',
      sourceManifest:process.env.FRWF_EVIDENCE_SOURCE_MANIFEST??null,
      browser:page.context().browser()?.version(),viewport:page.viewportSize(),graphics:'performance',
      softwareCompositor:process.env.FRWF_SOFTWARE_COMPOSITOR==='1',renderer,inputs,
      scope:'Ordinary Quick Match UI, native opening Punch and read-only arena evidence; no seeded outcome or frame-rate qualification.',
      initial,latest,capture,samples,report,errors,assets,runtimeFaults};
    const path=info.outputPath('quick-match-referee.json');
    await writeFile(path,JSON.stringify(payload,null,2));
    await info.attach('quick-match-referee-evidence',{path,contentType:'application/json'});
  }
});
