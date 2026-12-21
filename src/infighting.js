import {engaged} from "./grip-policy.js";
import {tieSteeringBlocked,boundedTieTurn} from "./hold-stability.js";
// src/infighting.js
import { blendFor } from "./spotbook.js";
import { sample } from "./initiative.js";
import { amendActionInstance } from "./action-state.js";

// Each arc has a different windup, contact height, elbow/knee path, trunk
// rotation and recovery. Timings are measured on the authority's 60 Hz clock.
export const arcs = {
  tie_headbutt:{name:"Collar-lock Headbutt",contact:9,release:22,cost:9,damage:9,zone:"head",
    power:1.02,turn:.09,duck:.054},
  collar_slap:{name:"Collar Slap",contact:7,release:18,cost:5,damage:6,zone:"head",
    power:.76,swing:.27,rise:.09,turn:.41,duck:.03},
  clinching_knee:{name:"Rising Switch Knee",contact:10,release:22,cost:8,damage:8,zone:"body",
    power:.94,knee:true,swing:.14,rise:.16,turn:.28,duck:.08},
  short_hook: {contact:12,release:25,cost:6,zone:"body",power:.62},
  tie_knee: {contact:16,release:31,cost:9,zone:"body",power:.85,knee:true},
  gate_palm: {name:"Open Gate Palm",contact:10,release:23,cost:6,damage:6,zone:"head",
    power:.65,swing:-.13,rise:.16,turn:.18,duck:.04},
  lotus_knee: {name:"Lotus Rise",contact:14,release:29,cost:9,damage:9,zone:"body",
    knee:true,power:.88,swing:-.08,rise:.12,turn:.27,duck:.08},
  volta_hook: {name:"Volta Hook",contact:15,release:29,cost:8,damage:9,zone:"head",
    power:.86,swing:.21,rise:.04,turn:.43,duck:.13},
  meia_knee: {name:"Meia Volta",contact:17,release:32,cost:10,damage:10,zone:"body",
    knee:true,power:1,swing:.24,rise:.07,turn:.46,duck:.05},
  frame_cross: {name:"Frame Cross",contact:13,release:26,cost:7,damage:7,zone:"body",
    power:.73,swing:-.16,rise:-.12,turn:.29,duck:.07},
  anchor_knee: {name:"Anchor Knee",contact:12,release:26,cost:7,damage:7,zone:"body",
    knee:true,power:.72,swing:.095,rise:-.08,turn:.15,duck:.12},
  yard_upper: {name:"Yard Uppercut",contact:16,release:32,cost:10,damage:11,zone:"head",
    power:1.06,swing:.06,rise:-.22,turn:.37,duck:.16},
  piston_knee: {name:"Piston Knee",contact:15,release:30,cost:9,damage:9,zone:"body",
    knee:true,power:.94,swing:.04,rise:.18,turn:.21,duck:.13},
};
const paths=[["gate_palm","lotus_knee"],["volta_hook","meia_knee"],
  ["frame_cross","anchor_knee"],["yard_upper","piston_knee"]];

export function insideChoice(f,input,previous) {
  const kick=input.act==="kick";
  const x=input.x??0,z=input.z??0;
  const lateral=x*Math.cos(f.angle)-z*Math.sin(f.angle);
  const drive=x*Math.sin(f.angle)+z*Math.cos(f.angle);
  const side=Math.abs(lateral)>.38?Math.sign(lateral):
    previous?-previous.side:(f.hits+f.throws+f.slot)%2?-1:1;
  if(!previous && Math.hypot(x,z)<.48)return {id:kick?"tie_knee":"short_hook",side};
  // Movement in fighter space biases the style mix. A clean link favors
  // the free side and discourages repeating the same motion twice.
  const bias=[Math.max(0,drive),Math.abs(lateral),Math.max(0,-drive),
    Math.max(0,drive*.63-lateral*side*.2)];
  const weights=blendFor(f).map((w,i)=>w+9*bias[i]+
    (i===2 && f.stamina<20?4:0)-(previous?.id===paths[i][+kick]?15:0));
  return {id:paths[weights.indexOf(Math.max(...weights))][+kick],side};
}

// Reserve a little stamina for the next link. A deliberate stick call
// always wins, even when the defender looks ready for that particular arc.
export function pressureInside(m,f,p,input,previous) {
  const basic=insideChoice(f,input,previous);
  const brawl=m.options.format==="brawl";
  if(m.options.mode==="training" || Math.hypot(input.x??0,input.z??0)>=.48 ||
     (!previous && !brawl && !p.guard && f.stamina>=arcs[basic.id].cost))return basic;
  const weights=blendFor(f);
  let id=basic.id,best=-Infinity;
  for(const [i,path] of paths.entries()) {
    const key=path[Number(input.act==="kick")],a=arcs[key];
    if(f.stamina<a.cost)continue;
    const finish=previous?.chain===2 || p.poise<28;
    const value=weights[i]*.55+sample(m,f,m.tick,860+i)*3+
      (finish || brawl?a.power*5:0)+(p.guard?(17-a.contact)*.48:0)-
      Math.max(0,a.cost+9-f.stamina)*.9-(previous?.id===key?10:0);
    if(value>best){id=key;best=value;}
  }
  return {id,side:basic.side};
}

