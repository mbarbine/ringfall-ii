// tests/browser/native-touch-observer.mjs
// Observe trusted delivery without dispatching input or changing the game clock.
export function observeNativeTouch() {
  const events=[],timings=[],longTasks=[],outside=[],transitions=[],active=new Map(),limit=256;
  const append=(list,entry)=>{list.push(entry);if(list.length>limit)list.shift();};
  const control=target=>target?.closest?.('#game .buttons [data-control]')?.dataset.control??null;
  for(const type of ['pointerdown','pointerup','pointercancel','lostpointercapture','touchstart','touchend','touchcancel']) {
    window.addEventListener(type,event=>{
      const pointer=type.startsWith('pointer')||type==='lostpointercapture';
      if(pointer&&event.pointerType!=='touch')return;
      const action=control(event.target)??active.get(event.pointerId)??null;
      // Retain a miss at the same coordinates even when the primary pair
      // retired during native delivery. It never counts as a button edge.
      if(!action&&pointer&&event.target?.closest?.('#game')&&event.type==='pointerdown'){
        const game=document.getElementById('game');
        append(outside,{type,at:performance.now(),timeStamp:event.timeStamp,pointerId:event.pointerId,
          x:Math.round(event.clientX),y:Math.round(event.clientY),trusted:event.isTrusted,
          floor:game.hasAttribute('data-floor'),windup:game.dataset.windup??null,pair:game.dataset.pair??null});
      }
      if(!action)return;
      if(type==='pointerdown')active.set(event.pointerId,action);
      if(type==='pointerup'||type==='pointercancel')active.delete(event.pointerId);
      const game=document.getElementById('game');
      append(events,{type,action,trusted:event.isTrusted,at:performance.now(),timeStamp:event.timeStamp,
        pair:game?.dataset.pair??null,floor:game?.hasAttribute('data-floor')??false,
        pointerId:pointer?event.pointerId:null,touches:event.touches?.length??null});
    },{capture:true,passive:true});
  }
  // A slow poll can miss entire standing intervals. Keep a bounded record
  // of which group actually appeared without adding a driver round trip.
  document.addEventListener?.('DOMContentLoaded',()=>{
    const game=document.getElementById('game');
    if(!game)return;
    const record=()=>append(transitions,{at:performance.now(),floor:game.hasAttribute('data-floor'),
      pair:game.dataset.pair??null,windup:game.dataset.windup??null});
    new MutationObserver(record).observe(game,{attributes:true,attributeFilter:['data-floor','data-pair','data-windup']});
    record();
  },{once:true});
  const supported=globalThis.PerformanceObserver?.supportedEntryTypes??[];
  if(supported.includes('event'))new PerformanceObserver(list=>{
    for(const entry of list.getEntries()) {
      const action=control(entry.target);if(!action)continue;
      append(timings,{name:entry.name,action,startTime:entry.startTime,duration:entry.duration,
        processingStart:entry.processingStart,processingEnd:entry.processingEnd,
        interactionId:entry.interactionId});
    }
  }).observe({type:'event',buffered:true,durationThreshold:16});
  if(supported.includes('longtask'))new PerformanceObserver(list=>{
    for(const entry of list.getEntries())append(longTasks,{startTime:entry.startTime,duration:entry.duration});
  }).observe({type:'longtask',buffered:true});
  Object.defineProperty(window,'frwfNativeTouchEvidence',{value:()=>({
    events:events.map(event=>({...event})),timings:timings.map(entry=>({...entry})),
    outside:outside.map(row=>({...row})),transitions:transitions.map(row=>({...row})),
    longTasks:longTasks.map(entry=>({...entry})),activePointers:[...active].map(([pointerId,action])=>({pointerId,action})),
    eventTimingAvailable:supported.includes('event'),longTasksAvailable:supported.includes('longtask'),limit,
  })});
}

export async function withinTouchDeadline(operation,label,timeoutMs=3000){
  let timer;
  try{
    return await Promise.race([
      Promise.resolve().then(operation),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(label+' exceeded '+timeoutMs+'ms')),timeoutMs);}),
    ]);
  }finally{clearTimeout(timer);}
}

export const readNativeTouch=page=>withinTouchDeadline(
  ()=>page.evaluate(()=>window.frwfNativeTouchEvidence?.()??null),'Native-touch observation');

// Only read presentation state here. All identity, visibility, hit and
// timing checks still run once, after the attempt is written to disk.
export function primaryWindow(){
  if(!document.getElementById('overlay').hidden)throw Error('Match overlay before the next native touch');
  const game=document.getElementById('game');
  if(game.hidden||game.matches('[data-floor],[data-windup]'))return false;
  switch(game.dataset.pair){
    case undefined:case 'grip':case 'carrier':return true;
    case 'held':return !!game.querySelector('#match-meter[data-grip-tap=opening]:not([hidden])');
    case 'thrown':case 'throw':return !!game.querySelector('.buttons .lift-call');
    default:return false;
  }
}

// Read the actual hit target on every press. A locator tap can spend the
// deadline on scrolling and compositor round trips after trusted delivery.
// Use one native gesture, with no retry, synthetic dispatch or forced click.
export function primaryTouchPoint(action){
  const buttons=document.querySelectorAll('#game .buttons [data-control="'+action+'"]');
  if(buttons.length!==1)throw Error('Expected one primary '+action+' control');
  const button=buttons[0];
  if(button.matches(':disabled')||button.closest('[inert],[aria-disabled="true"]')||
      !button.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))
    throw Error('Unavailable primary '+action+' control');
  const rect=button.getBoundingClientRect();
  const x=Math.round(rect.x+rect.width/2),y=Math.round(rect.y+rect.height/2);
  const hit=document.elementFromPoint(x,y);
  if(!rect.width||!rect.height||!hit||!button.contains(hit))
    throw Error('Obstructed primary '+action+' control');
  return {x,y};
}

export async function tapPrimary(page,action,timeoutMs=5000){
  const deadline=performance.now()+timeoutMs;
  const {x,y}=await withinTouchDeadline(()=>page.evaluate(primaryTouchPoint,action),
    'Primary '+action+' target',timeoutMs);
  const remaining=deadline-performance.now();
  if(remaining<=0)throw Error('Touch target read exceeded '+timeoutMs+'ms');
  await withinTouchDeadline(()=>page.touchscreen.tap(x,y),'Primary '+action+' tap',remaining);
  return {x,y};
}
