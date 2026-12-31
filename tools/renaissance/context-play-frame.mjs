// Context-only presentation measurements on submitted browser frames.
// The observer reads a visual copy. It has no input or authority adapter.
import {support,contactSample} from './context-landmarks.mjs';
import {thumbnail} from './standing-play-frame.mjs';

export function contextFrames(request,seat){
  const {first,shots,at,serial,card}=request;
  if(![first,at,serial].every(Number.isSafeInteger)||first<1||at<first||at>1024||
     !Array.isArray(shots)||shots.length<3||shots.length>10||shots.some(({phase,tick},j)=>
       !Number.isSafeInteger(tick)||tick<first||tick>1024||j&&tick<=shots[j-1].tick||
       !/^(approach|grip|start|contact|response|ready|next|load|apex|descent)$/.test(phase)))
    throw Error('Invalid context observation times.');
  const frames=[],images=[],inputs=[];
  let contact=null;
  function capture(slot,entry,device,tick){
    if(device===undefined)return; // translated or reserved, already captured
    if(device!=='keyboard'||!entry||inputs.length>=128)throw Error('Unexpected keyboard observation.');
    inputs.push({slot,tick,device,at:entry.at,act:entry.act,status:entry.status,pressId:entry.pressId});
  }
  function inspect(canvas,actors,visual,bodies,ndc,index){
    const {tick,players}=visual;
    if(tick<first)return;
    if(tick!==first+frames.length)throw Error('Context render clock discontinuity.');
    const owner=actors[seat],receiver=actors[1-seat],f=players[seat];
    frames.push({tick,index,bodies,ndc,modes:players.map(p=>p.mode),
      action:f.action??null,instance:f.actionInstance,pressId:f.actionPressId??null,
      support:support(owner,receiver,f)});
    const mark=shots.find(s=>s.tick===tick);
    if(mark)images.push(thumbnail(canvas,mark.phase,tick));
    if(tick===at){
      const event=visual.events.find(e=>e.t===tick&&e.n===serial);
      if(event)contact={event,landmark:contactSample(card,owner,receiver,f,event),hp:players.map(p=>p.hp)};
    }
  }
  return {first,capture,inspect,read:()=>({frames,shots:images,contact,inputs})};
}
