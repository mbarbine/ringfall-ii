// src/crowd-life.js — Bounded, presentation-only responses to visible arena state.
import {visibleTension} from './crowd.js';

const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
const smooth=n=>{const t=clamp(n);return t*t*(3-2*t);};
const finite=(n,fallback=0)=>Number.isFinite(n)?n:fallback;
const live=m=>m.version>=39 && (!m.phase || m.phase==='live') && !m.showground &&
  !m.intermission && !(m.result?.tick<=m.tick);
const visible=f=>f && !f.eliminated && Number.isFinite(f.x) && Number.isFinite(f.z);

// Project a short visible ringside travel lane. No future input or impact is read.
export function ringsideLanes(m,out=[]){
  out.length=0;
  if(!live(m))return out;
  for(const f of m.players.slice(0,4)){
    if(!visible(f)||!f.outside)continue;
    const vx=f.vx??0,vz=f.vz??0,speed=Math.hypot(vx,vz);
    if(!Number.isFinite(speed)||speed<.75)continue;
    const travel=Math.min(1.35,speed*.28);
    out.push({x:f.x,z:f.z,dx:vx/speed*travel,dz:vz/speed*travel});
  }
  return out;
}
export function approachResponse(seat,lanes,out={}){
  out.strength=0;out.x=seat.x;out.z=seat.z;
  for(const lane of lanes){
    const x=seat.x-lane.x,z=seat.z-lane.z,span=lane.dx**2+lane.dz**2;
    const along=x*lane.dx+z*lane.dz;
    if(!Number.isFinite(along)||along<=0||!span)continue;
    const t=clamp(along/span),nx=lane.x+lane.dx*t,nz=lane.z+lane.dz*t;
    const gap=Math.hypot(seat.x-nx,seat.z-nz);
    // Outside the response radius, a finite gap contributes zero. Keep the
    // original path for non-finite geometry or an earlier indeterminate read.
    if(gap>=1.7 && Number.isFinite(gap) && Number.isFinite(x) && Number.isFinite(z) && out.strength>=0)continue;
    const distance=Math.hypot(x,z);
    const strength=.55*smooth((1.7-gap)/1.45)*smooth((distance-gap)/.55)*smooth((2.8-distance)/1.1);
    if(strength<=out.strength)continue;
    // At an exact projected intersection use the current body position to
    // retain a defined retreat heading, rather than jump across the lane.
    out.strength=strength;out.x=gap>.05?nx:lane.x;out.z=gap>.05?nz:lane.z;
  }
  return out;
}

// A referee's welfare attention belongs to the actual active hold/count,
// not an unrelated fallen participant elsewhere on a multi-wrestler card.
export function officialConcern(m){
  if(!live(m))return null;
  for(const [kind,hold] of [['hold',m.lock],['standing-count',m.standCount]]){
    const fighter=m.players[hold?.defender];
    if(hold && visible(fighter) && !fighter.outside)return {kind,fighter,age:Math.max(0,finite(hold.age))};
  }
  const fighter=m.players.find(f=>visible(f)&&!f.outside&&['down','grounded','caught'].includes(f.mode));
  if(fighter)return {kind:'down',fighter,age:Math.max(0,finite(fighter.age))};
  const held=m.players.find(f=>visible(f)&&!f.outside&&['trapped','held'].includes(f.mode));
  return held?{kind:'held',fighter:held,age:Math.max(0,finite(held.age))}:null;
}
export function concernStrength(read,reduced){
  if(!read)return 0;
  if(reduced)return .48;
  const rise=smooth(read.age/24);
  if(read.kind==='hold'||read.kind==='standing-count')return .28+.62*rise;
  if(read.kind==='held')return .62*rise;
  return rise*smooth(Math.max(0,finite(read.fighter.duration,180)-read.age)/21);
}

// Reuse the existing fill and terrace lighting. No extra lights, exposure
// changes, predicted hits, or effects when the user requests reduced motion.
export function sustainedAtmosphere(m,reduced=false){
  if(reduced||!live(m))return null;
  const tension=visibleTension(m);
  return tension?{x:tension.x,z:tension.z,amount:clamp(tension.power),kind:tension.kind}:null;
}

// A crowd reaction belongs to a spatial section. Unknown historical positions
// use the center instead of inventing alternating left/right impacts.
export function crowdSection(event){
  const x=[event.surfaceImpact?.x,event.contact?.x,event.x,event.edge?.[0],event.deck?.[0]].find(Number.isFinite);
  const pan=x===undefined?0:clamp(x*.18,-.7,.7);
  return {section:pan<-.18?0:pan>.18?2:1,pan};
}
export function offerCrowdReaction(rows,event,at,intensity){
  if(!Number.isFinite(at)||!Number.isFinite(intensity)||intensity<=0)return;
  const route=crowdSection(event),prior=rows[route.section];
  if(!prior||intensity>prior.intensity)rows[route.section]={event,at,intensity:clamp(intensity),...route};
}
export function selectCrowdReactions(rows){
  return rows.filter(Boolean).sort((a,b)=>b.intensity-a.intensity||a.at-b.at||a.section-b.section).slice(0,2)
    .sort((a,b)=>a.at-b.at||a.section-b.section);
}
export function crowdReactionBudget(){return {clock:-Infinity,last:[-Infinity,-Infinity,-Infinity],ends:[]};}
export function admitCrowdReaction(state,section,at,end){
  if(!Number.isInteger(section)||section<0||section>2||!Number.isFinite(at)||!Number.isFinite(end)||end<=at||at<state.clock)return false;
  state.clock=at;
  state.ends=state.ends.filter(t=>t>at);
  if(at-state.last[section]<.27||state.ends.length>=3)return false;
  state.last[section]=at;state.ends.push(end);return true;
}

// The sound host provides its existing mix primitives, so all scheduled
// voices remain under the same mute/seek cleanup and soft limiter.
export function playCrowdReaction(ctx,bus,row,profile,{position,envelope,playSource}){
  if(!bus.crowd)return false;
  const {event,at,intensity,section,pan}=row;
  const seed=Math.abs(Number.isSafeInteger(event.n)?event.n:0);
  const [delay,sustain,gain,cutoff]=profile;
  const rate=.92+(seed%6)*.03;
  const cue=at+delay+(seed%5)*.014;
  const offset=.17+(seed*7%13)*.084;
  const length=Math.min(.39+sustain*intensity,(bus.crowd.duration-offset)/rate);
  if(!(length>.13)||!admitCrowdReaction(bus.crowdBudget,section,at,cue+length))return false;
  const clip=ctx.createBufferSource();clip.buffer=bus.crowd;clip.playbackRate.value=rate;
  const out=position(ctx,pan),room=ctx.createBiquadFilter();room.type='lowpass';
  room.frequency.setValueAtTime(cutoff,cue);
  clip.connect(room).connect(envelope(ctx,out,cue,.57*gain*intensity,length,.102));
  playSource(ctx,clip,cue,cue+length,offset);
  return true;
}
