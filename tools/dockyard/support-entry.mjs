// Generate entry trials in the holder's shoulder frame. Always offer the
// measured route separately. These rays propose poses, never contact targets.
import {Vector3} from 'three';
import {solveChain} from '../../src/contact.js';
import {gripNodes,applySkin} from './grip.js';
import {moveM,shiftM,stepRad,angle} from './support-path.mjs';

const pos=node=>node.getWorldPosition(new Vector3());
const rot=node=>node.getWorldQuaternion(node.quaternion.clone());

function directions(root,path,j,short,offer){
  if(j<short){
    const middle=path[j-1].offset.clone().lerp(path[j+1].offset,.5);
    // Recover elbow room around the selected wrist and its neighbors.
    for(const v of [path[j].offset,middle]){
      for(const turn of [0,.1,-.1,.2,-.2]){
        offer(v,turn,true);
        offer(v,turn,false);
      }
      for(const axis of [[1,0,0],[0,1,0],[0,0,1]])for(const length of [-.044,-.022,.022,.044]){
        const direction=new Vector3(...axis).applyQuaternion(root.quaternion);
        offer(v.clone().addScaledVector(direction,length),0,true);
      }
    }
  }
  // The first clear wrist on the way into the grip can guide earlier
  // frames, but the arm may need to go around a different side of the load.
  const anchor=path.slice(0,short).findLastIndex(p=>!p.occupied);
  const target=path[Math.max(0,anchor)].offset;
  for(let h=1;h<=Math.min(4,path.length-1-j);h++){
    const length=.051*h;
    for(const v of [target,path[anchor-1]?.offset,path[j-1].offset]){
      if(!v?.length())continue;
      for(const turn of [-.16,0,.16])offer(v.clone().setLength(length),turn);
    }
    for(const x of [-1,0,1])for(const y of [-1,0,1])for(const z of [-1,0,1]){
      if(!x&&!y&&!z)continue;
      const v=new Vector3(x,y,z).applyQuaternion(root.quaternion).setLength(length);
      for(const turn of [-.20,0,.20])offer(v,turn);
    }
  }
}

// Caller restores the exact original frame. The preceding layer bounds
// reachability and the remaining unedited end constrains the return.
export function addEntryChoices({actors,path,layers,j,short,rotationRad,inspect,newOverlap}){
  const {i,k}=path[0],actor=actors[i],arm=actor.contacts[k].arm,nodes=gripNodes(actor,k,true);
  const old=inspect(),wrist=pos(arm.tip),origin=pos(arm.upper),elbow=pos(arm.lower).sub(origin);
  const rest=nodes.map(b=>b.quaternion.clone());
  function setPose(pose){
    nodes.forEach((bone,l)=>bone.quaternion.copy(pose[l]));
    arm.upper.updateWorldMatrix(true,true);
  }
  try{
    applySkin(actors,[path[j]],[[],[]]);
    const previous=inspect();
    const posed=nodes.map(b=>b.quaternion.clone());
    const pole=pos(arm.lower).sub(origin),face=rot(arm.tip);
    function offer(offset,turn,keepWrist=false){
      // Allow a small reach error in the target. Only the actual solved
      // offset and local angles count when joining the preceding layer.
      if(offset.length()>moveM||!layers[j-1].some(p=>p.offset.distanceTo(offset)<=shiftM+.02))return;
      setPose(keepWrist?posed:rest);
      const target=wrist.clone().add(offset),axis=target.clone().sub(origin).normalize();
      solveChain(arm,target,(keepWrist?pole:elbow).clone().applyAxisAngle(axis,turn));
      if(keepWrist){
        arm.tip.quaternion.copy(rot(arm.tip.parent).invert().multiply(face)).normalize();
        arm.tip.updateWorldMatrix(true,true);
      }
      const q=nodes.map((b,l)=>rest[l].clone().invert().multiply(b.quaternion).normalize());
      const actual=pos(arm.tip).sub(wrist);
      if(angle(q.slice(0,3))>rotationRad||actual.length()>moveM||actual.length()>shiftM*(path.length-1-j)||
        !layers[j-1].some(p=>p.offset.distanceTo(actual)<=shiftM&&angle(p.q,q)<=stepRad)||
        layers[j].some(p=>angle(p.q,q)<1e-6))return;
      const a=inspect();
      if(newOverlap(a,old)||newOverlap(a,previous))return;
      const cost=actual.length()**2+.02*angle(q)**2+(a.inside?1:0)+(a.handHit ? .4 : 0)+(a.armHit ? .2 : 0);
      layers[j].push({i,k,name:'carry',q,offset:actual,cost,occupied:a.inside||a.handHit||a.armHit});
    }
    directions(actor.root,path,j,short,offer);
  }finally{setPose(rest);}
}
