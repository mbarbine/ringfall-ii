import {isDeepStrictEqual as same} from 'node:util';
import {openingCard} from '../../tests/browser/quick-opening-booking.mjs';
import {articulationFrom} from '../standing-strike-audit.mjs';
import {hash} from '../dockyard/workspace.mjs';
import {standing} from './routes-input.mjs';
import {verifyBook} from './standing-book.mjs';
import {delivery,digest,keyFor} from './standing-play-plan.mjs';

const point=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
const inFrame=p=>point(p)&&p.every(n=>Math.abs(n)<=1);
const span=(v,limit)=>Number.isFinite(v)&&v>=0&&v<=limit;
const digestOfImage=s=>hash(Buffer.from(s.jpeg,'base64'));
export function sealPlay(receipt){
  for(const s of receipt.shots)s.sha256=digestOfImage(s);
  return receipt;
}
function checkShots(r,live,at,frames){
  const phases=live?['entry','contact','response']:['entry','contact','response','ready','next'];
  return same(r.shots.map(s=>s.phase),phases)&&new Set(r.shots.map(s=>s.sha256)).size===phases.length&&
    r.shots.every((s,i)=>{
      const bytes=Buffer.from(s.jpeg,'base64');
      return s.sha256===digestOfImage(s)&&bytes.length>1500&&bytes.length<=131072&&
        bytes.subarray(0,2).toString('hex')==='ffd8'&&bytes.subarray(-2).toString('hex')==='ffd9'&&
        s.range>90&&s.lit>128&&s.width>100&&s.height>100&&Math.max(s.width,s.height)<=480&&
        (!i||s.tick>r.shots[i-1].tick)&&frames.some(f=>f.poseTick===s.tick);
    })&&r.shots[1].tick===at;
}
function patch(s,g,tick){
  return !!s&&s.tick===tick&&s.from===g?.from&&s.to===g?.to&&span(s.gapM,.1)&&
    s.vertices.length===2&&s.vertices.every(n=>Number.isSafeInteger(n)&&n>0)&&
    s.indices.length===2&&s.indices.every(n=>Number.isSafeInteger(n)&&n>=0)&&
    s.worldM.length===2&&s.worldM.every(point)&&s.ndc.length===2&&s.ndc.every(inFrame)&&
    Math.abs(Math.hypot(...s.worldM[0].map((n,i)=>n-s.worldM[1][i]))-s.gapM)<1e-8;
}
function motion(frames,seat,from,to){
  const poses=frames.filter(f=>f.poseTick>=from&&f.poseTick<=to).map(f=>f.bodies[seat]);
  if(poses.length<2)return null;
  return articulationFrom(poses[0],poses.slice(1));
}
function edges(r,device){
  const touch=device==='touch';
  return !r.overflow&&r.events.length===4&&r.events.every((e,i)=>{
    const types=touch?['pointerdown','pointerup']:['keydown','keyup'];
    return e.trusted&&!e.repeat&&e.device===device&&e.type===types[i%2]&&
      e.act===(i<2?'kick':'punch')&&(!touch||!i||i===2||r.events[i-1].pointer===e.pointer);
  })&&r.events[0].at===r.trace.rows[0]?.input.atMs&&r.events[2].at===r.trace.rows[1]?.input.atMs;
}
function validStart(row,device,target){
  return row?.input.device===device&&row.input.status==='dispatched'&&row.input.mode==='ready'&&
    row.decision?.status==='started'&&row.start?.mode==='attack'&&row.start.target===target&&
    row.start.tick===row.decision.tick&&row.input.dispatched?.tick===row.start.tick-1&&
    Number.isSafeInteger(row.start.instance)&&Number.isSafeInteger(row.pressId)&&
    row.input.tick<=row.input.dispatched.tick&&row.input.atMs<=row.start.atMs;
}

