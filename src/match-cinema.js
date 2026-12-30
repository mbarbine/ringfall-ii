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
export function otsFrame(featured,opponent,{back=1.55,side=.62,height=1.52}={}){
  const dx=opponent.x-featured.x,dz=opponent.z-featured.z;
  // Coincident actors have no sightline; use a stable ring axis rather
  // than placing the camera directly over their shared position.
  const len=Math.hypot(dx,dz),fx=len===0?1:dx/len,fz=len===0?0:dz/len;
  // Shoulder offset: perpendicular to the sight line, featured side.
  const px=-fz,pz=fx;
  return {
    position:{x:featured.x-fx*back+px*side,y:height,z:featured.z-fz*back+pz*side},
    target:{x:opponent.x,y:1.15,z:opponent.z},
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
