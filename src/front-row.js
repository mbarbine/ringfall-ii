// src/front-row.js
import {crowdAttention,fanResponse,crowdCueLimit,crowdHistoryLimit,observedEventEnd} from './crowd.js';
import {crowdIdentity} from './crowd-personality.js';
import {studio} from './ultra.js';
import {ringsideLanes,approachResponse} from './crowd-life.js';

const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
const concern=new Set(['worry','disbelief','frustration','gasp']);
const applause=new Set(['applaud','respect','relief','rally','celebrate']);

// The fully rigged front row uses the same observed reaction as the terraces.
// Clip weights and small arm offsets stay outside the authority and its RNG.
export function frontRowPose(read,fan,tick,heat,reduced,out={}) {
  reduced=reduced||studio.crowd===0;
  const energy=clamp(fan.energy*studio.crowd,0,1.25);
  const amount=reduced?0:clamp(read.strength*energy);
  const anticipate=reduced?0:clamp(read.anticipation*energy);
  const rhythm=reduced?0:Math.sin(tick/60*fan.tempo*1.55+fan.phase);
  const worried=concern.has(read.mood)?amount:0;
  const pleased=applause.has(read.mood)?amount:0;
  const counting=read.mood==='count'?amount:0;
  const ambient=reduced?0:clamp(heat)*energy*.12;
  out.cheer=clamp(pleased*(fan.quiet?.46:1)+ambient*(1-worried));
  out.lean=clamp(.022*rhythm*energy+.075*anticipate-.13*worried+.052*counting,-.17,.15);
  out.turn=reduced?0:.025*rhythm;
  out.worry=worried;
  out.count=counting;
  out.lean*=reduced?0:1;
  out.lift=reduced?0:.008*Math.abs(rhythm)*energy;
  return out;
}

function joints(fan) {
  return ['leftShoulder','leftElbow','rightShoulder','rightElbow'].map(name=>{
    const bone=fan.group.getObjectByName(name);
    return bone?{name,bone,source:bone.quaternion.clone()}:null;
  }).filter(Boolean);
}

// The front row backs out of the splash zone, then returns to the same
// assigned seats. Event coordinates survive camera cuts and replay seeks.
export function recoilFromSeat(seat,impact,tick){
  if(!impact)return 0;
  const distance=Math.hypot(seat.x-impact.x,seat.z-impact.z);
  const age=tick-impact.t-1.4*distance;
  if(!Number.isFinite(distance)||!Number.isFinite(age)||distance>=8||age<0||age>102)return 0;
  const approach=clamp(age/13),returning=clamp((age-32)/70);
  return clamp((8-distance)/5)*(1-(1-approach)**2)*(1-returning*returning*(3-2*returning));
}

// Observe only the bounded played prefix, once per frame. Keep independent
// impact zones so a distant later crash cannot reset a nearby spectator.
export function ringsideImpacts(m,out=[]){
  out.length=0;
  if(m.version<39)return out;
  const point=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.z);
  const oldTable=e=>m.table?.broken && point(m.table) &&
    (e.prop==="table" || e.prop==null &&
      (/^through the table$/i.test(e.label??"") || m.table.brokeAt===e.t));
  const events=m.events??[],end=observedEventEnd(events,m.tick);
  for(let i=end-1;i>=Math.max(0,end-crowdHistoryLimit)&&out.length<crowdCueLimit;i--){
    const e=events[i];
    if(!Number.isFinite(e.t)||e.t>m.tick||m.tick-e.t>=116)continue;
    const recorded=e.contact??e;
    if(!(e.type==="dive-miss" && e.contact?.surface==="floor" && point(e.contact) ||
      e.type==="gear-break" && e.prop==="chair" && point(recorded) ||
      e.type==="break" && (point(recorded) || oldTable(e))))continue;
    // The parent receipt owns time; a nested contact may lack a clock.
    // Only an actual legacy table break may fall back to the table center.
    out.push(point(recorded)?recorded.t===e.t?recorded:{x:recorded.x,z:recorded.z,t:e.t}:
      {x:m.table.x,z:m.table.z,t:e.t});
  }
  return out;
}
export function ringsideImpact(m){return ringsideImpacts(m)[0];}

