import {isDeepStrictEqual as same} from 'node:util';
import {hash} from '../dockyard/workspace.mjs';
import {articulationFrom} from '../standing-strike-audit.mjs';
import {contextSurface} from './context-surface-audit.mjs';
import {actionKeys} from './context-keys.mjs';
import {contextDelivery} from './context-play-plan.mjs';
import {digest} from './standing-play-plan.mjs';

const vector=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const body=v=>['pelvis','chest','head','leftHand','rightHand','leftFoot','rightFoot'].every(k=>vector(v[k]));
const visible=p=>vector(p)&&p.every(x=>Math.abs(x)<=1);

export function contextRequest(card,p){
  if(p.status!=='planned'||p.seat!==card.seat)throw Error('Expected keyboard forecast.');
  const {id,category,kind,role,seat}=card;
  return {host:'context',seat,device:'keyboard',tick:p.start,pointer:p.pointer,observer:{
    first:p.first,shots:p.shots,at:p.at,serial:p.actual.event.n,card:{id,category,kind,role}}};
}

function capture(r,p){
  const {edges}=contextDelivery(p.strokes);
  if(!r.events.every(e=>e.trusted&&Number.isFinite(e.at))||
    !same(r.events.map(({trusted,at,...edge})=>edge),edges))return false;
  const presses=[];
  for(const {tick,value} of p.tape)for(const slot of [0,1]){
    const c=value.raw[slot];
    if(!c.act)continue;
    const e=r.events.find(a=>a.type==='keydown'&&a.code===actionKeys[c.act]&&a.slot===slot&&a.tick===tick-1);
    if(!e)return false;
    for(const status of ['captured','dispatched'])presses.push({
      slot,tick:e.tick,device:'keyboard',at:e.at,act:c.act,status,pressId:c.pressId});
  }
  return presses.length>=4&&same(r.inputs,presses);
}

function pictures(r,p){
  return same(r.shots.map(({phase,tick})=>({phase,tick})),p.shots)&&
    new Set(r.shots.map(s=>s.sha256)).size===r.shots.length&&r.shots.every(s=>{
      const b=Buffer.from(s.jpeg,'base64');
      return b.length>1500&&b.length<131073&&b[0]===255&&b[1]===216&&b.at(-2)===255&&b.at(-1)===217&&
        hash(b)===s.sha256&&s.range>90&&s.lit>128&&s.width>100&&s.height>100&&Math.max(s.width,s.height)<=480;
    });
}

function impact(r,p){
  const e=r.contact?.event,b=p.actual.event;
  if(!e||!same(r.contact.hp,p.actual.hp))return false;
  return ['n','t','type','slot','target','attacker','defender','move','moveId','outcome','damage','loss',
    'zone','actionInstance','actionPressId'].every(k=>same(e[k],b[k]));
}

