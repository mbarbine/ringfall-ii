// src/match-cinema.js
// Presentation-only match cinema: an intro shot sequence and a finish
// sequence that share one camera language (venue sweep, over-the-shoulder
// close framing, letterbox). This module owns no simulation state, advances
// only on presented-frame dt supplied by the host, and every sequence is
// skippable and fully absent when entrances are off or motion is reduced.
// Shot-local and letterbox inputs are already bounded by the timeline.
const ease=t=>t*t*(3-2*t);
// Snap only floating-point drift at authored shot boundaries, not frame time.
const boundaryTolerance=1e-10;

// Over-the-shoulder framing in ring space: behind and beside the featured
// wrestler, looking past their shoulder at the opponent. Positions are
// plain {x,z}; the caller maps the result onto its own camera rig.
const finiteOr=(value,fallback)=>Number.isFinite(value)?value:fallback;

export function otsFrame(featured,opponent,options={}){
  const back=finiteOr(options?.back,1.55),side=finiteOr(options?.side,.62),height=finiteOr(options?.height,1.52);
  // Recover missing coordinates from the other actor before using ring center.
  // Never pass malformed position data into the host's persistent camera lerp.
  const ax=finiteOr(featured?.x,finiteOr(opponent?.x,0)),az=finiteOr(featured?.z,finiteOr(opponent?.z,0));
  const bx=finiteOr(opponent?.x,ax),bz=finiteOr(opponent?.z,az);
  const dx=bx-ax,dz=bz-az;
  // Coincident actors have no sightline; use a stable ring axis rather
  // than placing the camera directly over their shared position.
  const len=Math.hypot(dx,dz);
  let fx=len===0?1:dx/len,fz=len===0?0:dz/len;
  // Subnormal lengths lose significant bits when rounded. Scale the delta
  // before normalization so near-coincident shots retain their lens offsets.
  if(len>0&&len<2**-1022){
    const scale=Math.max(Math.abs(dx),Math.abs(dz));
    const sx=dx/scale,sz=dz/scale,unit=Math.hypot(sx,sz);
    fx=sx/unit;fz=sz/unit;
  }
  // Shoulder offset: perpendicular to the sight line, featured side.
  const px=-fz,pz=fx,x=ax-fx*back+px*side,z=az-fz*back+pz*side;
  // Extreme finite values can still overflow arithmetic. Use the authored
  // neutral shot instead of publishing nonfinite camera coordinates.
  if(!Number.isFinite(len)||!Number.isFinite(x)||!Number.isFinite(z)){
    return {position:{x:-1.55,y:1.52,z:.62},target:{x:0,y:1.15,z:0},forward:{x:1,z:0}};
  }
  return {
    position:{x,y:height,z},
    target:{x:bx,y:1.15,z:bz},
    forward:{x:fx,z:fz}
  };
}

const INTRO_SHOTS=[
  {id:"sweep",dur:1.05},   // Wide venue sweep: place before people.
  {id:"ots-a",dur:1.15},   // Over wrestler A's shoulder: gear and name read.
  {id:"ots-b",dur:1.15},   // Over wrestler B's shoulder: the answer.
  {id:"release",dur:.45}   // Bars lift into the live framing.
];
const FINISH_SHOTS=[
  {id:"dip",dur:.9,rate:.35},  // Presentation-rate dip on the deciding fall.
  {id:"push",dur:1.2,rate:1},  // Camera push-in while the bars hold.
  {id:"release",dur:.6,rate:1} // Bars lift into the results panel.
];

export function createMatchCinema({reduced=false,entrances=true}={}){
  // Reduced motion disables every sequence. The entrances setting gates
  // only the intro; a finish the player earned is not an entrance.
  const disabled=!!reduced;
  let shots=null,kind=null,time=0,index=0,skipped=false;
  function begin(list,name){
    if(disabled||(name==="intro"&&!entrances)){shots=null;kind=null;return false;}
    shots=list;kind=name;time=0;index=0;skipped=false;
    return true;
  }
  function current(){
    if(!shots)return null;
    let at=time;
    for(let i=0;i<shots.length;i++){
      const duration=shots[i].dur;
      const boundary=at-duration;
      if(boundary < -boundaryTolerance||i===shots.length-1){
        index=i;
        // Prior boundaries snap to zero or leave a positive remainder.
        // This branch is strictly below duration unless it resolves to 1.
        const local=boundary>=-boundaryTolerance?1:at/duration;
        const last=index===shots.length-1;
        // Bars ease in over the first shot, hold, and lift on release.
        const letterbox=last?1-ease(local):ease(Math.min(1,time/.5));
        return {kind,shot:shots[i].id,index,local,letterbox,
          rate:shots[i].rate??1,done:last&&local>=1};
      }
      at=Math.abs(boundary)<=boundaryTolerance?0:boundary;
    }
    return null;
  }
  return {
    get disabled(){return disabled;},
    get active(){return !!shots&&!current()?.done;},
    startIntro(){return begin(INTRO_SHOTS,"intro");},
    startFinish(){return begin(FINISH_SHOTS,"finish");},
    // Any input ends the sequence immediately: bars lift, live framing.
    skip(){skipped=true;shots=null;kind=null;time=0;index=0;},
    update(dt){
      if(!shots)return null;
      if(!Number.isFinite(dt)||dt<=0)return current();
      time+=Math.min(dt,.12);
      const state=current();
      if(state?.done){shots=null;kind=null;}
      return state;
    },
    // Static letterbox for hosts that drive phases themselves.
    letterbox(){return current()?.letterbox??0;}
  };
}
export const INTRO_TOTAL=INTRO_SHOTS.reduce((n,s)=>n+s.dur,0);
export const FINISH_TOTAL=FINISH_SHOTS.reduce((n,s)=>n+s.dur,0);
