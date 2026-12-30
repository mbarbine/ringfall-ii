// All limits here are additional screens on an offline candidate. They
// neither change the gameplay footprint nor replace the regular fit audit.
import {Vector3} from 'three';
import {tickLimit} from './routes-context-drive.mjs';
import {withBrace} from './scenery-recoil-rig.mjs';
import {posedSkin,posteriorGap,firstBodyContact,crossings} from './scenery-recoil-geometry.mjs';

export const bounds=Object.freeze({
  patchM:.001, displacementM:.19, stepM:.064, descentM:.145, releaseTicks:5,
  ankleM:.001, twistRad:.001, segmentM:.00001, soleM:.002, kneeM:.17, kneeStepM:.08
});

const smooth=x=>x*x*(3-2*x);
const peak=n=>{
  let result=0;
  for(let t=1;t<=n;t++)result=Math.max(result,smooth(t/n)-smooth((t-1)/n));
  return result;
};
export function windowFor(source,event){
  const hit=source.t,at=event.t,lag=at-hit;
  const duration=source.actors[1]?.duration;
  if(![duration,hit,at].every(n=>Number.isSafeInteger(n)&&n>0&&n<=tickLimit)||lag<0)
    throw Error('Invalid recorded recoil timing.');
  // Both airborne boots are still withdrawing on the sample following
  // Split Decision. Retain that complete frame, including both contacts.
  const start=Math.min(at,hit+(source.move==='split_boot_kick'?1:0));
  const end=Math.min(at+bounds.releaseTicks,hit+duration-1);
  const limit=at>start&&end>at?
    Math.min(bounds.displacementM,bounds.stepM/Math.max(peak(at-start),peak(end-at))):0;
  return {hit,start,at,end,lag,limit};
}

export function recoilOffset({start,at,end,deltaM},tick){
  const offset=new Vector3();
  if(tick<=start||tick>=end||!deltaM)return offset;
  const u=tick<=at?(tick-start)/(at-start):(end-tick)/(end-at);
  return offset.fromArray(deltaM).multiplyScalar(smooth(u));
}

export function supportIssues(legs){
  const issues=[];
  if(legs.some(s=>s.ankleM>bounds.ankleM||s.twistRad>bounds.twistRad))issues.push('ankle');
  if(legs.some(s=>s.segmentM>bounds.segmentM))issues.push('leg-length');
  if(legs.some(s=>s.kneeShiftM>bounds.kneeM))issues.push('knee');
  return issues;
}

// Keep individual sole points fixed. A matching ankle alone would miss
// changes in the toe or heel of a boot that blends onto the shin.
export function soleChange(before,after){
  return ['left','right'].map(side=>{
    const indices=before.boots.filter(i=>before.weights[i].name.startsWith(side));
    if(!indices.length)throw Error('Missing fitted boot.');
    const floor=Math.min(...indices.map(i=>before.vertices[i].y));
    const sole=indices.filter(i=>before.vertices[i].y<=floor+.01);
    const movedM=Math.max(...sole.map(i=>before.vertices[i].distanceTo(after.vertices[i])));
    return {side,samples:sole.length,movedM,floorM:floor};
  });
}

// Sample the measured skin again after IK. Bone centers, a proxy capsule
// and the undeformed ray prediction cannot qualify a contact.
export function solveRecoil(receiver,skin,fixture,axis,timing){
  const d=posteriorGap(skin,fixture),{limit,lag}=timing;
  if(!d)return {issue:'no-posterior-patch'};
  if(crossings(skin,fixture).size)return {issue:'existing-fixture-crossing'};
  if(d.gapM<=bounds.patchM)return {existing:true};
  if(!lag)return {issue:'simultaneous-source'};
  if(!limit||d.gapM>limit+bounds.patchM)return {issue:'recoil-budget'};
  const rays=[];
  for(const slope of [0,.16,.32,.5,.75,1,1.25,1.5]){
    const ray=firstBodyContact(skin,fixture,axis,slope,(limit+.02)/Math.hypot(1,slope));
    if(ray)rays.push({...ray,length:ray.travel*Math.hypot(1,slope)});
  }
  rays.sort((a,b)=>a.length-b.length);
  const reasons=new Set(),options=[];
  for(const {length,slope} of rays){
    const direction=new Vector3(axis.x,-slope,axis.z).normalize();
    // The blended pelvis can move differently from its parent joint.
    // Search only on this ray, within the original 60 Hz envelope.
    let low=0,high=Math.min(limit,length+.02,slope?bounds.descentM/-direction.y:Infinity);
    let value=Math.min(high,length-.0005);
    for(let i=0;i<10&&value>0;i++){
      const offset=direction.clone().multiplyScalar(value);
      const trial=withBrace(receiver,offset,legs=>{
        const issues=supportIssues(legs);
        if(issues.length)return {issue:issues[0],shorten:true};
        const body=posedSkin(receiver,axis),distance=posteriorGap(body,fixture);
        if(crossings(body,fixture).size)return {issue:'fixture-crossing',shorten:true};
        if(!distance||distance.gapM>bounds.patchM)return {issue:'skin-gap'};
        if(soleChange(skin,body).some(s=>s.movedM>bounds.soleM))return {issue:'sole',shorten:true};
        return {deltaM:offset.toArray()};
      });
      if(!trial.issue){
        options.push(trial.deltaM);
        break;
      }
      reasons.add(trial.issue);
      if(trial.shorten)high=value;
      else low=value;
      if(high-low<.0002)break;
      value=(low+high)*.5;
    }
    // A supported pose at this instant can still fail at an earlier or
    // later sample. Keep at most two further rays for the full replay.
    if(options.length===3)break;
  }
  if(options.length)return {options};
  return {issue:rays.length?'no-supported-landing':'no-reachable-face',constraints:[...reasons].sort()};
}
