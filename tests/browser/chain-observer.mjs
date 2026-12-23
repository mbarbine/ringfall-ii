// tests/browser/chain-observer.mjs
// Observe trusted browser input and detached production evidence without changing authority or rendering.
export function installChainObserver({limit=6000}={}) {
  if(window.frwfExternalChainObserver)throw Error('A chain observer is already installed');
  const game=()=>window.frwfGameplayEvidence?.(true);
  const initial=game();
  if(!initial?.metadata||!initial.latest)throw Error('The production evidence surface is not ready');
  const seed=initial.metadata.seed,inputs=[],frames=[],marks=[],issues=[],held=new Set();
  let phase='setup',serial=0,lastIndex=null,lastRenderFrame=null,raf=null,stopped=false;
  let forwardGaps=0,missingFrames=0;
  const text=selector=>document.querySelector(selector)?.textContent.trim()??null;
  const visible=node=>!!node&&!node.hidden&&node.getClientRects().length>0&&
    getComputedStyle(node).visibility!=='hidden'&&getComputedStyle(node).display!=='none';
  const controls=()=>({
    punch:text('.buttons [data-control="punch"]'),
    kick:text('.buttons [data-control="kick"]'),headbutt:text('#hardline'),
    coach:text('#coach'),range:text('#range'),pace:text('#pace'),
    gameVisible:visible(document.querySelector('#game')),
    overlayVisible:visible(document.querySelector('#overlay')),
    quality:document.querySelector('#graphics')?.value,
    reduced:document.querySelector('#motion-reduced')?.checked,
    documentHidden:document.hidden,
  });
  const brief=f=>f?{slot:f.slot,id:f.id,mode:f.mode,age:f.age,move:f.move,instance:f.instance,
    guard:f.guard,x:f.x,z:f.z,speed:f.speed,vx:f.vx,vz:f.vz,stamina:f.stamina,hp:f.hp,
    outside:f.outside,eliminated:f.eliminated}:null;
  // Reuse an already detached report so a polling read has one authority view.
  const snapshot=(evidence=game(),{includeGameplay=true}={})=>{
    return {at:performance.now(),seed:evidence?.metadata?.seed,phase,
      tick:evidence?.latest?.tick,players:evidence?.latest?.players.map(brief),
      controls:controls(),audit:window.frwfVisualAudit?.(),
      arena:window.frwfArenaEvidence?.(),...(includeGameplay?{gameplay:evidence}:{})};
  };
  const capture=event=>{
    const evidence=game(),audit=window.frwfVisualAudit?.(),before=[...held];
    if(event.type==='keydown')held.add(event.code);else held.delete(event.code);
    const row={captureId:++serial,type:event.type,code:event.code,key:event.key,
      trusted:event.isTrusted,repeat:event.repeat,at:performance.now(),eventTimeStamp:event.timeStamp,
      phase,shift:event.shiftKey,ctrl:event.ctrlKey,alt:event.altKey,meta:event.metaKey,
      heldBefore:before,heldAfter:[...held],seed:evidence?.metadata?.seed,
      tick:evidence?.latest?.tick,players:evidence?.latest?.players.map(brief),
      controls:controls(),terminalSeq:Math.max(0,...(audit?.rows??[]).map(r=>r.seq))};
    inputs.push(row);
    if(inputs.length>300){issues.push('trusted-input-log-overflow');stop();}
  };
  const frame=()=>{
    if(stopped)return;
    const evidence=game(),current=evidence?.lastFrame;
    if(evidence?.metadata?.seed!==seed)issues.push('match-seed-changed');
    if(document.hidden)issues.push('page-hidden');
    if(evidence?.graphics?.blocked)issues.push('graphics-blocked');
    if(document.querySelector('#graphics')?.value!=='cinema')issues.push('requested-quality-changed');
    if(document.querySelector('#motion-reduced')?.checked)issues.push('reduced-motion-enabled');
    if(current&&current.index!==lastIndex){
      if(lastIndex!==null&&current.index<lastIndex)issues.push('presented-frame-index-reversed');
      if(lastIndex!==null&&current.index>lastIndex+1){
        forwardGaps++;missingFrames+=current.index-lastIndex-1;
        issues.push('presented-frame-observation-gap');
      }
      lastIndex=current.index;
      const arena=window.frwfArenaEvidence?.();
      if(arena?.quality!=='cinema'||arena?.effectiveQuality!=='cinema'||arena?.reduced||
        !arena?.render.shadows)issues.push('effective-render-quality-changed');
      if(arena?.tick!==current.poseTick)issues.push('presented-frame-camera-identity-mismatch');
      if(!Number.isSafeInteger(arena?.render.frame)||
        lastRenderFrame!==null&&arena.render.frame<=lastRenderFrame)issues.push('actual-renderer-did-not-advance');
      lastRenderFrame=arena?.render.frame??null;
      const camera=arena?.camera;
      if(arena?.render.pixelRatio!==1.25||arena?.render.qualityCap!==2||
        camera?.cssViewport?.width!==1280||camera?.cssViewport?.height!==800||
        camera?.drawingBuffer?.width!==1600||camera?.drawingBuffer?.height!==1000)
        issues.push('source-selected-drawing-buffer-changed');
      const actorsInFrustum=camera?.actors?.length===2&&camera.actors.every(actor=>actor.landmarks.length===6&&
        actor.landmarks.every(point=>point.view[2]<0&&point.ndc.every(Number.isFinite)&&
          point.ndc.every(value=>Math.abs(value)<=1)));
      frames.push({phase,seed,index:current.index,at:current.at,tick:current.tick,
        poseTick:current.poseTick,renderFrame:arena?.render.frame,actorsInFrustum,
        camera:camera?{actors:camera.actors,cssViewport:camera.cssViewport,drawingBuffer:camera.drawingBuffer}:null,
        players:current.players.map(f=>({...brief(f),bones:f.bones}))});
      if(frames.length>limit){issues.push('presented-frame-log-overflow');stop();return;}
    }
    raf=requestAnimationFrame(frame);
  };
  function stop(){
    stopped=true;
    if(raf!==null)cancelAnimationFrame(raf);
    window.removeEventListener('keydown',capture,true);
    window.removeEventListener('keyup',capture,true);
  }
  window.addEventListener('keydown',capture,true);
  window.addEventListener('keyup',capture,true);
  window.frwfExternalChainObserver={
    mark(value){
      phase=value;
      const state=snapshot();
      marks.push({phase,at:state.at,seed:state.seed,tick:state.tick,players:state.players,controls:state.controls});
      return state;
    },
    snapshot,
    deliveryCount:()=>serial,
    deliveriesSince:id=>structuredClone(inputs.filter(row=>row.captureId>id)),
    report:(evidence,options)=>({seed,phase,stopped,frames:structuredClone(frames),inputs:structuredClone(inputs),
      marks:structuredClone(marks),issues:[...new Set(issues)],
      frameCoverage:{sampled:frames.length,firstIndex:frames[0]?.index??null,lastIndex,forwardGaps,missingFrames},
      snapshot:snapshot(evidence,options)}),
    stop,
  };
  raf=requestAnimationFrame(frame);
}

const names=['pelvis','chest','head','leftHand','rightHand','leftFoot','rightFoot'];
const vector=value=>Array.isArray(value)&&value.length===3&&value.every(Number.isFinite);

export function instanceObservation(frames,instance,move) {
  const rows=frames.filter(frame=>frame.players[0]?.instance===instance&&frame.players[0].move===move&&
    frame.actorsInFrustum&&Number.isSafeInteger(frame.renderFrame)&&
    names.every(name=>vector(frame.players[0].bones?.[name])));
  return {samples:rows.length,poseTicks:[...new Set(rows.map(row=>row.poseTick))],
    first:rows[0]??null,last:rows.at(-1)??null};
}
