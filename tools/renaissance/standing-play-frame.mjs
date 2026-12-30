// Called during submission, before a non-preserved WebGL buffer clears.
// Keep the entire aspect-correct frame and no DOM text or other windows.
export function thumbnail(canvas,phase,tick){
  const copy=document.createElement('canvas');
  const scale=Math.min(1,480/Math.max(canvas.width,canvas.height));
  copy.width=Math.round(canvas.width*scale);
  copy.height=Math.round(canvas.height*scale);
  const context=copy.getContext('2d');
  context.drawImage(canvas,0,0,copy.width,copy.height);
  const pixels=context.getImageData(0,0,copy.width,copy.height).data;
  let dark=765,light=0,lit=0;
  for(let i=0;i<pixels.length;i+=16){
    const v=pixels[i]+pixels[i+1]+pixels[i+2];
    dark=Math.min(dark,v);light=Math.max(light,v);
    if(v>45)lit++;
  }
  const jpeg=copy.toDataURL('image/jpeg',.86).split(',')[1];
  return {phase,tick,width:copy.width,height:copy.height,lit,range:light-dark,jpeg};
}

export function graphics(canvas){
  const gl=canvas.getContext('webgl2');
  if(!(gl instanceof WebGL2RenderingContext)||gl.isContextLost())throw Error('WebGL2 is unavailable.');
  const ext=gl.getExtension('WEBGL_debug_renderer_info');
  return {renderer:gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER),version:gl.getParameter(gl.VERSION),
    viewport:[innerWidth,innerHeight],size:[canvas.width,canvas.height],dpr:devicePixelRatio};
}

// Live desk observer only. The normal page still owns inputs, updates,
// camera, GPU submission and AI. Retain just two local action lifecycles.
export function observeDesk(){
  const canvas=document.querySelector('#arena'),keys={KeyJ:'punch',KeyK:'kick'},events=[],shots=[],frames=[];
  let id,total=0,stopped=false,overflow=false;
  function capture(e){
    const act=e.pointerType?e.target.closest?.('[data-control]')?.dataset.control:keys[e.code];
    if(!['punch','kick'].includes(act))return;
    if(events.length>=8){overflow=true;return;}
    events.push({type:e.type,act,device:e.pointerType||'keyboard',at:e.timeStamp,
      trusted:e.isTrusted,repeat:!!e.repeat,...(e.pointerType?{pointer:e.pointerId}:{})});
  }
  const kinds=['keydown','keyup','pointerdown','pointerup','pointercancel'];
  for(const kind of kinds)window.addEventListener(kind,capture,true);
  function sample(){
    if(stopped)return;
    id=requestAnimationFrame(sample);
    const current=window.frwfGameplayEvidence(true);
    if(!current.lastFrame||current.totalFrames===total)return;
    total=current.totalFrames;
    const {tick,poseTick,players}=current.lastFrame;
    const [fighter]=players,row=window.frwfCombatTrace().rows[0];
    if(!row?.start||frames.length>=240)return;
    const contact=row.results[0];
    if(contact&&poseTick>contact.tick+14)return;
    if(fighter.mode!=='attack'||fighter.instance!==row.start.instance||fighter.move!==row.start.move)return;
    frames.push({tick,poseTick,index:total,bodies:players.map(f=>f.bones),modes:players.map(f=>f.mode),
      instance:fighter.instance,move:fighter.move});
    const phase=contact?.pose?.tick===poseTick?'contact':contact&&poseTick>=contact.tick+2?'response':
      !contact&&fighter.age>=1?'entry':null;
    if(phase&&!shots.some(s=>s.phase===phase))shots.push(thumbnail(canvas,phase,poseTick));
  }
  id=requestAnimationFrame(sample);
  window.finishStandingPlay=()=>{
    stopped=true;
    cancelAnimationFrame(id);
    for(const kind of kinds)window.removeEventListener(kind,capture,true);
    const trace=window.frwfCombatTrace(),audit=window.frwfVisualAudit();
    const {metadata,latest,totalFrames,events:outcomes,receipts,invalid,faults}=window.frwfGameplayEvidence('poll');
    return {graphics:graphics(canvas),events,overflow,frames,shots,trace,audit,
      desk:{metadata,ids:latest.players.map(f=>f.id),totalFrames,invalid,faults:faults.length,receipts,
        outcomes:outcomes.filter(e=>e.attacker===0&&e.outcome)}};
  };
}
