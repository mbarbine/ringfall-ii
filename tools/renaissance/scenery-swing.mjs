// Preserve the published scenery routes and qualification checks. This
// separate offline study addresses one component, the receiver's swing
// boot, only when the ordinary controls actually produce the same receipt.
import {poseCard} from '../../src/ensemble.js';
import {fittedActor,preload} from '../grip-continuity.mjs';
import {hash,json} from '../dockyard/workspace.mjs';
import {replayScenery,verifyScenery} from './scenery-drive.mjs';
import {sceneryMesh} from './scenery-mesh.mjs';
import {measureRecoil,recoilGoal} from './scenery-recoil.mjs';
import {angleSchedule,recoilRow} from './scenery-recoil-job.mjs';
import {bounds} from './scenery-recoil-solve.mjs';
import {posedSkin,posteriorGap,bootGap,fixtureSurface,crossings} from './scenery-recoil-geometry.mjs';
import {limits,swingPhase,swingPath,withSwing} from './scenery-swing-rig.mjs';
import {allSurfaces,bootBounds,sweep,changes,completeRig} from './scenery-swing-mesh.mjs';

export const swingSchedule=angleSchedule.filter(r=>/^env_case_(slam|leap)-left-/.test(r.preset));
if(swingSchedule.length!==12)throw Error('Requalify the left case approaches.');
const digest=value=>hash(json(value));
const dist=(a,b)=>Math.hypot(...a.map((n,i)=>n-b[i]));
const boneDigest=actor=>digest(Object.values(actor.bones).map(b=>b.matrixWorld.elements));
const poseDigest=(a,locked=false)=>digest([a.root.matrixWorld.elements,a.pivot.matrixWorld.elements,
  ...Object.entries(a.bones).filter(([name])=>!locked||!/^left(Thigh|Shin|Foot|Toe)/.test(name))
    .map(([,b])=>b.matrixWorld.elements)]);

async function visit(sample,goal,observe){
  const {card,clean}=sample,{source,event}=goal;
  const first=Math.max(0,clean.path.at(-1).tick-4),actors=[];
  const item=await sceneryMesh(card.piece);
  await preload(card.opts.ids);
  let visited=0;
  try{
    for(const id of card.opts.ids)actors.push(fittedActor(id));
    const authority=replayScenery(card,clean,m=>{
      if(m.tick<first)return;
      poseCard(actors,m);
      for(const a of actors)a.root.updateMatrixWorld(true);
      const geometry=item.draw(m,actors);
      if(m.tick<source.t-1||m.tick>event.t+2)return;
      if(geometry.debris||geometry.roots.length!==1||m.players.some((p,i)=>p.id!==card.opts.ids[i]))
        throw Error('Unexpected article or opponent in swing interval.');
      if(m.tick===source.t&&!m.events.some(e=>e.n===source.n&&e.move===source.move&&e.outcome==='hit')||
         m.tick===event.t&&!m.events.some(e=>e.n===event.n&&e.moveId===card.id&&e.prop===card.piece))
        throw Error('Changed strike or scenery clock.');
      observe(m,actors[card.seat],actors[1-card.seat],item.group);
      visited++;
    });
    if(authority!==clean.authority||visited!==event.t-source.t+4)throw Error('Incomplete swing replay.');
  }finally{
    for(const a of actors)a.release();
    item.dispose();
  }
}

// The planner sees only the original primary foot and the near face of
// the actual case. Never use this approximation to score the result.
async function survey(sample,goal,fit){
  const rows=[];
  await visit(sample,goal,(m,owner,receiver,group)=>{
    const body=posedSkin(receiver),article=fixtureSurface(group);
    const fixed=fit.frames[rows.length];
    if(m.tick<=goal.event.t+1&&(fixed?.tick!==m.tick||
       fixed.owner!==boneDigest(owner)||fixed.receiver!==boneDigest(receiver)||
       digest(bootGap(body,article))!==digest(fixed.boot)))
      throw Error('Original recoil or boot changed.');
    const foot=body.boots.filter(i=>body.weights[i].name.startsWith('left'));
    if(!foot.length)throw Error('Missing left foot.');
    const phase=swingPhase(receiver,m.players[goal.event.target],m.tick,goal.source,goal.event);
    const marginM=article.box.min.x-Math.max(...foot.map(i=>body.vertices[i].x));
    rows.push({...phase,marginM,owner:poseDigest(owner),receiver:poseDigest(receiver),
      fixture:digest(article.vertices.map(v=>v.toArray()))});
  });
  return rows;
}

