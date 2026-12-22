// src/ground-contact-response.js
// Sample only an actual recorded mat contact. A missed drop cannot animate
// the receiver as though struck. Nonnegative recoil avoids a reverse dip.
import {groundStrikes} from "./ground-strikes.js";
import {groundMoves} from "./ground-move-catalog.js";
const profiles=Object.freeze({
  ...Object.fromEntries(Object.entries({...groundMoves,...groundStrikes}).map(([id,move])=>[id,move.receiver])),
  senton:[1.10,5,22,.25,.70],
  elbow_drop:[.88,3,15,.44,.48],
  leg_drop:[.99,4,19,.20,.65],
  head_plunge:[1.02,3,18,.32,.62],
  mount:[.79,4,16,.12,.54],
  pull_out:[.81,4,18,.18,.52],
  elbow:[.94,3,18,.26,.82],
  brow:[1.02,3,19,.68,.38],
  body:[.74,3,14,.10,.76],
  head:[.65,2,12,.59,.16],
  smack:[.60,2,11,.76,.12]
});
const smooth=x=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t)};
export function groundContactResponse(g,t,contactTick,detail=false){
  if(!g||!Number.isFinite(t))return null;
  const last=g.impacts?.at(-1);
  if(!last||last.t!==g.impact||!Number.isFinite(last.t)||t<last.t)return null;
  const follow=g.id==="mount"&&(!!g.freeCount||last.t>contactTick);
  const kind=follow?(last.brow?"brow":last.elbow?"elbow":last.body?"body":last.smack?"smack":"head"):g.id;
  if(!Object.hasOwn(profiles,kind))return null;
  const [strength,rise,end,twist,fold]=profiles[kind],age=t-last.t;
  const envelope=smooth(age/rise)*(1-smooth((age-rise)/(end-rise)));
  const side=last.side===-1||last.side===1?last.side:last.t===66&&follow?-g.side:g.side;
  const blocked=!!last.block;
  const finish=g.finale===last.t?1.22:1;
  const shock=strength*envelope*(blocked?.30:finish);
  // The recorded guard must be in place at the contact tick, not two ticks later.
  const screen=blocked?1-smooth(age/9):0;
  return {...(detail?{kind,age,end,blocked}:{}),shock,side:side===-1?-1:1,across:blocked?0:shock*twist,
    torso:blocked?0:shock*fold,screen,body:follow?!!last.body:groundStrikes[kind]?.zone!=="head"};
}

// Secondary motion stays on the recorded clock. A direct load folds the
// trunk, a glancing one rolls a shoulder, then the feet and hands follow.
// Ordered values are fold, roll, near boot, far boot, and forearm protection.
const reactions={
  ground:[.58,.21,.12,.08,.34],
  ground_punch:[.23,.52,.07,.03,.64],
  ground_head_bop:[.15,.74,.06,.12,.84],
  standing_stomp:[.54,.16,.10,.05,.32],
  knee_drop:[.62,.24,.19,.07,.57],
  seated_kick:[.33,.58,.07,.16,.29],
  rolling_elbow:[.25,.76,.04,.19,.63],
  senton:[.39,.14,.22,.21,.18],
  elbow_drop:[.27,.65,.06,.13,.72],
  leg_drop:[.48,.26,.12,.20,.45],
  head_plunge:[.34,.45,.16,.12,.76],
  mount:[.20,.13,.08,.09,.25],
  pull_out:[.23,.41,.17,.13,.36],
  brow:[.20,.48,.07,.09,.65],
  elbow:[.43,.54,.11,.06,.70],
  body:[.51,.21,.13,.05,.46],
  head:[.13,.61,.04,.06,.74],
  smack:[.08,.78,.04,.03,.55]
};
export function groundFollow(contact,mass,outside,reduced,damageMap){
  if(!contact||contact.blocked||reduced||contact.age>=contact.end)return null;
  const {kind,age,end,shock}=contact;
  const [fold,roll,near,far,cover]=reactions[kind];
  const gain=Math.min(1.12,Math.max(.76,Math.sqrt(105/(mass||105))))*(outside?.72:1);
  const wave=delay=>smooth((age-delay)/5)*(1-smooth((age-5-delay)/(end-5-delay)))*gain;
  // Guard a sore region on the recorded impact side. A fresh impact by
  // itself cannot reach the existing injury threshold.
  const zone=contact.body?"body":"head";
  const wear=damageMap?.[zone]?.[contact.side===1?1:0]??0;
  const sore=smooth((wear-.58)/.42);
  const load=shock*gain;
  return {age,end,fold:load*fold*(1+.12*sore),roll:load*roll*(1-.14*sore),
    near:near*wave(2)*(1-.18*sore),far:far*wave(4)*(1-.12*sore),
    protect:(cover+.18*sore)*wave(1),neck:wave(2)*roll*(1-.2*sore)};
}
