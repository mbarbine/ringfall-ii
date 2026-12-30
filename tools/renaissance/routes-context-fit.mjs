// Pose only after reconstructing the original match, including all setup.
// World-space body samples and family landmarks are not pixel or collision proof.
import {Vector3,Line3} from 'three';
import {preload,fittedActor} from '../grip-continuity.mjs';
import {poseCard} from '../../src/ensemble.js';
import {throwStage} from '../../src/performance.js';
import {supportGrip} from '../../src/grip-fit.js';
import {arcs} from '../../src/infighting.js';
import {articulationFrom,rigSample} from '../standing-strike-audit.mjs';
import {flightLandmarks} from '../flight-landmarks.js';
import {airLandmarks} from '../aerial-landmarks.js';
import {landmarks as groundLandmarks} from '../ground-landmarks.js';
import {digestFile} from '../dockyard/workspace.mjs';
import art from '../../src/data/visuals.json' with {type:'json'};
import {verifyContext} from './routes-context-drive.mjs';
import {openContext} from './routes-context-cards.mjs';

const point=bone=>bone.getWorldPosition(new Vector3());
const mm=v=>Math.round(v*1000);
const coords=v=>v.toArray().map(mm);
const raw=(body)=>Object.fromEntries(Object.entries(body).map(([key,v])=>[key,v.map(mm)]));
function support(owner,receiver,a){
  if(a.mode!=='throw'||a.rear||a.rack)return;
  const stage=throwStage(a);
  if(stage<.32||stage>.49)return;
  const hands=[];
  for(const i of [0,1]){
    const target=new Vector3();
    if(supportGrip(target,owner,receiver,a,i))
      hands.push(mm(target.distanceTo(point(owner.contacts[i].arm.tip))));
  }
  if(hands.length)return hands;
}
function contactSample(card,a,b,f,event){
  if(!['hit','block'].includes(event.outcome))return null;
  if(card.kind==='inside'&&f.inside?.id===card.id){
    const arc=arcs[card.id],side=f.inside.side<0?0:1,limb=a.contacts[side];
    const tip=point(card.id==='tie_headbutt'?a.bones.head:arc.knee?limb.leg.lower:limb.arm.tip);
    const goal=event.outcome==='block'?point(b.contacts[1-side].arm.tip):arc.zone==='head'?point(b.bones.head):
      new Line3(point(b.bones.pelvis),point(b.bones.chest)).closestPointToPoint(tip,true,new Vector3());
    return {kind:'clinch',gap:mm(tip.distanceTo(goal)),tip:coords(tip),target:coords(goal)};
  }
  if(event.outcome!=='hit')return null;
  if(card.kind==='perch')return {kind:'aerial',...airLandmarks(a,b,card.id)};
  if(card.kind==='mat')return {kind:'ground',...groundLandmarks(a,b,card.id)};
  if(card.category==='flight'&&card.role!=='transfer')
    return {kind:'flight',...flightLandmarks(a,b,card.id)};
  return null;
}

export async function fitContext(card,result,audit){
  const early=result.reply==='grip-counter'?result.grip:result.reply==='carry-escape'?result.carry:null;
  if(!audit.contact||(!early&&(!audit.start?.selected||!audit.start.authorized))||result.hold)
    return {skipped:'no-matched-start-and-contact'};
  const {seat}=card,ids=openContext(card).m.options.ids;
  const assets=await Promise.all(ids.map(async id=>{
    const path=art.fighters[id].model;
    return {id,path,sha256:await digestFile('public'+path)};
  }));
  await preload(ids);
  const actors=ids.map(fittedActor),owner=actors[seat],receiver=actors[1-seat];
  const frames=[],issues=[];
  const firstTick=Math.max(0,(early?.tick??audit.start.tick)-4);
  let landmark=null,contact,landing,condition;
  function observe(m){
    if(m.tick<firstTick)return;
    if(m.players.some((f,i)=>f.id!==ids[i]))throw Error('Fitted actor mismatch.');
    const before=JSON.stringify(m);
    poseCard(actors,m);
    actors.forEach(actor=>actor.root.updateMatrixWorld(true));
    const bodies=actors.map(rigSample);
    if(bodies.some(body=>Object.values(body).some(v=>!v.every(Number.isFinite))))throw Error('Invalid fitted pose.');
    const f=m.players[seat];
    const row={tick:m.tick,modes:m.players.map(p=>p.mode),bodies:bodies.map(raw),support:support(owner,receiver,f)};
    if(row.tick===audit.contact.tick){
      const e=m.events.find(event=>event.t===row.tick&&event.n===audit.contact.n);
      if(!e)throw Error('Missing contact in fitted replay.');
      contact={tick:m.tick,serial:e.n,owner:row.bodies[seat],receiver:row.bodies[1-seat]};
      landmark=contactSample(card,owner,receiver,f,e);
    }
    if(row.tick===audit.landingTick)landing=row.tick;
    if(row.tick===audit.conditionalTick){
      const event=m.events.find(e=>e.t===m.tick&&e.moveId===card.id&&e.prop===card.piece);
      if(!event)throw Error('Missing conditional event in fitted replay.');
      const obj=card.piece==='table'?m.table:m.objects.find(o=>o.kind===card.piece);
      condition={tick:m.tick,serial:event.n,piece:event.prop,position:[obj.x,obj.z].map(mm)};
    }
    if(before!==JSON.stringify(m))throw Error('Fitting mutated match authority.');
    frames.push(row);
  }
  try{
    const authority=verifyContext(card,result,observe);
    if(!contact||frames.length!==result.ticks-firstTick+1||frames.some((r,i)=>r.tick!==firstTick+i))
      throw Error('Noncontiguous fitted replay.');
    const motion=(slot,from,to)=>{
      const samples=frames.filter(r=>r.tick>=from&&r.tick<=to).map(r=>r.bodies[slot]);
      return samples.length>=2?articulationFrom(samples[0],samples.slice(1)):null;
    };
    const attack=motion(seat,firstTick,contact.tick),response=motion(1-seat,contact.tick-1,contact.tick+12);
    const supports=frames.flatMap(row=>row.support??[]);
    if(!early&&!(attack>1))issues.push('attacker-articulation');
    if(early&&!(response>1))issues.push('defender-articulation');
    if(['hit','block'].includes(audit.contact.outcome)&&!(response>1))issues.push('receiver-articulation');
    if(landmark?.gap!=null&&(!Number.isFinite(landmark.gap)||landmark.gap>450))issues.push('inspect-landmark');
    return {authority,scope:early?'pre-release':'started',assets,frames,units:'world mm',contact,landing,condition,landmark,
      attack,response,supportSamples:supports.length,maxSupport:supports.length?Math.max(...supports):null,issues};
  }finally{actors.forEach(a=>a.release());}
}