function frameIssue(row,issues){
  const {body,legs,phase,deltaM,after,check}=row;
  if(deltaM&&!phase.movable)issues.add('locked-stance');
  if(after.planeM<limits.clearanceM)issues.add('boot-envelope');
  if(check.fixture.after)issues.add('fixture-crossing');
  if(check.limb.added||check.pair.added)issues.add('new-intersection');
  // A blended vertex can carry a trace of weight from the opposite leg.
  // Bone anchors are compared exactly, mesh drift against the existing
  // stance limit on every support vertex, including the boot uppers.
  if(check.supportM>bounds.soleM)issues.add('support-drift');
  if(check.nearby?.nearest?.gapM<=0)issues.add('other-fixture');
  if(check.floorLossM>bounds.soleM)issues.add('below-stance');
  if(legs.errorM>limits.ankleErrorM||legs.turnRad>limits.turnErrorRad||
     legs.segmentM>limits.segmentErrorM||Math.hypot(...legs.kneeDeltaM)>limits.kneeM)issues.add('leg-limits');
  if(Math.abs(after.floorM-row.before.floorM)>limits.floorDriftM)issues.add('sole-height');
  if(!body.boot||body.boot.gapM<limits.clearanceM)issues.add('primary-boot');
}

// Regenerate from the bell with new fitted clones. Compare all visible
// surfaces against the original trajectory. No approximation from the
// planning pass, changed skeleton or inferred contact can stand in here.
async function audit(sample,goal,reference,path){
  const frames=[],issues=new Set();
  let previous;
  const meshes={};
  await visit(sample,goal,(m,owner,receiver,group)=>{
    const i=frames.length,original=reference[i],distance=path[i];
    const phase=swingPhase(receiver,m.players[goal.event.target],m.tick,goal.source,goal.event);
    const locked=poseDigest(receiver,true);
    if(phase.tick!==original.tick||phase.liftM!==original.liftM||dist(phase.ankleM,original.ankleM)>1e-10||
      poseDigest(owner)!==original.owner||poseDigest(receiver)!==original.receiver)
      throw Error('Reference rig drift.');
    const article=allSurfaces(group),before=allSurfaces(receiver.root);
    if(digest(article.vertices.map(v=>v.toArray()))!==original.fixture)throw Error('Changed fixture pose.');
    const partner=allSurfaces(owner.root);
    if(!completeRig(partner.meshes)||!completeRig(before.meshes))
      throw Error('Incomplete fitted actor layers.');
    const manifest={receiver:before.meshes,owner:partner.meshes,article:article.meshes};
    const visible=digest(manifest);
    meshes[visible]=manifest;
    const row=withSwing(receiver,distance,legs=>{
      if(poseDigest(receiver,true)!==locked||poseDigest(owner)!==original.owner)
        throw Error('Swing changed protected joints.');
      const body=distance?allSurfaces(receiver.root):before;
      const primary=posedSkin(receiver,goal.axis);
      const evidence={back:posteriorGap(primary,article),boot:bootGap(primary,article)};
      const check=distance?changes(before,body,partner,article,m,goal.event):unchanged(before,article);
      const result={tick:m.tick,phase,deltaM:distance,body:evidence,legs,visible,
        before:bootBounds(before,article),after:bootBounds(body,article),check,
        pose:poseDigest(receiver),reference:original.receiver,protected:locked,
        owner:original.owner,article:original.fixture};
      const current={body,article,legs,deltaM:distance,before,phase};
      if(previous){
        const sweepRow=sweep(previous,current);
        const raw=sweep({body:previous.before,article:previous.article},{body:before,article});
        result.sweep={...sweepRow,ankleMps:60*dist(previous.legs.ankleM,legs.ankleM),
          referenceVertexMps:raw.peakVertexMps,referenceAnkleMps:60*dist(previous.phase.ankleM,phase.ankleM),
          kneeStepM:dist(previous.legs.kneeDeltaM,legs.kneeDeltaM),
          stepM:Math.abs(distance-previous.deltaM)};
        if(sweepRow.clearanceM<limits.clearanceM)issues.add('swept-boot');
        if((distance||previous.deltaM)&&(result.sweep.ankleMps>limits.ankleSpeedMps+1e-8||
          result.sweep.peakVertexMps>limits.vertexSpeedMps||result.sweep.kneeStepM>limits.kneeStepM||
          result.sweep.stepM>limits.stepM+1e-8))issues.add('speed');
      }
      previous=current;
      return result;
    });
    if(poseDigest(receiver)!==original.receiver||poseDigest(owner)!==original.owner)
      throw Error('The swing escaped its fitted sample.');
    frameIssue(row,issues);
    frames.push(row);
  });
  if(frames.length!==path.length||frames[0].deltaM||frames.at(-1).deltaM||
     frames.some(f=>(f.tick<=goal.source.t||f.tick>=goal.event.t)&&f.deltaM))issues.add('phase');
  const peak=k=>Math.max(...frames.slice(1).map(f=>f.sweep[k]));
  if(peak('ankleMps')>peak('referenceAnkleMps')+1e-8||
    peak('peakVertexMps')>peak('referenceVertexMps')+1e-8)issues.add('higher-peak-speed');
  return {frames,meshes,issues:[...issues]};
}

