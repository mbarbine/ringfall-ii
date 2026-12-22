// src/standing-strike-detail.js
// Local offsets as fractions of fitted limb length. Positive X opens away
// from the midline, Y lifts, negative Z draws back toward the shoulder.
import {kickLane} from './footwork.js';

const hook={load:[.08,.10,-.02],release:[-.08,.09,-.09],cover:[-.05,.11,.03],elbow:.22};
const hands={
  jab:         {load:[-.06,.03,0],    release:[-.04,.04,-.16],cover:[-.03,.06,-.04],elbow:-.18},
  high_punch:  {load:[.03,.09,-.06],  release:[.07,.09,-.12], cover:[-.06,.10,.04], elbow:-.10},
  low_punch:   {load:[-.03,-.19,-.04],release:[.08,-.12,-.13],cover:[-.04,.13,.05], elbow:-.19},
  left_hook:hook, right_hook:hook,
  heavy:       {load:[.01,.13,-.035],  release:[-.10,-.09,-.05],cover:[.03,.07,.05], elbow:.09},
  uppercut:    {load:[-.09,-.07,-.08],release:[.04,.10,-.11], cover:[-.05,.12,.06],elbow:-.23},
  shovel_hook: {load:[-.13,.02,-.04], release:[.11,-.09,-.10],cover:[-.02,.09,.08],elbow:-.30},
  chop:        {load:[.13,.05,.04],   release:[.09,-.22,-.06],cover:[.02,.04,-.06],elbow:.14},
  slap:        {load:[.04,-.09,.06],  release:[-.14,.03,-.04],cover:[.04,.08,.01], elbow:.25},
};

// Heel path on leaving the contact surface, bend-plane change and
// balancing arm. Keep the other hand over the cheek during a kick.
const kicks={
  snap:  {heel:[-.06,.12,-.17],knee:-.16,arm:[.09,-.13,-.09]},
  drive: {heel:[.05,.08,-.21], knee:-.07,arm:[.15,-.12,-.15]},
  cut:   {heel:[.10,.05,-.08], knee:.12, arm:[.13,-.14,-.14]},
  reap:  {heel:[.19,-.04,-.04],knee:.26, arm:[.19,-.18,-.18]},
  round: {heel:[-.14,.07,-.11],knee:.23, arm:[.24,-.20,-.19]},
  wheel: {heel:[-.18,.11,-.07],knee:.32, arm:[.29,-.22,-.21]},
  drop:  {heel:[.08,-.14,-.09],knee:.04, arm:[.08,-.08,.09]},
};
const standingKicks=new Set([
  'low_kick','high_kick','front_kick','side_kick','calf_kick','vine_sweep_kick','crane_high_kick',
  'wheel_kick','heel_drop_kick','inside_reap_kick','inside_shin_kick','low_shin_kick',
  'crescent_axe_kick','rio_roundhouse','rattle_calf_kick','heel_calf_kick','freight_front_kick',
  'curb_low_kick','crane_kick',
]);
const smooth=x=>{const t=Math.min(1,Math.max(0,x));return t*t*(3-2*t)};
function pulse(t,start,peak,end){
  if(t<=start || t>=end || !(start<peak && peak<end))return 0;
  return t<peak?smooth((t-start)/(peak-start)):smooth((end-t)/(end-peak));
}
export function standingDetail(actor,f){
  if(!(actor.rules>=39 && actor.planted && f.mode==='attack' && f.duration>1) ||
      f.guard || actor.runningStrike || actor.turning || f.flight || f.airFrom || actor.objectPose)return null;
  if(actor.kickingSide)return standingKicks.has(f.action)?kicks[kickLane(f.action)]:null;
  return Object.hasOwn(hands,f.action)?hands[f.action]:null;
}
function shift(point,delta,side,scale){
  point.x+=side*delta[0]*scale;
  point.y+=delta[1]*scale;
  point.z+=delta[2]*scale;
}
export function handPath(point,pole,profile,f,wind,side,reach,width,hooked){
  if(!profile?.load)return;
  const load=pulse(f.age,0,wind*.42,wind-1);
  // Let the blocking arm absorb the blow before drawing the fist back.
  // Pulling during compression shortened the visible arc on checked hooks.
  const checked=f.hit && !f.confirmed;
  const recoil=pulse(f.age,wind+(checked?4:2),wind+(checked?9:8),f.duration-1);
  shift(point,profile.load,side,load*reach);
  shift(point,profile.release,side,recoil*reach*(checked?.38:1));
  if(checked)point.z-=recoil*reach*.14;
  pole.x+=side*profile.elbow*(load+.65*recoil);
  // Blend the elbow as well as the fist into and out of the resting guard.
  if(!hooked)return;
  const guard=1-smooth(f.age/(wind*.5))*smooth((f.duration-1-f.age)/9);
  pole.x+=(side*(.28+width)-pole.x)*guard;
  pole.y+=(-1-pole.y)*guard;
  pole.z+=(-.34-pole.z)*guard;
}
const shield=[-.04,.10,.07];
export function balanceHand(point,profile,side,active,f,wind,reach){
  if(!profile)return;
  const delta=profile.cover ?? (side===active?profile.arm:shield);
  const frame=pulse(f.age,0,wind*.81,f.duration-1);
  shift(point,delta,side,frame*reach);
}
export function foldHeel(offset,pole,profile,action,side,elapsed,remaining,reach,blocked){
  // Work from the real contact tick, including late hits. Finish before
  // the plant blend completes or an abbreviated combo hands off.
  const end=Math.min(19,remaining-1);
  const fold=pulse(elapsed,2,2+(end-2)*(blocked?.32:.44),end);
  if(!fold)return;
  const inside=action.startsWith('inside_');
  const sweep=inside?-side:side;
  shift(offset,profile.heel,sweep,fold*reach*(blocked?.45:1));
  if(blocked)offset.z-=fold*reach*.085;
  pole.x+=sweep*profile.knee*fold*(blocked?.55:1);
}

// The free swing and the fitted chamber can both lift the ankle in the
// same tick. Ease into the fitted height once, leaving the final arc intact.
export function chamberHeight(height,floor,target,phase,profile){
  const lift=profile===kicks.drop?1.75:1.25;
  const t=Math.max(0,(phase-.105)/.895);
  const rise=floor+(target-floor)*t*(lift+(1-lift)*t);
  return height+(rise-height)*smooth((.83-phase)/.31);
}

// A fixed pole can point straight along the thigh-to-ankle ray and
// reverse the knee when the boot crosses hip height. Rotate a bend plane
// from forward onto the ray, then ease back to the authored impact pose.
// The ray is a normalized vector in the original facing plane.
export function guideKnee(pole,side,phase,ray,profile,frontBlock=false){
  // Against a close body guard keep the knee above the ankle line through
  // impact and the first beat of recoil, even when the shin folds tightly.
  const weight=frontBlock?smooth((phase-.10)/.27):smooth((phase-.03)/.22)*smooth((1-phase)/.20);
  if(!weight || ray.z<-.75)return;
  const angle=frontBlock?.18+.7*smooth((phase-.31)/.57):.23+(1.42+profile.knee)*smooth((phase-.35)/.51);
  const x=side*Math.sin(angle),y=Math.cos(angle);
  const dot=ray.x*x+ray.y*y;
  const shift=dot/(1+ray.z);
  pole.x+=(x-ray.x*shift-pole.x)*weight;
  pole.y+=(y-ray.y*shift-pole.y)*weight;
  pole.z+=(-dot-pole.z)*weight;
}