export const insideInput=input=>input.guard && !input.run &&
  (input.act==="punch" || input.act==="kick");
export function counterWindow(m,f,tick=m.tick) {
  if(m.version<23 || f.mode!=="held" || f.stamina<5)return false;
  const rival=m.players[f.target], beat=rival?.inside;
  if(!beat || rival.target!==f.slot || beat.outcome!=="block")return false;
  const lag=tick-beat.t-arcs[beat.id].contact;
  return lag>0 && lag<=16;
}

// Advance the pair about a common centre. The body solver then projects
// both footprints together against the ring, scenery and other wrestlers.
export function steerTie(m,inputs) {
  for(const f of m.players) {
    if(f.mode!=="grip" || f.rear)continue;
    const p=m.players[f.target];
    if(p?.mode!=="held" || p.target!==f.slot || m.version>=39&&p.outside!==f.outside)continue;
    if(!f.age)continue;
    let a=inputs[f.slot];
    const b=inputs[p.slot];
    const haul=m.version>=32 && f.haul && m.tick-f.haul.start<39 && !a.guard && !f.inside && !f.commit;
    if(f.haul && !haul){delete f.haul;amendActionInstance(f);}
    if(haul && !a.act && !a.guard && Math.hypot(a.x,a.z)<.2) {
      const length=Math.hypot(f.haul.x,f.haul.z);
      a={...a,x:length>.2?f.haul.x/length:-Math.sin(f.angle),
        z:length>.2?f.haul.z/length:-Math.cos(f.angle)};
    }
    if(haul) {
      const length=Math.max(1,Math.hypot(a.x,a.z));
      a={...a,x:a.x/length,z:a.z/length};
    }
    const gap=Math.hypot(p.x-f.x,p.z-f.z);
    const at=gap>1e-6 ? Math.atan2(p.x-f.x,p.z-f.z) : f.angle;
    const linked=engaged(m,f,p);
    const strength=(linked || f.stamina>3) && !a.guard && !a.act && !f.inside && f.age>4 ? 1 : 0;
    const travel=Math.min(1,Math.hypot(a.x,a.z))*strength;
    // Standing ties already have a fitted entry step. Translating the roots
    // again doubled that step and also displaced carry dismounts.
    if(!travel || f.rack?.exit || p.rack?.exit || m.version>=39&&tieSteeringBlocked(f)) {
      f.speed=p.speed=0;
      continue;
    }
    let turn=travel*(a.x*Math.cos(at)-a.z*Math.sin(at))*.049;
    if(m.version>=39){const pivot=boundedTieTurn(turn,f.tieTurnSpent,!!haul);turn=pivot.turn;f.tieTurnSpent=pivot.spent;}
    const speed=(haul?.043:.023)*travel*(b.guard && p.stamina>3?.41:1);
    const midX=(f.x+p.x)/2+speed*a.x,midZ=(f.z+p.z)/2+speed*a.z;
    const radius=gap/2;
    if(travel&&!linked)f.stamina-=.072*travel;
    for(const who of [f,p]) {
      const sign=who===f?-1:1;
      const x=midX+sign*Math.sin(at+turn)*radius,z=midZ+sign*Math.cos(at+turn)*radius;
      const d=Math.hypot(x-who.x,z-who.z);
      who.distance+=d;
      who.speed=d*60;
      who.angle=at+turn+(who===f?0:Math.PI);
      who.x=x;who.z=z;
    }
  }
}

// Only react to a committed motion or observed block. Different fighters
// choose different release points without reading the other seat's inputs.
export function insideBot(m,f) {
  if(m.version<23 || m.options.mode==="training" || f.rear)return;
  const p=m.players[f.target];
  if(!p)return;
  const level={rookie:.18,normal:.42,hard:.69}[m.options.difficulty];
  if(f.mode==="held" && p.inside) {
    const b=p.inside, age=m.tick+1-b.t;
    if(counterWindow(m,f,m.tick+1) && age===arcs[b.id].contact+9 &&
       sample(m,f,b.t,828)<level)return {act:"grapple",guard:f.stamina>12};
    if(age>=7)return {guard:sample(m,f,b.t,829)<level+(b.chain>1?.19:0)};
  }
  if(f.mode!=="grip")return;
  const [fast,spin,mat,rough]=blendFor(f);
  const rush=m.version>=27 && m.options.format==="brawl"?.16:0;
  const b=f.inside;
  if(b) {
    const lag=m.tick+1-b.t-arcs[b.id].contact;
    if(lag!==6 || b.outcome!=="hit")return {};
    if(b.chain<3 && f.stamina>=13 && sample(m,f,b.t,833)<.36+rough*.04+rush)
      return {act:arcs[b.id].knee?"punch":"kick",guard:true};
    if(f.hype>=75)return {act:"action"};
    return mat>7?{act:"dodge"}:{act:"grapple"};
  }
  if(f.age===10 && !f.gripSpent && !f.gripLink && f.hype<75 && f.stamina>19 &&
     sample(m,f,m.tick,831)<.13+(rough+fast)*.016+rush) {
    const side=sample(m,f,m.tick,832)>.5?1:-1;
    return {act:sample(m,f,m.tick,834)<.27+spin*.046?"kick":"punch",guard:true,
      x:side*Math.cos(f.angle),z:-side*Math.sin(f.angle)};
  }
}
