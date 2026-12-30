// Offline conditional strike study. A foot or leg touching the prop never
// stands in for the driven body. There is no runtime import of this module.
import {isDeepStrictEqual} from 'node:util';
import {Vector3} from 'three';
import {poseCard} from '../../src/ensemble.js';
import {equipment} from '../../src/environment.js';
import {tableGap,tableOnFloor,tableSize} from '../../src/table.js';
import {fittedActor} from '../grip-continuity.mjs';
import {rigSample} from '../standing-strike-audit.mjs';
import {hash,json} from '../dockyard/workspace.mjs';
import {fixture,sceneryIds} from './scenery-approach.mjs';
import {sceneryRow,witnessed} from './scenery.mjs';
import {replayScenery,verifyScenery} from './scenery-drive.mjs';
import {fitScenery} from './scenery-fit.mjs';
import {sceneryMesh,skinToFixture} from './scenery-mesh.mjs';
import {posedSkin,fixtureSurface,posteriorGap,bootGap,crossingDelta,crossings,fixtureCuts,limbCrossings}
  from './scenery-recoil-geometry.mjs';
import {withBrace} from './scenery-recoil-rig.mjs';
import {bounds,recoilOffset,solveRecoil,windowFor,supportIssues,soleChange} from './scenery-recoil-solve.mjs';

export const recoilIds=sceneryIds.filter(id=>/_(slam|leap)$/.test(id));
if(recoilIds.length!==20)throw Error('Requalify the scenery strike inventory.');

export function recoilGoal(sample){
  const {card,clean,reply,analysis}=sample,{id,seat,piece,verb}=card;
  if(!recoilIds.includes(id))throw Error('Expected a driven scenery strike.');
  const row=sceneryRow(sample);
  const source=clean.events.find(e=>e.n===analysis.main.contact?.n);
  const event=clean.events.find(e=>e.moveId===id);
  const move=verb==='slam'?'side_kick':'split_boot_kick';
  if(!witnessed(row)||reply.reply!=='guard'||!source||!event||source.move!==move||
     source.outcome!=='hit'||source.attacker!==seat||source.defender!==1-seat||
     source.t!==row.clean.contact||source.t>event.t||source.zone!=='body'||
     event.sourceMove!==move||event.prop!==piece||event.zone!==source.zone||
     event.type!=='scenery-hit'||!Number.isFinite(event.axis))
    throw Error('Expected a supported body strike and matching scenery receipt.');
  const axis=new Vector3(Math.sin(event.axis),0,Math.cos(event.axis));
  return {row,source,event,axis};
}

const digest=value=>hash(json(value));
const mm=x=>Math.round(x*1000);
const at=(fit,tick)=>fit.frames[tick-fit.first];
const sampleMm=actor=>Object.fromEntries(Object.entries(rigSample(actor)).map(([k,v])=>[k,v.map(mm)]));
const matrixDigest=actor=>digest(Object.values(actor.bones).map(b=>b.matrixWorld.elements));
function localPose(receiver){
  const legs=receiver.contacts.map(({leg,side})=>({side,
    rotations:[leg.upper,leg.lower,leg.tip].map(b=>b.quaternion.toArray())}));
  const pivotM=receiver.pivot.position.toArray();
  if(!pivotM.every(Number.isFinite)||legs.some(l=>l.rotations.some(q=>
    !q.every(Number.isFinite)||Math.abs(Math.hypot(...q)-1)>1e-6)))
    throw Error('Invalid fitted local pose.');
  return {pivotM,legs,digest:matrixDigest(receiver)};
}

function sourceIssues(fit,move,kind){
  const boots=fit.contact?.boots;
  if(!boots||boots.length!==(move==='split_boot_kick'?2:1)||fit.contact.move!==move||
    fit.contact.outcome!==kind||boots.some(b=>!b.skin||!(b.skin.gapM<=.1)||!(b.jointGapM<=.45))||
    !(fit.attackMm>1&&fit.responseMm>1))return ['inspect-'+kind];
  return [];
}

// Rebuild each observation on a fresh pair with the same history as the
// regular fitted audit. A different source, recovery, fixture or frame
// invalidates the run even when its contact happens to look closer.
async function visit(sample,base,observe,until=sample.clean.ticks){
  const {card,clean}=sample,{seat}=card;
  const actors=[],item=await sceneryMesh(card.piece);
  let count=0;
  try{
    if(!isDeepStrictEqual(base.item,item.asset))throw Error('Changed fixture asset.');
    for(const id of card.opts.ids)actors.push(fittedActor(id));
    const authority=replayScenery(card,clean,m=>{
      if(m.tick<base.first||m.tick>until)return;
      count++;
      poseCard(actors,m);
      actors.forEach(actor=>actor.root.updateMatrixWorld(true));
      const geometry=item.draw(m,actors),frame=at(base,m.tick);
      if(frame?.tick!==m.tick||!isDeepStrictEqual(geometry,frame.geometry)||
         !isDeepStrictEqual(frame.bodies,actors.map(sampleMm)))
        throw Error('Changed reference pose or scenery.');
      observe(m,actors[seat],actors[1-seat],item.group);
    });
    if(authority!==base.authority||count!==until-base.first+1)throw Error('Incomplete recoil replay.');
  }finally{
    for(const actor of actors)actor.release();
    item.dispose();
  }
}