export function assessPlay(card,r,plan=null,guard=false){
  const live=card.host==='desk',seat=card.seat,issues=new Set(r.issues??[]);
  let crossEngine=null;
  const need=(ok,key)=>{if(!ok)issues.add(key);};
  const {trace,audit,frames,graphics}=r;
  const i=live?0:card.beat,row=trace.rows[i],next=trace.rows[i+1],start=row?.start;
  const hit=row?.results[0],at=hit?.tick,g=hit?.pose?.geometry;
  const fitted=audit.rows.find(f=>f.pressId===row?.pressId);
  need(r.browser&&r.errors.length===0&&!trace.invalid&&!trace.evicted&&!audit.invalid&&trace.seat===seat&&
    !trace.room&&graphics.renderer&&graphics.version.startsWith('WebGL 2')&&graphics.size.every(n=>n>0),'observer');
  need(trace.rows.length===i+2&&validStart(row,card.device,1-seat)&&standing.includes(start.move)&&
    fitted?.actionInstance===start.instance&&fitted.move===start.move&&fitted.status==='started','press');
  need(row?.presentation?.firstMotion&&row.presentation.motionM>.02&&row.presentation.frames>=2&&
    fitted?.motion>.02&&fitted.frames>=2,'visible-motion');
  need(row?.results.length===1&&hit?.defender===1-seat&&hit.pose?.tick===at&&
    span(g?.jointGapM,.45)&&row.window?.tick<=at&&at<row.recovery?.tick,'contact');
  const block=live?hit?.outcome==='block':guard;
  need(hit?.outcome===(block?'block':'hit')&&hit.reaction?.tick===at&&
    (block?hit.reaction.guard||hit.reaction.braced:hit.reaction.reacted&&hit.loss>0)&&
    span(hit.loss,1000)&&Math.abs(hit.hpLoss+(hit.restoredHp??0)-hit.loss)<.011,'reaction');
  need(row?.end?.mode==='ready'&&row.end.exact&&row.end.tick>row.recovery?.tick&&
    validStart(next,card.device,1-seat)&&next.input.act==='punch'&&next.start.tick>row.end.tick&&
    next.pressId>row.pressId&&next.start.instance>start?.instance,'recovery');
  const shape=frames.every((f,j)=>Number.isFinite(f.poseTick)&&Number.isSafeInteger(f.index)&&
    (!j||f.index>frames[j-1].index&&f.poseTick>=frames[j-1].poseTick)&&
    f.bodies.length===2&&f.bodies.every(b=>Object.keys(b).length>=7&&Object.values(b).every(point)));
  const attackM=shape?motion(frames,seat,(start?.tick??0)-1,at):null;
  const responseM=shape?motion(frames,1-seat,at-2,at+8):null;
  const contact=frames.find(f=>f.poseTick===at);
  need(shape&&attackM>.001&&responseM>.001&&contact&&contact.instance===start?.instance&&
    contact.move===start?.move&&contact.modes[seat]==='attack','pair-fit');
  need(checkShots(r,live,at,frames),'submitted-images');
  if(live){
    const quick=card.mode==='quick',{metadata:meta,ids,invalid,faults,outcomes,receipts}=r.desk;
    need(meta?.rules===39&&meta.venue==='dome'&&!invalid&&!faults&&
      (quick?meta.mode==='singles'&&meta.seed===openingCard.seed&&same(ids,openingCard.ids)&&
        Object.entries(openingCard).every(([k,v])=>same(r.booking?.[k],v)):
        meta.mode==='training'&&meta.drill==='alternate'&&same(ids,['holly_claw','dale'])),'desk-card');
    need(edges(r,card.device)&&row?.input.act==='kick','trusted-delivery');
    need(hit?.hud?.visible&&hit.hud.outcome===hit.outcome&&outcomes.some(e=>e.n===hit.n&&e.t===at&&
      e.move===start?.move&&e.defender===1&&e.outcome===hit.outcome)&&
      [row,next].every(a=>a?.start&&receipts.some(e=>e.slot===0&&e.pressId===a.pressId&&
        e.status==='started'&&e.tick===a.start.tick&&e.actionInstance===a.start.instance&&e.move===a.start.move)),
      'desk-event');
  }else{
    const planned=plan.visits[i];
    need(r.opening.arithmetic===plan.arithmetic,'arithmetic');
    need(card.book===r.opening.book&&(card.book?(same(plan.books,r.books)&&verifyBook(r.books,card,guard,at,r.ticks)):
      plan.books===undefined&&r.books===undefined),'book-controls');
    need(!!card.pointer===r.events.some(e=>e.type==='pointerdown')&&
      !!card.pointer===plan.strokes.some(s=>s.value.stick!==undefined),'pointer-mode');
    need(r.opening.seat===seat&&r.opening.start===card.tick&&same(r.opening.options,plan.options)&&
      r.opening.local===plan.local&&r.opening.local===card.local&&/^[a-f0-9]{64}$/.test(r.opening.state),'opening');
    need(r.events.every(e=>e.trusted)&&same(r.events.map(({at,trusted,...e})=>e),delivery(plan.strokes).edges)&&
      trace.rows.every(t=>r.events.some(e=>e.type==='keydown'&&e.slot===seat&&e.tick===t.input.tick&&
        keyFor[t.input.act]===e.code&&e.at===t.input.atMs)),'trusted-delivery');
    need(same(r.tape,plan.tape)&&r.ticks===plan.ticks&&r.trace.lastTick===r.ticks,'command-replay');
    need(same(r.states,r.replayed)&&r.states.length===r.ticks&&
      r.states.every(s=>/^[a-f0-9]{64}$/.test(s)),'authority-replay');
    need(same(r.decisions,plan.decisions)&&r.decisions.length===r.ticks,'decision-clock');
    const mismatch=r.states.findIndex((s,i)=>s!==plan.states[i]);
    crossEngine={status:same(r.states,plan.states)?'identical':'held',
      firstDifference:mismatch>=0?mismatch+1:r.states.length===plan.states.length?null:r.states.length+1,
      node:digest(plan.states),browser:digest(r.states)};
    if(plan.arithmetic!==undefined)need(crossEngine.status==='identical','direction-replay');
    need(planned?.owned&&planned.tick===card.tick&&planned.move===card.move&&start?.move===card.move&&
      start.tick===planned.tick&&start.instance===planned.instance&&row.pressId===planned.pressId&&
      hit?.n===planned.event&&at===planned.contact&&hit?.outcome===planned.outcome&&
      Math.abs(hit?.hpLoss-planned.loss)<1e-7&&plan.follow?.owned&&next?.start?.tick===planned.ready+2&&
      next.start.instance===plan.follow.instance&&next.start.move===plan.follow.move&&
      next.pressId===plan.follow.pressId,'booked-start');
    need(guard?plan.guardAt===card.tick+1&&r.events.some(e=>e.tick===card.tick&&e.slot===1-seat&&
      e.type==='keydown'&&e.code==='KeyI'):!r.events.some(e=>e.slot!==seat),'defense');
    need(patch(r.skin,g,at),'contact-patch');
    const recoveryM=shape?motion(frames,seat,at,planned?.ready):null;
    const phases=[card.tick+1,at,at+3,planned?.ready,next?.start?.tick];
    need(recoveryM>.001&&same(r.shots.map(s=>s.tick),phases)&&
      [planned?.ready,planned?.ready+1].every(t=>same(frames.find(f=>f.tick===t)?.modes,['ready','ready']))&&
      frames.at(-1)?.modes[seat]==='attack','rendered-recovery');
    const first=Math.max(1,card.tick-4);
    need(frames.length===r.ticks-first+1&&frames.every((f,j)=>f.tick===first+j&&f.poseTick===f.tick&&
      f.ndc.length===2&&f.ndc.every(points=>points.length===3&&points.every(inFrame)))&&
      frames.at(-1)?.instance===next?.start?.instance&&frames.at(-1)?.move===next?.start?.move,'submitted-clock');
  }
  return {key:card.key,seat,host:card.host,device:card.device,guard:live?null:guard,
    move:start?.move??null,tick:start?.tick??null,outcome:hit?.outcome??null,contact:at??null,
    next:next?.start?.tick??null,attackM,responseM,jointGapM:g?.jointGapM??null,skinGapM:r.skin?.gapM??null,
    crossEngine,status:issues.size?'held':'observed',issues:[...issues],sha256:digest(r)};
}

