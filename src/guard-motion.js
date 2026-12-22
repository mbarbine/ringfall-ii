// src/guard-motion.js
import {strikeApproach} from "./strike-approach.js";
import {moveAt} from "./league.js";
import {contactZone} from "./impact.js";
import {sample} from "./initiative.js";
import {easeInOut as ease} from "./rhythm.js";
import {readsGuard} from "./guard-response.js";

function lane(move,zone,kick){
  if(zone==="leg")return "shin";
  if(zone==="body")return kick?"ribs":"elbow";
  if(/axe|heel_drop|hammer|overhand/.test(move))return "roof";
  if(/uppercut/.test(move))return "scoop";
  if(kick)return "temple";
  return /hook|swing|backfist/.test(move)?"shell":"catch";
}

// Each read starts from a visible wind-up. Never consult queued input or
// predict an outcome. A whiff relaxes the guard without an impact pulse.
export function guardMotion(m,f,p,style,reduced=false){
  if(!readsGuard(m) || f.eliminated || f.wire || f.launch || f.salute || f.exploring)return null;
  const t=m.tick,c=f.guardContact;
  if(f.mode==="dodge" && c?.weave && c.duck!=null){
    const u=Math.min(1,Math.max(0,(t-c.t+1)/Math.max(2,c.impact-c.t+1)));
    const load=u*u*(3-2*u)*(1-ease((t-c.impact-2)/7));
    // Roll under the returning forearm before rising. A straight rise
    // clears the outgoing fist but meets it again during its retraction.
    const kick=c.duck && p?.slot===c.attacker && p.strikeKey==="K";
    const roll=kick?1+1.07*ease((t-c.impact-1)/4):c.duck?1-2*ease((t-c.impact+1)/5):1;
    return {lane:c.duck?"duck":"slip",side:c.side,load,roll,evade:true};
  }
  if(f.mode!=="ready")return null;
  const age=t-c?.t;
  const contact=c?.read && age>=0 && age<16 && !c.brokenGuard ? c.read : null;
  if(!f.guard && !contact)return null;
  const beat=t*style.tempo+f.slot*41+style.lead*23;
  const space=p && p.outside===f.outside?ease((Math.hypot(f.x-p.x,f.z-p.z)-1.08)/.42):1;
  const shift=reduced?0:space*(Math.sin(beat*.091)*.65+Math.sin(beat*.147)*.35);
  const cover={lane:"guard",side:style.lead,shift,load:0,recoil:0,brush:0,variation:0};
  const incoming=p?.mode==="attack" && p.target===f.slot && f.outside===p.outside &&
    !p.hit && Math.hypot(f.x-p.x,f.z-p.z)<1.84 &&
    Math.cos(f.angle-Math.atan2(p.x-f.x,p.z-f.z))>.1;
  if(!contact && !incoming)return cover;
  const id=contact?.move??p.action,move=moveAt(id,m.version);
  if(!move || !["quick","heavy","flight"].includes(move.category))return cover;
  const kick=move.animationKey==="kick" || id==="aerial_kick";
  const zone=contact?.zone??contactZone(id);
  const side=contact?c.side:p.flight?.side??(id==="left_hook"?-1:id==="right_hook"?1:
    (kick?p.kicks:p.chain)%2?1:-1);
  const due=contact?age:p.age-Math.ceil(60*move.anticipationDuration);
  const raised=f.guardStart??f.lastGuard;
  const opening=Number.isFinite(raised)?ease((t-raised+1)/3):1;
  const tracking=contact?1:strikeApproach(move,p,f);
  if(!tracking)return cover;
  const load=tracking*opening*ease((due+8)/7)*(1-ease((due-3)/12));
  // Fix the variation for this entire strike, including the recovery after
  // the attacker resets. This never advances the simulation's RNG.
  const start=contact?.start??p.actionStartedAt;
  const variation=reduced?0:sample(m,f,start,7321)*2-1;
  const recoil=contact?ease(age/3)*(1-ease((age-3)/10))*c.force:0;
  const brush=contact && c.parry && !c.check?ease(age/4)*(1-ease((age-4)/10)):0;
  return {settle:f.guard?1:1-ease((age-4)/11),lane:lane(id,zone,kick),side:-side,load,recoil,brush,variation,shift:shift*(1-load)};
}

