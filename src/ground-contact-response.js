// src/ground-contact-response.js
// Sample only an actual recorded mat contact. A missed drop cannot animate
// the receiver as though struck. Nonnegative recoil avoids a reverse dip.
import {groundMoves} from "./ground-move-catalog.js";
const profiles=Object.freeze({
  ...Object.fromEntries(Object.entries(groundMoves).map(([id,move])=>[id,move.receiver])),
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
export function groundContactResponse(g,t,contactTick){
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
  return {shock,side:side===-1?-1:1,across:blocked?0:shock*twist,
    torso:blocked?0:shock*fold,screen,body:!follow||!!last.body};
}
