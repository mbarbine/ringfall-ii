// Receipts, observed actions, contact ordinals and secondary events have
// distinct identities. In particular, a break never counts as a new attack.
import {isDeepStrictEqual} from 'node:util';
import {damageFactor} from '../../src/endurance.js';
import {equipment} from '../../src/environment.js';
import {landingObstacle} from '../../src/material-impact.js';
import {gearFamily} from '../../src/ringside-kit.js';
import {playContext,replyTo,verifyContext} from './routes-context-drive.mjs';

const terminal=r=>['started','rejected','canceled','expired'].includes(r.status);
const assigned=(e,seat)=>(e.attacker??e.slot)===seat&&(e.defender??e.target)===1-seat;
const total=r=>r.changes.reduce((sum,c)=>sum+c.loss,0);
const booked=e=>e.loss??e.damage;
const between=(n,lo,hi)=>Number.isFinite(n)&&n>=lo&&n<=hi;

function joinPress(result,seat,pressId){
  const edges=result.edges.filter(x=>x.slot===seat&&x.sent.pressId===pressId);
  const decisions=result.receipts.filter(x=>x.slot===seat&&x.pressId===pressId&&terminal(x));
  if(edges.length!==1||decisions.length!==1||decisions[0].status!=='started'||
    decisions[0].tick<edges[0].tick)return;
  return {edge:edges[0],decision:decisions[0]};
}

function startEvidence(card,r){
  const {a,b,tick}=r.start??{},join=joinPress(r,card.seat,r.pressId);
  if(!join||!a||!b)return null;
  const {decision:d,edge}=join;
  const active=a.inside??a.move;
  const source=card.role==='implement'?'prop_throw':card.source;
  let authorized=d.tick===tick&&d.actionInstance===a.instance&&a.pressId===r.pressId&&
    (d.target==null||d.target===1-card.seat)&&(a.target==null||a.target===1-card.seat);
  let selected=d.move===source&&active===source;
  if(card.role==='implement')selected=selected&&a.implement===card.id;
  if(card.id==='whip')selected=d.move==='whip'&&b.mode==='whipped'&&b.target===card.seat&&
    r.events.some(e=>e.t===tick&&e.type==='whip'&&assigned(e,card.seat));
  if(card.role==='automatic'){
    // A running jump owns the launch. Canyon Press is a later automatic
    // action, so keep it out of the count of directly owned starts.
    authorized=edge.raw.act==='jump'&&edge.raw.run&&d.tick===edge.tick&&d.tick<tick;
    selected=active===source&&r.events.some(e=>e.t===tick&&e.type==='takeoff'&&assigned(e,card.seat));
  }
  return {authorized,selected,pressId:r.pressId,raw:edge.raw,sent:edge.sent,decision:d,
    tick,instance:a.instance,mode:a.mode,action:active??null,implement:a.implement??null,
    reserveDelta:r.before.a.stamina-a.stamina};
}

// Landing damage is additional to the rounded event loss. Recompute it
// from the committed mark using the engine's floor and equipment rules.
function landingLoss(r,change,event){
  const mark=change?.mark;
  if(!change||!Number.isFinite(booked(event)))return 0;
  const match={version:r.opening.rules,tick:change.tick,options:r.opening};
  // A driven contact on a fixed obstacle can cause one separate chip.
  // Portable braces and aerial scenery feedback never earn this allowance.
  if(!mark){
    const drive=r.events.find(e=>e.type==='scenery-hit'&&e.t===event.t&&e.sourceMove===event.move);
    const spec=equipment[drive?.prop];
    if(!spec||event.flight||spec.portable||drive.prop==='pallet')return 0;
    const stats={hp:change.hp-booked(event),poise:change.poise+11*drive.impulse,stamina:change.stamina};
    return Math.round(spec.bonus*.4*damageFactor(match,stats));
  }
  const broken=r.events.find(e=>e.type==='break'&&e.t<=event.t&&e.slot===event.attacker);
  const multiplier=mark.floor==='canvas'?1:mark.floor==='yardTurf'?2:3;
  const extra=broken?(broken.prop==='table'?10:equipment[broken.prop]?.bonus):
    Math.round(multiplier*mark.force);
  // A downed player's own tick may already have capped poise to 55.
  // recordLanding bills before its floor penalty and that recovery cap.
  const stats={hp:change.hp-booked(event),poise:change.poiseBefore,stamina:change.stamina};
  return extra*damageFactor(match,stats);
}