async function original(sample,base,goal,timing){
  const {axis,source,event}=goal;
  const frames=[];
  let solution;
  await visit(sample,base,(m,owner,receiver,group)=>{
    const tick=m.tick;
    if(tick<source.t-1||tick>event.t+1)return;
    const skin=posedSkin(receiver,axis),surface=fixtureSurface(group);
    const f=m.players[event.target],o=fixture(m,event.prop),spec=equipment[event.prop];
    const footprintM=event.prop==='table'?tableGap(o,f):
      Math.hypot(Math.max(0,Math.abs(f.x-o.x)-spec.rx),Math.max(0,Math.abs(f.z-o.z)-spec.rz));
    const back=posteriorGap(skin,surface),boot=bootGap(skin,surface);
    const closest=base.measurements.find(f=>f.tick===tick)?.skin;
    if(!boot)throw Error('Missing original boot surface.');
    const cuts=fixtureCuts(skin,surface);
    frames.push({tick,back,boot,closest,crossings:cuts.total,bootCrossings:cuts.boots,
      rootXZ:[f.x,f.z],fixtureXZ:[o.x,o.z],footprintM,brace:f.reaction?.brace??null,
      receiver:matrixDigest(receiver),owner:matrixDigest(owner)});
    if(tick===event.t){
      if(!closest||!isDeepStrictEqual(closest,skinToFixture(receiver,group))||
         base.transition.serial!==event.n||base.contact.serial!==source.n)
        throw Error('Changed original scenery witness.');
      solution=solveRecoil(receiver,skin,surface,axis,timing);
      if(frames.at(-1).receiver!==matrixDigest(receiver))throw Error('Search changed the reference rig.');
    }
  },event.t+1);
  if(!solution||frames.length!==timing.lag+3)throw Error('Incomplete recoil window.');
  return {frames,solution};
}

// Reject a shift whose fitted body bounds could enter another fixture's
// floor envelope. The detailed triangle test is for the selected article.
function adjacent(m,event,before,after){
  const v=m.players[event.target],box=before.box.clone().union(after.box);
  const others=m.objects.filter(o=>o.kind!==event.prop&&o.outside===v.outside&&
    o.owner==null&&!o.flight&&o.brokenAt==null);
  if(event.prop!=='table'&&tableOnFloor(m,v))others.push({...m.table,kind:'table'});
  let nearest=null;
  for(const {kind,x,z} of others){
    const r=kind==='table'?Math.hypot(tableSize.width,tableSize.depth)/2:
      Math.hypot(equipment[kind].rx,equipment[kind].rz);
    const gapM=Math.hypot(Math.max(0,box.min.x-x,x-box.max.x),Math.max(0,box.min.z-z,z-box.max.z))-r;
    if(!Number.isFinite(gapM))throw Error('Unbounded secondary surface.');
    if(!nearest||gapM<nearest.gapM)nearest={kind,gapM};
  }
  return nearest;
}

function adjustment(receiver,owner,group,axis,offset,m,event){
  const impact=m.tick===event.t;
  const before=posedSkin(receiver,axis),other=posedSkin(owner),surface=fixtureSurface(group);
  return withBrace(receiver,offset,legs=>{
    const after=posedSkin(receiver,axis);
    const pair=crossingDelta(crossings(other,before),crossings(other,after));
    const fixture=crossingDelta(crossings(before,surface),crossings(after,surface));
    const self=crossingDelta(limbCrossings(before),limbCrossings(after));
    const otherFixture=adjacent(m,event,before,after);
    const soles=soleChange(before,after);
    const back=posteriorGap(after,surface),boot=bootGap(after,surface);
    const closest=impact?skinToFixture(receiver,group):null;
    const issues=supportIssues(legs);
    if(soles.some(s=>s.movedM>bounds.soleM))issues.push('sole');
    if(after.box.min.y<before.box.min.y-bounds.soleM)issues.push('below-stance');
    if(pair.added||fixture.added||self.added)issues.push('new-crossing');
    if(otherFixture?.gapM<=0)issues.push('other-fixture');
    if(fixture.after)issues.push('fixture-crossing');
    if(!boot||!back)issues.push('missing-region');
    if(impact&&(!(back?.gapM<=bounds.patchM)||!(closest?.gapM<=bounds.patchM)))issues.push('impact-gap');
    if(!impact&&back?.gapM<=bounds.patchM)issues.push('wrong-impact-tick');
    if(boot?.gapM<=bounds.patchM)issues.push('boot-catch');
    return {offsetM:offset.toArray(),body:rigSample(receiver),pose:localPose(receiver),legs,soles,pair,fixture,self,otherFixture,
      back,boot,closest,issues};
  });
}