export function drawFrontRow(set,m,heat,reduced) {
  const frame=crowdAttention(m,set.frontAttention??={});
  const settled=reduced||studio.crowd===0;
  const impacts=set.frontImpacts??=[];
  const lanes=set.frontLanes??=[];
  if(settled){impacts.length=0;lanes.length=0;}else{ringsideImpacts(m,impacts);ringsideLanes(m,lanes);}
  for(const [index,f] of set.fans.entries()) {
    const seed=m.options.seed,count=m.players.length;
    if(f.bookingSeed!==seed || f.bookingCount!==count) {
      f.bookingSeed=seed;f.bookingCount=count;
      f.seat={x:f.seat?.x??f.group.position.x,z:f.seat?.z??f.group.position.z,level:f.base,row:0,index:1000+index};
      f.seat.fan=crowdIdentity(seed,f.seat.index,count,f.seat);
    }
    const fan=f.seat.fan;
    // A sign belongs to this person. Keep their body reaction on the same
    // side as the stable allegiance already used to write their placard.
    const favorite=f.sign?.panel?.userData.cue?.favorite;
    if(Number.isInteger(favorite)&&favorite>=0&&favorite<count)fan.favorite=favorite;
    const read=fanResponse(frame,f.seat,fan.phase,f.reaction??={});
    const pose=frontRowPose(read,fan,m.tick,heat,settled,f.frontPose??={});
    // Reset only our own offsets before evaluating the archived source clip.
    // A backward seek must not accumulate shoulder rotations or cheer weight.
    if(!f.sign) {
      f.frontJoints??=joints(f);
      // Three may skip writing an unchanged track on a repeated tick. Restore
      // its last evaluated value, not bind pose, before sampling it again.
      for(const j of f.frontJoints)j.bone.quaternion.copy(j.source);
      if(f.idle && f.cheer && f.idle!==f.cheer) {
        f.idle.setEffectiveWeight(1-pose.cheer);
        f.cheer.setEffectiveWeight(pose.cheer);
      }
      f.idle?.getMixer().setTime(fan.phase*.09+(settled?0:m.tick/60*fan.tempo));
      for(const j of f.frontJoints)j.source.copy(j.bone.quaternion);
      for(const {name,bone} of f.frontJoints) {
        const right=name.startsWith('right');
        if(name.endsWith('Shoulder')) {
          bone.rotateX(-.93*pose.worry-(right?.82*pose.count:0));
          bone.rotateZ((right?-1:1)*.12*pose.worry);
        }else bone.rotateX(-.77*pose.worry-(right?.27*pose.count:0));
      }
    }
    const focus=read.cue??frame;
    const direction=Math.atan2(focus.x-f.seat.x,focus.z-f.seat.z)-f.angle;
    const turn=Math.atan2(Math.sin(direction),Math.cos(direction));
    // Each spectator follows the strongest current local recoil envelope.
    // The newest cue wins an exact tie; no extra displacement is accumulated.
    let step=0,location;
    for(const impact of impacts){
      const amount=recoilFromSeat(f.seat,impact,m.tick);
      if(amount>step){step=amount;location=impact;}
    }
    const approach=approachResponse(f.seat,lanes,f.frontApproach??={});
    if(approach.strength>step){step=approach.strength;location=approach;}
    const away=step?Math.atan2(f.seat.x-location.x,f.seat.z-location.z):0;
    f.group.position.x=f.seat.x+.64*step*Math.sin(away);
    f.group.position.z=f.seat.z+.64*step*Math.cos(away);
    f.retreat=step;
    f.group.rotation.x=pose.lean-.22*step;
    f.group.rotation.y=f.angle+clamp(turn,-.44,.44)*(settled?0:.22+.52*read.strength)+pose.turn;
    f.group.scale.y=1;
    f.group.position.y=f.base+pose.lift;
  }
}
