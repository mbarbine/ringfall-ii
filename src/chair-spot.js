// src/chair-spot.js
import {Vector3,Quaternion} from "three";
import {plantBoot,solveChain} from "./contact.js";
import {smooth} from "./motion.js";
import {chairBreak} from "./held-combat.js";

const goal=new Vector3(),pole=new Vector3(),point=new Vector3(),turn=new Quaternion();
function reach(a,chain,side,x,y,z,weight,foot){
  goal.set(x,y,z);
  a.root.localToWorld(goal);
  goal.lerp(chain.tip.getWorldPosition(point),1-weight);
  if(foot){
    foot.placed.copy(goal);
    foot.yaw=0;
    plantBoot(foot,a.root.quaternion,0,{tip:a.root.position.y+.065,bend:a.root.position.y+.09},weight);
  }else{
    pole.set(side*.66,-1,-.3).applyQuaternion(a.root.quaternion);
    solveChain(chain,goal,pole);
  }
}

// Dock the pelvis to the actual chair cushion. The legs are fitted to the
// floor independently of height and the hands follow the moving shoulders.
export function chairPose(a,f,actors,reduced){
  const counter=f.mode==="chair-turn";
  const fall=f.mode==="down" && f.reaction?.seatFall && f.age<15 && f.reaction.t===f.actionStartedAt;
  if(!fall && !counter && f.mode!=="seated" && f.mode!=="seating")return;
  const age=fall?chairBreak:f.age;
  const load=counter?1-smooth(f.age/f.duration):fall?1-smooth(f.age/15):smooth(age/20);
  const press=reduced?0:smooth((age-32)/12)*(1-smooth((age-46)/12))+.8*smooth((age-58)/10);
  if(f.mode==="seating"){
    const other=actors[f.target];
    const forward=smooth(age/13);
    a.pivot.rotation.x+=(.18+.14*press)*forward;
    a.pivot.position.y-=(.085+.085*press)*forward;
    a.pivot.position.z+=.085*forward;
    for(const c of a.contacts){
      const s=c.side;
      reach(a,c.leg,s,s*.24,c.ankle.y,s*.18,1,c);
      const shoulder=other.bones[s<0?"leftUpperArm":"rightUpperArm"];
      a.root.worldToLocal(shoulder.getWorldPosition(point));
      const y=point.y,z=point.z;
      const handoff=smooth((age-8)/14);
      reach(a,c.arm,s,s*.18,.92+(y-.87)*handoff,.53+(z-.6)*handoff,forward,false);
    }
  }else{
    const shove=counter&&!reduced?Math.sin(Math.PI*f.age/f.duration):0;
    if(shove){
      a.bones.chest.rotateY(.35*shove);
      a.bones.head.rotateY(.24*shove);
    }
    // At collapse the boot marker has already advanced. Hold the hips
    // back over the old seat and blend into the normal breakfall.
    turn.setFromAxisAngle(pole.set(1,0,0),.10+press*.2);
    a.pivot.quaternion.slerp(turn,load);
    a.root.worldToLocal(a.bones.pelvis.getWorldPosition(point));
    a.pivot.position.y+=(.625-.044*press-point.y)*load;
    a.pivot.position.z+=((fall?-.77:-.22)-point.z)*load;
    for(const c of a.contacts){
      const s=c.side;
      reach(a,c.leg,s,s*.2,c.ankle.y,fall?-.26:.30,load,c);
      reach(a,c.arm,s,s*(.32+.13*press),.79+.14*press+.39*shove,fall?-.25:.30+.34*shove,Math.max(load,shove),false);
    }
  }
  a.pivot.updateWorldMatrix(true,true);
}