function unchanged(body,article){
  const cuts=crossings(body,article).size;
  return {fixture:{before:cuts,after:cuts,added:0},supportM:0,floorLossM:0,
    limb:{added:0},pair:{added:0},affectedTriangles:0};
}

export async function measureSwing(sample){
  const {card,preset}=sample;
  if(!swingSchedule.some(r=>r.id===card.id&&r.seat===card.seat&&r.preset===preset))
    throw Error('Choose an existing left case receipt.');
  verifyScenery(card,sample,false,preset);
  const goal=recoilGoal(sample),fit=await measureRecoil(sample);
  const inherited=recoilRow(card,sample,fit,preset),{event}=goal;
  const original=fit.frames.find(f=>f.tick===event.t);
  const remaining=new Set(inherited.issues);
  if(!original.back||original.back.gapM>bounds.patchM)remaining.add('posterior-gap');
  const result={id:card.id,seat:card.seat,preset,origin:digest(sample),inherited,
    source:fit.base,guard:fit.guard,models:fit.models,fixture:fit.fixture,status:'held',
    remaining:[...remaining],swing:'held',issues:[]};
  result.baseline=fit.frames.map(({tick,boot,bootCrossings,back})=>({tick,boot,bootCrossings,back}));
  const rows=await survey(sample,goal,fit),failed=new Set();
  const locked=rows.filter(r=>!r.movable);
  result.window=rows.map(r=>({tick:r.tick,liftM:r.liftM,movable:r.movable,
    needM:Math.max(0,limits.clearanceM-r.marginM),
    budgetM:Math.min(limits.displacementM,...locked.map(s=>limits.stepM*Math.abs(s.tick-r.tick)))}));
  const tooFar=result.window.filter(r=>r.needM>r.budgetM);
  const modes=inherited.bootCatches.length&&!tooFar.length?[.012,.018,.024,.032,.006]:[];
  for(const margin of modes){
    const path=swingPath(rows.map(r=>({...r,minimumM:Math.max(0,margin-r.marginM)})));
    if(!path){failed.add('motion-budget');continue;}
    if(!path.some(Boolean)){failed.add('unresolved-boot');continue;}
    const checked=await audit(sample,goal,rows,path);
    const impact=checked.frames.find(f=>f.tick===event.t);
    if(!impact.body.back||!original.back||digest(impact.body.back)!==digest(original.back))
      checked.issues.push('body-witness-drift');
    if(checked.issues.length){
      for(const issue of checked.issues)failed.add(issue);
      continue;
    }
    remaining.delete('boot-catch');
    return {...result,swing:'cleared',remaining:[...remaining],frames:checked.frames,meshes:checked.meshes};
  }
  // Negative controls and infeasible paths receive the same complete
  // reference measurement, never an invented adjusted pose.
  const reference=await audit(sample,goal,rows,rows.map(()=>0));
  for(const row of tooFar)failed.add(row.movable?'motion-budget':'locked-stance');
  return {...result,swing:inherited.bootCatches.length?'held':'control',
    reference:reference.frames,meshes:reference.meshes,referenceIssues:reference.issues,issues:[...failed]};
}