export function comparePlay(card,receipts,plans){
  if(card.host==='desk'){
    if(receipts.length!==1)throw Error('Unexpected live opponent fork.');
    const row=assessPlay(card,receipts[0]);
    return {key:card.key,host:card.host,status:row.status,rows:[row]};
  }
  if(receipts.length!==2||plans.length!==2)throw Error('Missing defense fork.');
  const [a,b]=receipts,t=card.tick;
  const through=r=>{
    const prefix=[];
    if(!Number.isSafeInteger(t)||t<1||t>1024)return null;
    for(const {value,count,tick} of r.tape){
      if(tick!==prefix.length+1||!Number.isSafeInteger(count)||count<=0||count+tick-1>1024)return null;
      for(let j=0;j<count&&prefix.length<t;j++)prefix.push(value);
      if(prefix.length===t)return prefix;
    }
    return null;
  };
  const rows=receipts.map((r,i)=>assessPlay(card,r,plans[i],!!i));
  const tape=through(a);
  const prefix=!!tape&&same(a.opening,b.opening)&&a.states.length>=t&&same(a.states.slice(0,t),b.states.slice(0,t))&&
    same(tape,through(b));
  return {key:card.key,host:card.host,move:card.move,seat:card.seat,kind:card.kind,local:card.local,
    ...(card.additional?{additional:true,pointer:!!card.pointer}:{}),...(card.book?{book:card.book}:{}),
    prefix,status:prefix&&rows.every(r=>r.status==='observed')?'observed':'held',rows};
}
