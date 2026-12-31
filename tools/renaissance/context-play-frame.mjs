// Context-only presentation measurements on submitted browser frames.
// The observer reads a visual copy. It has no input or authority adapter.
import {support,contactSample} from './context-landmarks.mjs';
import {submittedStrike,submittedLift,submittedLanding} from './context-surfaces.mjs';
import {thumbnail} from './standing-play-frame.mjs';

export function contextFrames(request,seat){
  const {first,shots,at,serial,card}=request;
  if(![first,at,serial].every(Number.isSafeInteger)||first<1||at<first||at>1024||
     !Array.isArray(shots)||shots.length<3||shots.length>10||shots.some(({phase,tick},j)=>
       !Number.isSafeInteger(tick)||tick<first||tick>1024||j&&tick<=shots[j-1].tick||
       !/^(approach|grip|start|contact|response|ready|next|load|apex|descent)$/.test(phase)))
    throw Error('Invalid context observation times.');
  const frames=[],images=[],inputs=[];
  let contact=null,lift=null;
  function capture(slot,entry,device,tick){
    if(device===undefined||entry?.status==='dispatched')return;
    if(device!=='keyboard'||entry?.status!=='captured'||inputs.length>=128)
      throw Error('Unexpected keyboard observation.');
    inputs.push({slot,tick,device,at:entry.at,act:entry.act,status:entry.status,pressId:entry.pressId});
  }
  // The queue preserves the command and timestamp, not the device tag.
  // Read the actual dispatched entry immediately after sample(), before
  // the context translator can annotate or replace it.
  function dispatch(slot,input,raw,tick){
    if(!raw.act)return;
    const e=input.captureHistory?.find(r=>r.pressId===raw.pressId);
    const previous=inputs.at(-1);
    if(!e||e.status!=='dispatched'||previous?.status!=='captured'||previous.slot!==slot||
      e.at!==input.lastEdgeAt||e.at!==previous.at||e.act!==raw.act||previous.pressId!==e.pressId)
      throw Error('Unmatched keyboard dispatch.');
    inputs.push({slot,tick,device:previous.device,at:e.at,act:e.act,status:e.status,pressId:e.pressId});
  }
  function inspect(canvas,actors,visual,bodies,ndc,index,projected){
    const {tick,players}=visual;
    if(tick<first)return;
    if(tick!==first+frames.length)throw Error('Context render clock discontinuity.');
    const owner=actors[seat],receiver=actors[1-seat],f=players[seat];
    frames.push({tick,index,bodies,ndc,modes:players.map(p=>p.mode),
      action:f.action??null,instance:f.actionInstance,pressId:f.actionPressId??null,
      support:support(owner,receiver,f)});
    const mark=shots.find(s=>s.tick===tick);
    if(mark)images.push(thumbnail(canvas,mark.phase,tick));
    if(mark?.phase==='load'&&f.mode==='throw'&&f.action===card.id&&frames.at(-1).support?.length===2)
      lift={tick,instance:f.actionInstance,...submittedLift(owner,receiver,card.id,tick,projected)};
    if(tick===at){
      const event=visual.events.find(e=>e.t===tick&&e.n===serial);
      if(event)contact={event,landmark:contactSample(card,owner,receiver,f,event),hp:players.map(p=>p.hp),
        strike:submittedStrike(card,owner,receiver,f,event,tick,projected),
        landing:event.type==='throw'&&event.outcome==='hit'?
          submittedLanding(receiver,players[1-seat],tick,projected):null};
    }
  }
  return {first,capture,dispatch,inspect,read:()=>({frames,shots:images,contact,lift,inputs})};
}
