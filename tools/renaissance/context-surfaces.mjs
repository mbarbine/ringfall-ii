// Contact study only. Select the intended surfaces before measuring. A
// nearer unrelated foot or sleeve must not replace the declared target.
import {arcs} from '../../src/infighting.js';
import {contactZone} from '../../src/impact.js';
import {throws} from '../../src/spotbook.js';
import {choreography} from '../../src/movebook.js';
import {skinDistance,patch} from './skin-patches.mjs';

const side=s=>s===-1?'left':s===1?'right':null;
const crosses=new Set(['rail_crossbody','falling_cross','rockslide_cross','canyon_press']);
const ground={
  ground:'Foot',ground_punch:'Hand',ground_head_bop:'both',knee_drop:'Shin',
  standing_stomp:'Foot',seated_kick:'Foot',rolling_elbow:'Forearm',elbow_drop:'Forearm',
  head_plunge:'head',senton:'chest',leg_drop:'Shin'
};
const trunk=['chest','abdomen'];
export function strikePlan({id,kind,category,role},event,{lead,kicking}){
  const {outcome}=event;
  if(!['hit','block'].includes(outcome)||event.move!==id||!side(lead))return null;
  const arm=side(lead),brace=side(-lead),block=outcome==='block';
  const pair=(from,to)=>({from,to});
  if(kind==='inside'&&Object.hasOwn(arcs,id)){
    const arc=arcs[id];
    return [pair(id==='tie_headbutt'?'head':arm+(arc.knee?'Shin':'Hand'),
      block?[brace+'Hand']:arc.zone==='head'?['head']:trunk)];
  }
  if(kind==='perch'){
    const from=id==='aerial_kick'?arm+'Foot':id==='aerial_elbow'?arm+'Forearm':'chest';
    return [pair(from,trunk)];
  }
  if(kind==='mat'&&Object.hasOwn(ground,id)){
    const part=ground[id];
    if(part==='both')return [pair('leftHand',['head']),pair('rightHand',['head'])];
    return [pair(['head','chest'].includes(part)?part:arm+part,trunk)];
  }
  if(category!=='flight'||role==='transfer'||typeof kicking!=='boolean')return null;
  const from=crosses.has(id)?'chest':arm+(id==='spear'?'UpperArm':id==='jumping_knee'?'Shin':
    id==='comet_high_elbow'?'Forearm':kicking?'Foot':'Hand');
  const zone=contactZone(id);
  return [pair(from,id==='spear'?['chest']:block?[brace+(zone==='leg'?'Shin':'Hand')]:
    zone==='head'?['head']:zone==='leg'?['leftShin']:trunk)];
}

// Follow the two declared support surfaces in grip-fit.js. The rear hand
// under the near thigh is not interchangeable with the torso hand.
export function liftPlan(id,lead){
  if(!side(lead))return null;
  const shape=choreography(id),cast=throws[id];
  const grip=cast?.grip??(['bomb','drive'].includes(shape)||id.startsWith('signature_dale')?'seat':
    ['rack','press'].includes(shape)?'rack':'waist');
  if(['sleeve','collar','bridge'].includes(grip)||['lariat','drag','trip'].includes(shape))return null;
  return [-1,1].map(s=>{
    const front=s===(cast?.side??lead);
    const to=grip==='seat'||grip==='rack'&&!front?[side(-s)+'Thigh']:
      grip==='rack'?['chest']:front?trunk:['pelvis','abdomen'];
    return {from:side(s)+'Hand',to};
  });
}

function measure(plan,owner,receiver,tick,projected){
  if(!plan)return null;
  // All candidates remain in the receipt, including a poorly fitted
  // alternative. A two-hand strike always requires two independent rows.
  return plan.map(({from,to})=>to.map(target=>skinDistance(owner,receiver,{from,to:target},tick,projected)));
}

export function submittedStrike(card,owner,receiver,f,event,tick,projected){
  if(!['hit','block'].includes(event.outcome))return null;
  const lead=card.kind==='inside'?f.inside?.side:card.kind==='mat'?owner.matBeat?.side:
    card.kind==='perch'?owner.motion.lead:owner.strikeSide;
  const intent={lead,kicking:!!owner.kickingSide};
  return {intent,patches:measure(strikePlan(card,event,intent),owner,receiver,tick,projected)};
}

export function submittedLift(owner,receiver,id,tick,projected){
  const lead=owner.motion.lead;
  return {lead,patches:measure(liftPlan(id,lead),owner,receiver,tick,projected)};
}

export function submittedLanding(receiver,f,tick,projected){
  // Ring and ringside floor heights follow landing-pose.js. No credit
  // on a raised table, rack or prop. Keep signed distances for inspection.
  const floor=f.outside?-.67:0;
  const regions=['pelvis','chest','leftUpperArm','rightUpperArm'];
  const samples=regions.map(joint=>{
    const points=patch(receiver,joint);
    if(!points.length)return null;
    const q=points.reduce((a,b)=>a.v.y<=b.v.y?a:b);
    return {joint,index:q.i,vertices:points.length,worldM:q.v.toArray(),ndc:projected(q.v),heightM:q.v.y-floor};
  });
  return {tick,floor,samples};
}
