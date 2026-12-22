// tests/browser/native-touch-observer.mjs
// Observe trusted delivery without dispatching input or changing the game clock.
export function observeNativeTouch() {
  const events=[],timings=[],longTasks=[],active=new Map(),limit=256;
  const append=(list,entry)=>{list.push(entry);if(list.length>limit)list.shift();};
  const control=target=>target?.closest?.('#game .buttons [data-control]')?.dataset.control??null;
  for(const type of ['pointerdown','pointerup','pointercancel','lostpointercapture','touchstart','touchend','touchcancel']) {
    window.addEventListener(type,event=>{
      const pointer=type.startsWith('pointer')||type==='lostpointercapture';
      if(pointer&&event.pointerType!=='touch')return;
      const action=control(event.target)??active.get(event.pointerId)??null;
      if(!action)return;
      if(type==='pointerdown')active.set(event.pointerId,action);
      if(type==='pointerup'||type==='pointercancel')active.delete(event.pointerId);
      append(events,{type,action,trusted:event.isTrusted,at:performance.now(),timeStamp:event.timeStamp,
        pointerId:pointer?event.pointerId:null,touches:event.touches?.length??null});
    },{capture:true,passive:true});
  }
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