function contactEvidence(card,r){
  const {id,seat,role,source}=card;
  const exact=e=>role==='implement'?e.move==='prop_throw'&&e.moveId===id:e.move===source;
  const by=e=>assigned(e,seat);
  const outcomes=r.events.filter(e=>e.outcome&&by(e));
  const hit=outcomes.filter(exact);
  const finds=(type,test=()=>true)=>r.events.filter(e=>e.type===type&&test(e));
  const issues=[];
  let contacts=hit,landing,expected=r.reply==='guard'?'block':r.reply==='slip'?'evade':
    role==='miss'?'short':'hit',conditional;
  if(['grip-counter','lift-counter','carry-escape','escape'].includes(r.reply)){
    const type=r.reply.endsWith('escape')?'escape':'reversal';
    contacts=finds(type,e=>assigned(e,1-seat));
    expected=type;
    if(outcomes.length||total(r)!==0)issues.push('counter-damage');
  }else if(r.reply==='roll'){
    contacts=outcomes.filter(e=>e.move===id&&e.outcome==='evade');
    if(!contacts.length)contacts=finds('escape',e=>e.mat&&e.move===id&&assigned(e,1-seat));
    expected=contacts[0]?.type==='escape'?'escape':'evade';
    if(total(r)!==0)issues.push('escape-damage');
  }else if(id==='whip'){
    contacts=finds('rope',e=>assigned(e,1-seat)&&e.contact?.surface==='rope');
    expected='rope';
    if(total(r)!==0)issues.push('rope-damage');
  }else if(['leg_drag','hair_drag'].includes(id)){
    contacts=finds('grip',e=>by(e)&&e.mat&&e.move===id);
    expected='grip';
    if(total(r)!==0)issues.push('grip-damage');
  }else if(role==='transfer'&&!r.reply){
    contacts=finds('lift',e=>by(e)&&e.aerialCatch);
    expected='lift';
    landing=outcomes[0];
    if(outcomes.length!==1||landing?.move!=='quarry_spinebuster'||landing.outcome!=='hit'||
       !(landing.t>contacts[0]?.t))issues.push('catch-landing');
  }else if(outcomes.length!==1)issues.push('outcome-count');
  if(role==='conditional'){
    const surface=r.events.filter(e=>e.moveId===id&&by(e));
    if(r.reply){
      if(surface.length)issues.push('surface-after-defense');
    }else{
      const strikes=['slam','leap'].includes(card.verb),e=surface[0],cause=hit[0];
      if(surface.length!==1||!cause||e?.prop!==card.piece||e.type!==(strikes?'scenery-hit':'break')||
          (strikes?e.sourceMove!==cause.move||cause.t>e.t:
          landingObstacle(r.events,cause)?.kind!==gearFamily(card.piece).replace(/(Left|Right)$/,'')))
        issues.push('conditional-source');
      conditional=e;
    }
  }
  const contact=contacts[0],outcome=contact?.outcome??contact?.type;
  if(card.kind==='held'||role==='carrier'){
    const pickup=r.setupEvents.filter(e=>e.slot===seat&&e.type==='pickup');
    const launch=finds(card.verb==='hurl'?'gear-throw':'gear-swing',e=>by(e)&&e.prop===card.piece);
    if(pickup.length!==1||pickup[0].t>r.before?.tick||r.before?.custody!==card.piece||
       launch.length!==1||!between(launch[0].t,r.start?.tick,contact?.t)||!(launch[0].n<contact?.n))
      issues.push('custody');
  }
  if(contacts.length!==1||outcome!==expected||!between(contact?.t,r.replyTick??r.start?.tick,r.recovered?.tick))
    issues.push('contact');
  const damaging=landing??contact;
  const loss=total(r),change=r.changes.find(c=>c.tick===damaging?.t);
  let surfaceLoss=0;
  if(['hit','block'].includes(damaging?.outcome)){
    surfaceLoss=landingLoss(r,change,damaging);
    const billed=booked(damaging);
    if(!Number.isFinite(billed)||billed<0||!Number.isFinite(surfaceLoss)||
       Math.abs(loss-billed-surfaceLoss)>.012||r.changes.some(c=>c.loss&&c.tick!==damaging.t)||
       (damaging.outcome==='hit'&&loss<=0))issues.push('damage-accounting');
  }else if(loss!==0)issues.push('unexpected-damage');
  if(r.reply&&!r.replyTick)issues.push('missing-reply');
  return {issues,contact:contact&&{n:contact.n,tick:contact.t,outcome,move:contact.move??null,
      reaction:contact.actors?.[1]},landingTick:landing?.t,conditionalTick:conditional?.t,loss,surfaceLoss};
}

