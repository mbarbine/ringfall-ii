// Observe the literal carry targets before any replacement-arm edits.
// A target, the posed wrist and the palm marker are distinct points.
import {Vector3} from 'three';
import {jointReach} from '../../src/joint-constraints.js';
import {skinPoint} from './skin-volume.js';
import {wristAllowance} from './quality.js';

export function inspectCarryGoal(skin,arm,patch,allowanceM){
  const {goal,goalErrorM}=patch;
  if(patch.name!=='carry'||![-1,1].includes(patch.side)||!Array.isArray(goal)||
      goal.length!==3||!goal.every(Number.isFinite)||!Number.isFinite(goalErrorM)||goalErrorM<0||
      !Number.isFinite(allowanceM)||allowanceM<0)
    throw Error('Expected an original carry wrist goal');
  const point=new Vector3(...goal);
  const shoulder=arm.upper.getWorldPosition(new Vector3());
  const wrist=arm.tip.getWorldPosition(new Vector3());
  const errorM=wrist.distanceTo(point);
  if(!Number.isFinite(errorM)||Math.abs(errorM-goalErrorM)>1e-7)
    throw Error('Carry target and transfer wrist disagree');

  // Only the elbow angle limits at the recorded shoulder. This cannot
  // certify a collision-free reach or the orientation of the hand.
  const spanM=point.distanceTo(shoulder),reachM=jointReach(arm,spanM);
  if(!arm.limits||!Number.isFinite(reachM)||reachM<=0)throw Error('Missing elbow limits');
  const reachErrorM=Math.abs(spanM-reachM);
  const {state,winding,distanceM,nearest}=skinPoint(skin,point);
  // Use a null depth for seams or points near the boundary. A small
  // unsigned distance at an open seam cannot prove an exterior grip.
  const depthM=state==='inside'?distanceM:state==='outside'?0:null;
  return {side:patch.side,goal:[...goal],state,winding,distanceM,nearest,depthM,
    errorM,spanM,reachM,reachErrorM,depthOver:depthM===null?null:depthM>allowanceM,
    reachOver:reachErrorM>allowanceM};
}

export function inspectCarryTargets(base,track,seat,{first,last},restore){
  const allowanceM=wristAllowance(track.metrics.grip),receiver=base.probes[1-seat],rows=[];
  if(!Number.isSafeInteger(first)||!Number.isSafeInteger(last)||first<0||last<first)
    throw Error('Missing loaded interval');
  for(let tick=first;tick<=last;tick++){
    const frame=track.frames[tick];
    if(frame?.tick!==tick)throw Error('Missing loaded frame');
    restore(base,frame);
    receiver.update();
    const patches=frame.players[seat].grip.filter(p=>p.name==='carry');
    if(patches.length!==2)throw Error('Expected two carry goals');
    for(const [k,side] of [-1,1].entries()){
      const patch=patches.find(p=>p.side===side),c=base.actors[seat].contacts[k];
      if(!patch||c.side!==side)throw Error('Missing carry side');
      rows.push({tick,...inspectCarryGoal(receiver.skin,c.arm,patch,allowanceM)});
    }
  }
  const known=rows.filter(r=>r.depthM!==null);
  return {allowanceM,inside:rows.filter(r=>r.state==='inside').length,
    uncertain:rows.length-known.length,depthOver:known.filter(r=>r.depthOver).length,
    reachOver:rows.filter(r=>r.reachOver).length,
    peakDepthM:known.length?Math.max(...known.map(r=>r.depthM)):null,
    peakReachErrorM:Math.max(...rows.map(r=>r.reachErrorM)),rows};
}
