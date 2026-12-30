// Presentation only. The native Arena director still owns throws, counts,
// hand clearance, pinned camera choices and authored changes of angle.
import {PerspectiveCamera,Vector3} from "three";
import {venues} from "./league.js";
import {clearLens} from "./sightline.js";
import {safeForResize} from "./gpu-arena-quality.js";

const landmarks=["head","chest","pelvis","leftHand","rightHand","leftFoot","rightFoot"];
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const yaw=(out,at,angle,radius,y)=>out.set(at.x+Math.sin(angle)*radius,y,at.z+Math.cos(angle)*radius);
const turns=[0,-.16,.16,-.32,.32];
const right=new Vector3(),left=new Vector3(),ndc=new Vector3();
function blocked(eye,p,column){
 const dx=eye.x-p.x,dz=eye.z-p.z;
 const t=((column.x-p.x)*dx+(column.z-p.z)*dz)/(dx*dx+dz*dz||1);
 if(t<.025||t>1)return false;
 const y=p.y+(eye.y-p.y)*t;
 return y>=column.base&&y<=column.top&&Math.hypot(p.x+t*dx-column.x,p.z+t*dz-column.z)<column.radius;
}
function columns(arena){
 const venue=venues[arena.venueId],posts=[];
 if(venue.ring)for(const x of [-venue.x,venue.x])for(const z of [-venue.z,venue.z])
  posts.push({x,z,base:-.67,top:1.57,radius:.24});
 const ref=arena.decoration?.ref?.referee;
 if(ref?.visible){
  const p=ref.getWorldPosition(new Vector3());
  posts.push({x:p.x,z:p.z,base:p.y,top:p.y+1.8,radius:.31});
 }
 return posts;
}

// Calculated in normalized screen space at the proposed lens. Reject an
// axis reversal, a camera inside a fixture or an actor behind the eye.
export function coverage(camera,points,obstacles,baseline=0,important=false){
 camera.updateMatrixWorld(true);
 const eye=camera.position;
 if(obstacles.some(o=>eye.y<o.top&&Math.hypot(eye.x-o.x,eye.z-o.z)<o.radius))return -Infinity;
 let score=0;
 for(const actor of points)for(const [i,p] of actor.entries()){
  ndc.copy(p).project(camera);
  if(ndc.z< -1||ndc.z>1||!Number.isFinite(ndc.z))return -Infinity;
  const priority=i<3?2:important?1.7:1;
  const crop=Math.max(0,Math.abs(ndc.x)-.88,Math.abs(ndc.y)-.84);
  score-=priority*(crop*8+Math.abs(ndc.x)*.06+Math.abs(ndc.y)*.04);
  if(obstacles.some(o=>blocked(eye,p,o)))score-=priority*1.1;
 }
 right.copy(points[1][1]).project(camera);
 left.copy(points[0][1]).project(camera);
 const dx=right.x-left.x;
 if(Math.abs(baseline)>.08&&dx*baseline<0)return -Infinity;
 const spread=Math.hypot(dx,right.y-left.y);
 return score+Math.min(.38,spread)*(important?6:4)-Math.abs(right.x+left.x)*.5;
}

export function arenaDirector(){
 const scout=new PerspectiveCamera(),eye=new Vector3(),delta=new Vector3();
 const points=[0,1].map(()=>landmarks.map(()=>new Vector3()));
 let bias=0,speed=0,goal=0,last=-Infinity,evidence=null;
 function reset(){bias=speed=goal=0;last=-Infinity;evidence=null;}
 function direct(arena,m,dt,{fixed,shot,closePin,replayEvent}){
  const {camPos,toward,camera}=arena;
  const film=arena.presentation.orbit;
  if(replayEvent&&film){
   const angle=clamp(film.yaw,-180,180)*Math.PI/180;
   const tilt=clamp(film.tilt,2,78)*Math.PI/180;
   const distance=clamp(film.distance,2,14);
   yaw(camPos,toward,angle,Math.cos(tilt)*distance,toward.y+Math.sin(tilt)*distance);
   clearLens(m,camPos,toward,arena.actors);
   evidence={mode:"orbit",tick:m.tick,angle,tilt,distance};
   return;
  }
  if(replayEvent||fixed||shot||closePin||m.result||m.players.length!==2||arena.minimizeMotion.matches||
    m.showcase!=null||m.showground||!arena.presentation.director){
   reset();return;
  }
  const radius=Math.hypot(camPos.x-toward.x,camPos.z-toward.z);
  const angle=Math.atan2(camPos.x-toward.x,camPos.z-toward.z);
  // Preserve the player's input axis. A short hold also keeps anticipation
  // through the first hit, instead of chasing animated hands.
  if(radius<1||Math.abs(angle)>1.27){reset();return;}
  if(m.tick-last>=12&&safeForResize(m)){
   last=m.tick;
   const obstacles=columns(arena),recent=m.events.findLast(e=>e.outcome||e.slamPower||e.impulse);
   const important=recent!=null&&m.tick-recent.t<90;
   for(const [i,actor] of arena.actors.entries())
    for(const [j,joint] of landmarks.entries())actor.bones[joint].getWorldPosition(points[i][j]);
   scout.copy(camera,false);
   scout.position.copy(camPos);scout.lookAt(toward);scout.updateMatrixWorld(true);
   const baseline=right.copy(points[1][1]).project(scout).x-left.copy(points[0][1]).project(scout).x;
   let best=-Infinity,chosen=0,original;
   for(const turn of turns){
    if(Math.abs(angle+turn)>1.34)continue;
    yaw(eye,toward,angle+turn,radius,camPos.y);
    scout.position.copy(eye);scout.lookAt(toward);
    const score=coverage(scout,points,obstacles,baseline,important)-Math.abs(turn-goal)*.7-Math.abs(turn)*.35;
    if(turn===0)original=score;
    if(score>best){best=score;chosen=turn;}
   }
   goal=chosen;
   evidence={mode:"track",tick:m.tick,original,best,goal,event:important?recent.n:null,obstacles:obstacles.length};
  }
  // Closed-form critically damped spring. A rate cap protects the input
  // axis after a slow frame without making the response refresh-dependent.
  const omega=5.4,error=bias-goal,coefficient=speed+omega*error,decay=Math.exp(-omega*dt);
  const next=goal+(error+coefficient*dt)*decay;
  speed=clamp((speed-omega*coefficient*dt)*decay,-.52,.52);
  bias+=clamp(next-bias,-.52*dt,.52*dt);
  if(Math.abs(bias)>.0001&&Math.abs(angle+bias)<=1.34){
   // Retain the original air/fixture clearance. Apply only the extra rise
   // required for the alternate path, never a second dolly on a landing.
   const y=camPos.y;
   yaw(camPos,toward,angle+bias,radius,y);
   delta.copy(camPos);clearLens(m,delta,toward,arena.actors);
   camPos.y=Math.max(y,delta.y);
  }
 }
 return {direct,reset,get evidence(){return evidence&&{...evidence,bias};}};
}