async function verifyMotion(sample,goal,base,frames,plan){
  const {source,event,axis}=goal,changes=[],issues=[];
  let previous=new Vector3(),peakM=0,peakKneeM=0;
  const knees=[new Vector3(),new Vector3()];
  await visit(sample,base,(m,owner,receiver,group)=>{
    const tick=m.tick,original=frames.find(f=>f.tick===tick);
    const ownerBefore=matrixDigest(owner),before=matrixDigest(receiver);
    if(original&&(ownerBefore!==original.owner||before!==original.receiver))
      throw Error('Changed baseline actor transform.');
    const offset=recoilOffset(plan,tick);
    peakM=Math.max(peakM,offset.distanceTo(previous));
    previous=offset;
    if(!offset.lengthSq()){
      if(tick===plan.end)peakKneeM=Math.max(peakKneeM,...knees.map(k=>k.length()));
      return;
    }
    const f=m.players[event.target];
    if(tick<=source.t||tick>=plan.end||f.mode!=='stun'||f.reaction?.t!==source.t)
      issues.push('outside-reaction');
    const row=adjustment(receiver,owner,group,axis,offset,m,event);
    if(matrixDigest(receiver)!==before||matrixDigest(owner)!==ownerBefore)
      throw Error('Recoil escaped its presentation sample.');
    changes.push({tick,...row});
    for(const [i,leg] of row.legs.entries()){
      const delta=new Vector3().fromArray(leg.kneeM).sub(new Vector3().fromArray(leg.beforeKneeM));
      peakKneeM=Math.max(peakKneeM,knees[i].distanceTo(delta));
      knees[i].copy(delta);
    }
    issues.push(...row.issues);
  });
  if(peakM>bounds.stepM+1e-10||previous.lengthSq()||changes.length!==plan.end-plan.start-1||
     !changes.some(f=>f.tick===event.t))issues.push('timing');
  if(peakKneeM>bounds.kneeStepM)issues.push('knee-step');
  return {changes,peakM,peakKneeM,issues:[...new Set(issues)]};
}

function reference(fit){
  return {digest:digest(fit),authority:fit.authority,contact:fit.contact,transition:fit.transition,
    frames:fit.frames.length,first:fit.first,last:fit.frames.at(-1).tick,
    attackMm:fit.attackMm,responseMm:fit.responseMm,issues:fit.issues};
}

export async function measureRecoil(sample){
  const {card,clean,reply,analysis}=sample;
  verifyScenery(card,sample,false,sample.preset);
  const goal=recoilGoal(sample),{source,event,row}=goal;
  const base=await fitScenery(card,clean,analysis.main);
  const guard=await fitScenery(card,reply,analysis.defense);
  if(base.authority!==clean.authority||guard.authority!==reply.authority||
     base.at!==event.t||guard.transition||!isDeepStrictEqual(guard.models,base.models)||
     !isDeepStrictEqual(guard.item,base.item))throw Error('Changed reference or defensive branch.');
  const timing=windowFor(source,event),{frames,solution}=await original(sample,base,goal,timing);
  const impact=frames.find(f=>f.tick===event.t);
  const issues=[...sourceIssues(base,source.move,'hit'),...sourceIssues(guard,source.move,'block')];
  // Preserve a real boot catch even if a change smaller than the sole
  // tolerance could happen to separate the two triangles.
  if(frames.some(f=>f.boot.gapM<=bounds.patchM||f.bootCrossings))issues.push('boot-catch');
  const result={id:card.id,seat:card.seat,sample:row.digest,models:base.models,fixture:base.item,
    base:reference(base),guard:reference(guard),timing,axis:goal.axis.toArray(),
    frames,ready:at(base,clean.recovered.tick),next:at(base,clean.next.tick),
    gapRateMps:timing.lag&&impact.back?impact.back.gapM*60/timing.lag:null,
    status:'held',issues};
  if(solution.issue){
    issues.push(solution.issue,...(solution.constraints??[]));
    return result;
  }
  const fixed=frames.filter(f=>solution.existing||f.tick<=timing.start||f.tick>=timing.end);
  if(fixed.some(f=>f.tick!==event.t&&f.back?.gapM<=bounds.patchM))issues.push('wrong-impact-tick');
  if(issues.length)return result;
  if(solution.existing)return {...result,status:'existing'};
  const failed=new Set();
  for(const deltaM of solution.options){
    const plan={...timing,deltaM};
    const motion=await verifyMotion(sample,goal,base,frames,plan);
    if(!motion.issues.length)return {...result,status:'candidate',plan,changes:motion.changes,
      peakM:motion.peakM,peakKneeM:motion.peakKneeM};
    for(const issue of motion.issues)failed.add(issue);
  }
  issues.push(...failed);
  return result;
}
