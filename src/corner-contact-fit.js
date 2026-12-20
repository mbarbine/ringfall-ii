// src/corner-contact-fit.js
import {Quaternion,Vector3} from 'three';
import {solveChain} from './contact.js';
import {cornerContactTargets,cornerFitWeight} from './corner-contact-targets.js';
import {cornerThreatHandWeight} from './corner-threat.js';

const target=new Vector3(),tip=new Vector3(),origin=new Vector3(),pole=new Vector3();
const rootQ=new Quaternion(),inverse=new Quaternion(),bootQ=new Quaternion();
function fit(chain,mark,side,foot,ankle=0,audit=null){
 if(!chain||!mark.weight)return 0;
 target.set(mark.x,mark.y+ankle,mark.z);
 chain.upper.getWorldPosition(origin);
 chain.tip.getWorldPosition(tip);
 const weight=cornerFitWeight(mark.weight,chain.first+chain.second,origin.distanceTo(target),tip.distanceTo(target));
 if(!weight)return 0;
 target.lerp(tip,1-weight);
 pole.set(side,foot?.12:-.6,foot?1:-.3).applyQuaternion(rootQ);
 solveChain(chain,target,pole);
 if(audit)audit.push({side,kind:foot?'boot':'hand',weight,goal:target.toArray(),error:chain.tip.getWorldPosition(tip).distanceTo(target)});
 return weight;
}

export function fitCornerContacts(actor,f,venue){
 if(actor.rules<39||f.mode!=='perched')return;
 const targets=cornerContactTargets(venue,f,actor.motion.lead);
 if(!targets.length)return;
 const audit=actor.qualification?(actor.qualification.cornerSupport=[]):null;
 actor.root.getWorldQuaternion(rootQ);
 for(const mark of targets){
  const c=actor.contacts.find(c=>c.side===mark.side);
  if(!c)continue;
  const handWeight=cornerThreatHandWeight(actor.cornerThreat,c.side,mark.hand.weight);
  fit(c.arm,{...mark.hand,weight:handWeight},c.side,false,0,audit);
  const weight=fit(c.leg,mark.foot,c.side,true,c.ankle?.y??0,audit);
  if(weight&&c.footRest){
   bootQ.copy(rootQ).multiply(c.footRest);
   c.leg.tip.quaternion.slerp(c.leg.lower.getWorldQuaternion(inverse).invert().multiply(bootQ),weight);
  }
 }
}
