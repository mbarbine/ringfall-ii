// src/corner-reach-fit.js
import {Quaternion,Vector3} from 'three';
import {solveChain} from './contact.js';
import {cornerFitWeight} from './corner-contact-targets.js';
import {cornerReachPhase,cornerReachAssignment} from './corner-reach-motion.js';

const shoulders=[new Vector3(),new Vector3()],hips=[new Vector3(),new Vector3()];
const target=new Vector3(),tip=new Vector3(),pole=new Vector3(),near=new Vector3();
const turn=new Quaternion();
export function fitCornerReach(actor,receiver,f,p,m){
 if(!actor||!receiver||actor.rules<39||!f||!p)return;
 const phase=cornerReachPhase(f,p,m.events,m.tick);
 if(!phase)return;
 const left=actor.contacts.find(c=>c.side===-1)?.arm,right=actor.contacts.find(c=>c.side===1)?.arm;
 const hipLeft=receiver.bones.leftThigh,hipRight=receiver.bones.rightThigh;
 if(!left||!right||!hipLeft||!hipRight)return;
 left.upper.getWorldPosition(shoulders[0]);right.upper.getWorldPosition(shoulders[1]);
 hipLeft.getWorldPosition(hips[0]);hipRight.getWorldPosition(hips[1]);
 const assignment=cornerReachAssignment(shoulders[0],shoulders[1],hips[0],hips[1]);
 if(!assignment)return;
 // Aim at the near surface of the hip, not through the centre of the body.
 near.set(f.x-p.x,0,f.z-p.z).normalize().multiplyScalar(.10);
 const audit=actor.qualification?(actor.qualification.cornerReach={stage:phase.stage,hands:[]}):null;
 actor.root.getWorldQuaternion(turn);
 for(let i=0;i<2;i++){
  const chain=i?right:left;
  target.copy(hips[assignment[i]]).add(near);
  chain.tip.getWorldPosition(tip);
  const weight=cornerFitWeight(phase.weight,chain.first+chain.second,
    shoulders[i].distanceTo(target),tip.distanceTo(target));
  if(!weight)continue;
  target.lerp(tip,1-weight);
  pole.set(i?1:-1,-.55,-.20).applyQuaternion(turn);
  solveChain(chain,target,pole);
  if(audit)audit.hands.push({side:i?1:-1,weight,goal:target.toArray(),error:chain.tip.getWorldPosition(tip).distanceTo(target)});
 }
}