// Fit the trunk before the foot solver. The support leg takes the load
// without moving the simulation root or aiming the attacker at a duck.
export function guardBody(actor,g,heightDelta){
  const {pivot,bones:{chest,head}}=actor;
  const {lane,side:s,load:w,recoil:r,brush,shift,variation:v}=g;
  if(g.evade){
    const duck=lane==="duck";
    // A taller defender needs to clear the crown as well as the head joint.
    const depth=.392+Math.min(.115,Math.max(-.05,-heightDelta*.64));
    pivot.position.y-=(duck?depth:.079)*w;
    pivot.position.x+=s*(duck?.092:.127)*w*g.roll;
    pivot.position.z-=(duck?.108:.045)*w;
    chest?.rotateX((duck?.68:.21)*w);
    chest?.rotateZ(-s*(duck?.26:.36)*w*g.roll);
    chest?.rotateY(s*(duck?.27:.36)*w*g.roll);
    head?.rotateX((duck?-.29:-.11)*w);
    head?.rotateY(-s*.24*w*g.roll);
    return;
  }
  // Settle into cover even before a threat selects a block lane.
  const cover=(1-w)*(g.settle??1);
  pivot.position.y-=.055*cover;
  chest?.rotateX(.10*cover);
  head?.rotateX(.08*cover);
  const low=lane==="shin",body=lane==="ribs" || lane==="elbow";
  const wrap=lane==="shell" || lane==="temple";
  const turn=s*(((wrap?.235:body?.16:.085)+v*.058)*w+(.16+.09*v)*r-.26*brush);
  pivot.position.y-=.009*shift+(body?.073:low?.024:.037)*w+.057*r;
  pivot.position.x+=.021*shift+s*((low?-.065:.022)*w-.041*r);
  pivot.position.z-=.043*r;
  chest?.rotateY(turn+.045*shift);
  chest?.rotateX((body?.139:lane==="roof"?.11:.043)*w+(body?.14:-.109)*r);
  chest?.rotateZ(s*((low?.12:wrap?-.105:-.041)*w+.11*r)+.032*shift);
  head?.rotateY(-.72*turn-.027*shift);
  head?.rotateX((lane==="scoop"?.14:.072)*w-.066*r);
  head?.rotateZ(s*(.096*r-.091*brush));
}

// Offsets in metres in the fighter's local frame. The existing contact
// solver owns the last forearm drop and shin lift, and fits the strike last.
export function guardHand(palm,g,side){
  const {lane,side:s,load:w,recoil:r,brush,shift,variation:v}=g;
  const near=side===s;
  if(g.evade){
    palm.x+=side*(near?.044:.014)*w;
    palm.y+=(near?.01:.048)*w;
    palm.z-=(near?.056:.021)*w;
    return;
  }
  // Maintain the shell until the active read takes its weight. A
  // distant wind-up must not make the defender drop both hands.
  const cover=(1-w)*(g.settle??1);
  palm.y+=(near?.074:.092)*cover;
  palm.x-=side*.025*cover;
  palm.z-=.028*cover;
  palm.x+=.018*shift;
  palm.y+=side*.025*shift;
  palm.z+=side*.027*shift;
  if(!near){
    // Sometimes reinforce with the far hand, sometimes keep it wide for
    // a reply. The near wrist remains the same physical contact surface.
    palm.x-=side*((lane==="roof"?.058:.019)+.026*v)*w;
    palm.y+=((lane==="roof"?.151:lane==="temple"?.082:.051)+.04*v)*w;
    palm.z-=((lane==="shin"?.026:.043)-.031*v)*w;
    return;
  }
  const lift=.018*v;
  switch(lane){
    case "shell": palm.x+=side*.059*w; palm.y+=.079*w; palm.z-=.047*w; break;
    case "temple": palm.x+=side*.074*w; palm.y+=.114*w; palm.z-=.037*w; break;
    case "roof": palm.x-=side*.049*w; palm.y+=.179*w; break;
    case "scoop": palm.x-=side*.071*w; palm.y-=.041*w; palm.z+=.058*w; break;
    case "ribs": palm.x+=side*.032*w; palm.y+=.062*w; palm.z-=.048*w; break;
    case "elbow": palm.x-=side*.037*w; palm.y+=.04*w; palm.z+=.049*w; break;
    case "shin": palm.x+=side*.074*w; palm.y-=.118*w; palm.z+=.056*w; break;
    case "catch": palm.x-=side*.041*w; palm.y+=.062*w; palm.z+=.047*w; break;
  }
  palm.x+=side*(lift*w+.038*r);
  palm.y+=lift*w-.049*r+.036*brush;
  palm.z+=lift*w-.019*r;
}
