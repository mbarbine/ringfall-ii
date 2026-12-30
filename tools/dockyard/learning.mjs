// Node-only admission. A digest authenticates bytes relative to a separate
// trusted review record. An untrusted upload alone cannot grant consent.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fittedActor} from '../grip-continuity.mjs';
import {takeHolds} from '../../src/motion-lab-matching.js';
import {decodeTake} from './take.js';
import {finish,bakeBase,fitTrack} from './native.js';
import {verifyPlayback} from './review.mjs';

const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const identity=ep=>digest(ep.frames.map(f=>[f.commands,f.events,f.match]));
export function evaluateTake(take){
  const {ep,guide,summary}=take;
  const baseline=identity(ep),actors=ep.options.ids.map(fittedActor);
  try{
    const base=finish(bakeBase(ep,actors));
    const track=finish(fitTrack(ep,base,guide));
    const playback=verifyPlayback(ep,track);
    const holds=takeHolds(take,track);
    if(identity(ep)!==baseline)throw Error('Motion fit changed authority.');
    const hand=track.surfaces.summary.carry;
    const projections=track.frames.flatMap(f=>f.projection?[f.projection]:[]);
    const mean=key=>projections.length?projections.reduce((v,p)=>v+p[key],0)/projections.length:null;
    return {sha256:take.sha256,authoritySha256:baseline,marks:ep.marks,summary,playback,holds,
      sourceGroup:take.header.views[0].sha256,expiresAt:take.header.expiresAt,
      peakGripGapM:hand?.afterMaxM??null,peakSolePenetrationM:track.metrics.support.penetrationM,
      beforeGripGapM:hand?.beforeMaxM??null,engineRmsPx:mean('engineRmsPx'),retargetRmsPx:mean('retargetRmsPx'),
      projectionTicks:projections.length,guideActorTicks:track.metrics.guideActorTicks,
      contacts:track.surfaces.summary,unresolved:track.comparison.unresolved,
      approval:'pending',canPublish:false};
  }finally{for(const actor of actors)actor.release();}
}

export function validatePermit(take,permit,now=Date.now()){
  const h=take.header;
  if(h.scope!=='review-practice-learning'||!permit||permit.reviewed!==true||
    permit.trainingApproved!==true||permit.sha256!==take.sha256||
    permit.sourceGroup!==h.views[0].sha256||permit.rightsRef!==h.rightsRef||
    !['development','holdout'].includes(permit.split)||permit.expiresAt!==h.expiresAt||
    !(now<Date.parse(h.expiresAt)))throw Error('Missing, mismatched or expired learning permit.');
}

export async function learningSummary(artifact,permit){
  const take=await decodeTake(artifact);
  const grant=structuredClone(permit);
  validatePermit(take,grant);
  const {header:h,ep}=take;
  if(h.revision!==execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim())
    throw Error('Recompile on the matching learning checkout.');
  const report=evaluateTake(take);
  validatePermit(take,grant);
  // Only the observed timing and quality are exported. Never treat the
  // inherited game hand crossings as positive contact supervision.
  if(report.holds.length||report.peakGripGapM===null||report.summary.confidence<.7||
    report.guideActorTicks<10||report.projectionTicks<.85*ep.both||
    h.source==='authorized-video'&&(Object.keys(report.unresolved.interiorHands).length||
      Object.keys(report.unresolved.crossingPairs).length||
      report.unresolved.handoffs.length||report.retargetRmsPx>report.engineRmsPx))
    throw Error('Learning held by reconstruction or physical review.');
  // A phase cue is an operator assertion. Its decoded time is different
  // from the authority tick used for the fitted presentation.
  const tick=label=>{
    const t=ep.marks.find(m=>m.label===label).tick;
    return Math.round(60*take.guide.frames[t].time);
  };
  return {schema:1,action:h.action,source:h.source,sha256:take.sha256,sourceGroup:report.sourceGroup,
    split:grant.split,trainingEligible:true,hz:60,gripTick:tick('Tie-up'),liftTick:tick('Lift'),
    impactTick:tick('Impact'),recoveryTick:tick('Both ready'),confidence:report.summary.confidence,
    peakGripGapM:report.peakGripGapM,peakSolePenetrationM:report.peakSolePenetrationM};
}
