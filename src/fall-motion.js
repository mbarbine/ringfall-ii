// src/fall-motion.js
import {articulatedLift,supportTip} from "./secondary-motion.js";
import {landingContact,landingObstacle} from "./material-impact.js";
import {Vector3} from "three";
import {solveChain} from "./contact.js";
import {smooth} from "./motion.js";
import {fighters,venues} from "./league.js";

const target=new Vector3(), pole=new Vector3(), offset=new Vector3(), joint=new Vector3();
const spring=(time,omega,drag)=>time>0?Math.sin(time*omega)*Math.exp(-time*drag):0;

// Integrate two ballistic contacts analytically. This stays seekable, even
// when the room skips a sample or the replay is paused at the first bounce.
export function rebound(age,speed,restitution) {
  if(age<=0)return 0;
  for(let i=0;i<2;i++){
    const duration=2*speed/9.81;
    if(age<duration)return age*(speed-4.905*age);
    age-=duration;
    speed*=restitution;
  }
  return 0;
}

// Active ragdoll layer over the authored breakfall. Never feed corrections
// into the match clock or unpin a captured ankle, cover or recovery post.
export function fallMotion(actor,f,m) {
  if(f.mode!=="down" || !actor.mat || actor.mat.catchFall || f.matPlay ||
     actor.mat.rise>.12 || f.wake || m.pin?.defender===f.slot)return;
  const age=f.age-(f.landed?0:24);
  if(age<=0 || age>46)return;
  const {head,chest}=actor.bones, floor=actor.root.position.y;
  const mat=venues[m.options.venue].floor==="canvas" && !f.outside;
  const hit=actor.diveReaction??(f.landed?f.sell:f.reaction);
  const fall=!f.landed ? f.downStrikeFall : null;
  const side=fall?.side || hit?.side || actor.motion.lead;
  const obstacle=m.version>=39 && f.landed && !actor.reducedMotion &&
    landingObstacle(m.events,landingContact(m.events,f.slot,m.tick,f.age));
  const mass=fighters[f.id].physics.massKg;
  const gain=Math.min(1.48,(actor.diveReaction?.force??hit?.impulse??(.84+(hit?.weight??.15)*.8))*
    Math.sqrt(105/mass))*(1-smooth((age-29)/17))*(1-smooth(actor.mat.rise/.12))*
    (actor.mat.strikePlan&&actor.mat.strikePlan.direction!=="backward"?smooth((f.age-actor.mat.directionalEnd)/6):1);
  if(actor.mat.strikePlan&&!gain)return;
  const t=age/60;
  const accent=m.version>=39 && actor.impactAccent;
  const shock=accent?.pulse??0;
  const shake=spring(t,21,obstacle?obstacle.damping:6.5)*gain*(obstacle?obstacle.coupling:1);
  const neck=spring(t-.035,26,7.1)*gain;
  if(hit?.branch && hit.t===m.tick-age) {
    // The near shoulder touches first on the wide release. A close drive
    // compresses the centre of the trunk, then rebounds into the extremities.
    const spin=hit.branch==="sling";
    chest.rotateZ(side*(spin?.32:.08)*shake);
    chest.rotateX((spin?.062:.21)*spring(t,24,7)*gain);
    actor.pivot.position.y+=rebound(t,spin?.83:1.31,mat?.31:.17)*gain;
    head.rotateY(side*(spin?.26:.09)*neck);
  }
  if(fall){
    // On the inexpensive phone rig, sell the first contact without the
    // full joint-integrator. The neck and tips still follow below.
    actor.pivot.position.y+=rebound(t,fall.direction==="backward"?1.04:.83,mat?.26:.16)*gain;
    chest.rotateZ(side*.15*shake);
  }
  if(shock)chest.rotateZ(side*(accent.zone==="body"?.095:.042)*shock*gain);
  chest.rotateY(side*.29*shake);
  chest.rotateX(.14*shake);
  head.rotateX(-.17*neck);
  head.rotateY(side*(.35*neck-.15*shake));
  // Keep the back of the head above the receiving surface.
  head.getWorldPosition(joint);
  actor.pivot.position.y+=Math.max(0,floor+.125-joint.y)*smooth(age/4)*gain*.67;
  actor.pivot.updateWorldMatrix(true,true);
  for(const c of actor.contacts) {
    const near=c.side===side, delay=near?.016:.061;
    for(const arm of [true,false]) {
      const chain=arm?c.arm:c.leg;
      if(!chain)continue;
      const time=t-delay-(arm?0:.023);
      if(time<=0)continue;
      const release=smooth(time/.058)*gain;
      const sweep=spring(time,arm?13:15,4.8)*gain;
      const velocity=(arm?1.72:1.34)*(near?.83:1.17)*(mat?1:.86)*(obstacle?obstacle.lift:1)*
        (hit?.branch==="drive" && !arm?1.22:hit?.branch==="sling" && arm && !near?1.18:1);
      const full=m.version>=26 && !actor.lightRig;
      const bounce=obstacle?obstacle.restitution:mat?.44:m.options.venue==="yard"?.19:.27;
      const height=full?articulatedLift(time,chain,arm,velocity,bounce):NaN;
      const response=shock && (arm?accent.zone==="head":accent.zone==="leg")?1+.18*shock:1;
      const lift=response*(Number.isFinite(height)?height:rebound(time,velocity,bounce))*gain;
      chain.tip.getWorldPosition(target);
      offset.set(c.side*(arm?.24:.13)*sweep,lift,(arm?-.19:.10)*sweep)
        .applyQuaternion(actor.root.quaternion);
      target.add(offset);
      target.y=Math.max(floor+(arm?.068:.084),target.y);
      if(full)supportTip(m,f,target,floor,arm?.068:.084);
      pole.set(c.side*(arm?.94:.37),arm?.29:1,arm?-.56:.11)
        .applyQuaternion(actor.root.quaternion);
      // Interpolate the bend pole as well as the tip so a barely moving
      // wrist cannot flip the elbow on the first or last sample.
      chain.lower.getWorldPosition(joint).sub(chain.upper.getWorldPosition(offset));
      pole.lerpVectors(joint.normalize(),pole,Math.min(1,release));
      solveChain(chain,target,pole);
      chain.tip.rotateZ(c.side*sweep*(arm?.36:.19));
    }
  }
}