export function assessContextPlay(card,source,audit,p,r){
  const issues=[];
  const need=(test,code)=>{if(!test)issues.push(code);};
  const {frames,opening,graphics}=r,seat=card.seat;
  need(r.browser&&!r.errors.length&&graphics.renderer&&graphics.version.startsWith('WebGL 2')&&
    graphics.dpr===1&&graphics.size.every(n=>n>0),'observer');
  need(p.seat===seat&&opening.seat===seat&&opening.local===p.local&&same(opening.options,p.options)&&
    opening.start===p.start&&opening.state===p.origin&&opening.book===undefined&&opening.arithmetic===p.arithmetic,
    'opening');
  need(capture(r,p),'trusted-presses');
  need(r.ticks===p.next&&same(r.tape,p.tape),'command');
  need(r.states.length===p.next&&same(r.states,r.replayed)&&r.states.every(s=>/^[a-f0-9]{64}$/.test(s)),'replay');
  need(same(r.decisions,p.decisions),'decisions');
  need(impact(r,p)&&p.at===audit.contact.tick&&p.actual.event.n===audit.contact.n,'result');
  need(pictures(r,p),'images');
  const continuous=frames.length===p.next-p.first+1&&frames.every((f,j)=>f.tick===p.first+j&&
    Number.isSafeInteger(f.index)&&(!j||f.index>frames[j-1].index)&&
    f.modes.length===2&&f.bodies.length===2&&f.bodies.every(body)&&
    f.ndc.length===2&&f.ndc.every(a=>a.length===3&&a.every(vector))&&
    (f.support===undefined||f.support.length&&f.support.every(n=>Number.isFinite(n)&&n>=0)));
  need(continuous,'frame-clock');
  const at=t=>frames[t-p.first];
  const started=at(p.start),next=at(p.next),early=['carry-escape','grip-counter'].includes(p.reply);
  if(early)need(source.replyTick===p.start&&!source.start&&!audit.start,'denial');
  else need(started&&started.action===source.start.a.move&&started.instance===source.start.a.instance&&
    started.pressId===source.start.a.pressId&&audit.start.authorized&&audit.start.selected,'start');
  need(same(at(p.ready)?.modes,['ready','ready'])&&same(at(p.ready+1)?.modes,['ready','ready'])&&
    next?.modes[seat]==='attack'&&next.action===source.next.a.move&&next.instance===source.next.a.instance&&
    next.pressId===source.next.pressId,'recovery');
  function motion(slot,from,to){
    if(!continuous)return null;
    const bodies=frames.filter(f=>f.tick>=from&&f.tick<=to).map(f=>f.bodies[slot]);
    return bodies.length<2?null:articulationFrom(bodies[0],bodies.slice(1));
  }
  const attackM=motion(seat,p.first,p.at),responseM=motion(1-seat,p.at-1,p.at+12);
  if(!early&&card.role!=='miss')need(attackM>.001,'attacker-motion');
  if(early||['hit','block'].includes(audit.contact.outcome))need(responseM>.001,'receiver-motion');
  const outside=frames.filter(f=>!f.ndc.every(a=>a.every(visible))).map(f=>f.tick);
  need(!outside.includes(p.at),'camera');
  const gap=r.contact?.landmark?.gap;
  if(gap!=null)need(Number.isFinite(gap)&&gap>=0&&gap<=450,'inspect-landmark');
  const support=frames.flatMap(f=>f.support??[]);
  const mismatch=r.states.findIndex((d,i)=>d!==p.states[i]);
  if(p.arithmetic!==undefined){
    const c=p.comparison;
    need(c?.origin===true&&c.state===null&&c.command===null&&c.decision===null,'reference-source');
    need(same(r.states,p.states),'reference-replay');
  }
  return {reply:p.reply,...(p.comparison?{comparison:p.comparison}:{}),status:issues.length?'held':'observed',issues,early,start:p.start,contact:p.at,
    event:p.actual.event.n,outcome:audit.contact.outcome,loss:audit.loss,ready:p.ready,next:p.next,
    frames:frames.length,images:r.shots.length,attackM,responseM,outside:outside.length,gapMm:gap??null,
    surface:contextSurface(card,p,r),supportSamples:support.length,peakSupportMm:support.length?Math.max(...support):null,
    crossEngine:{identical:same(r.states,p.states),firstDifference:mismatch<0?null:mismatch+1,
      node:digest(p.states),browser:digest(r.states)},sha256:digest(r)};
}

export function compareContextPlay(sample,plans,receipts){
  const {card,clean,reply,analysis}=sample;
  if(receipts.length!==(reply?2:1)||plans.length!==receipts.length||analysis.issues.length)
    throw Error('Incomplete context pair.');
  const rows=receipts.map((r,i)=>assessContextPlay(card,i?reply:clean,
    i?analysis.defense:analysis.main,plans[i],r));
  const shared=reply?.replyTick-1;
  const prefix=!reply||Number.isSafeInteger(shared)&&shared>0&&receipts.every(r=>r.states.length>=shared)&&
    same(receipts[0].states.slice(0,shared),receipts[1].states.slice(0,shared));
  return {id:card.id,seat:card.seat,role:card.role,kind:card.kind,prefix,rows,
    status:prefix&&rows.every(r=>r.status==='observed')?'observed':'held'};
}