export function auditBranch(card,result){
  const r=result,issues=[];
  if(r.hold)issues.push(r.hold);
  if(!r.authority||r.authority!==r.replay)issues.push('replay');
  const start=startEvidence(card,r),early=['grip-counter','carry-escape'].includes(r.reply);
  if(card.role==='comparison')issues.push('comparison-only');
  else if(!early&&(!start?.authorized||!start.selected))issues.push('start-identity');
  else if(early&&r.start)issues.push('start-before-denial');
  const next=joinPress(r,card.seat,r.next?.pressId);
  if(!r.recovered||r.recovered.a.mode!=='ready'||r.recovered.b.mode!=='ready'||
    !next||next.edge.raw.act!=='punch'||r.next.tick!==r.recovered.tick+2||
    r.next.a.mode!=='attack'||r.next.a.pressId!==r.next.pressId||
    next.decision.tick!==r.next.tick||next.decision.actionInstance!==r.next.a.instance||
    next.decision.move!==r.next.a.move||!(r.next.a.instance>r.recovered.a.instance))
    issues.push('recovery');
  const response=card.role==='comparison'?{issues:[],loss:total(r)}:contactEvidence(card,r);
  const events=[...r.setupEvents,...r.events];
  if(events.some((e,i)=>!Number.isSafeInteger(e.n)||e.n!==(i?events[i-1].n:0)+1||
      !between(e.t,i?events[i-1].t:1,r.ticks)))issues.push('event-order');
  if(r.events.some(e=>e.pairRecovery))issues.push('broken-pair');
  if(r.edges.some(edge=>r.receipts.filter(row=>edge.slot===row.slot&&
    edge.sent.pressId===row.pressId&&terminal(row)).length!==1))issues.push('edge-disposition');
  return {...response,start,issues:[...issues,...response.issues]};
}

const prefix=(r,tick)=>r.tape.filter(row=>row.tick<=tick)
  .map(row=>({...row,count:Math.min(row.count,tick+1-row.tick)}));
export function commonOpening(clean,reply){
  const key=reply.reply==='grip-counter'?'grip':reply.reply==='carry-escape'?'carry':'shared',point=clean[key];
  return !!point&&clean.origin===reply.origin&&isDeepStrictEqual(point,reply[key])&&
    isDeepStrictEqual(prefix(clean,reply.replyTick-1),prefix(reply,reply.replyTick-1))&&
    reply.replyTick>point.tick;
}

export function analyzeContext(card,clean,reply){
  const main=auditBranch(card,clean),defense=reply&&auditBranch(card,reply);
  const issues=main.issues.slice(),expected=replyTo(card,clean);
  if(expected&&(!reply||reply.reply!==expected))issues.push('missing-defense');
  if(reply){
    issues.push(...defense.issues.map(e=>'defense-'+e));
    if(!commonOpening(clean,reply))issues.push('different-opening');
    if(reply.reply==='guard'&&!(defense.loss<main.loss))issues.push('guard-mitigation');
  }
  return {main,defense,issues:[...new Set(issues)]};
}

export function measureContext(card){
  const clean=playContext(card);
  const strategy=replyTo(card,clean);
  const reply=strategy?playContext(card,strategy):null;
  return {card,clean,reply,analysis:JSON.parse(JSON.stringify(analyzeContext(card,clean,reply)))};
}

export function verifySample(card,sample,replay=false){
  if(!isDeepStrictEqual(sample.card,card)||sample.clean.reply!==null||
     (sample.reply?.reply??null)!==replyTo(card,sample.clean)||
     !isDeepStrictEqual(sample.analysis,JSON.parse(JSON.stringify(analyzeContext(card,sample.clean,sample.reply)))))
    throw Error('Different context schedule or evidence.');
  if(replay){
    verifyContext(card,sample.clean);
    if(sample.reply)verifyContext(card,sample.reply);
  }
}
