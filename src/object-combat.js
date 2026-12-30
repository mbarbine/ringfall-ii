// src/object-combat.js
import {riseAt} from "./climb.js";
import {sections} from "./ringside-kit.js";
import {equipped,rearHit} from "./held-combat.js";
// The authority owns acquisition, release, swept contact and the resting prop.
// Presentation samples these trajectories; it never manufactures a hit.
import {equipment, heldPiece, loosePiece, updatePiece, releasePiece, fixedBetween} from "./environment.js";
import {moves, moveAt, venues} from "./league.js";
import {envSwingMove, envThrowMove, heldThrust} from "./environment-moves.js";
import {bodyOnTable, tableOnFloor, cutsTable, tableSize} from "./table.js";

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const floorAt=(m,x,z)=> {
  const v=venues[m.options.venue];
  return v.ring && (Math.abs(x)>v.x || Math.abs(z)>v.z) ? -.67 : 0;
};
export const objectProfiles=Object.freeze({
  ...Object.fromEntries(Object.entries(sections).map(([kind,s])=>[kind,s.profile])),
  chair:Object.freeze({mass:6,radius:.30,speed:8.7,release:9,grip:.76}),
  bin:Object.freeze({mass:4,radius:.33,speed:7.8,release:11,grip:.52}),
});

export function objectArc(air,tick) {
  const time=Math.max(0,(tick-air.t)/60);
  return {x:air.x+air.vx*time,z:air.z+air.vz*time,
    y:air.y+air.vy*time-4.9*time*time};
}

export function objectStyle(kind,guard) {
  return kind==="chair" ? guard?"chair_thrust":"chair_sweep" : guard?"bin_overhead":"bin_bash";
}

function place(m,f,obj,braced,emit) {
  releasePiece(m,f);
  const x=f.x+.72*Math.sin(f.angle),z=f.z+.72*Math.cos(f.angle);
  updatePiece(m,obj.kind,{x,z,owner:null,braced,outside:floorAt(m,x,z)<0,restAngle:f.angle,
    restTilt:braced?0:Math.PI/2,pickup:null,windup:null,flight:null,
    settle:{t:m.tick,x,z,y:floorAt(m,x,z),vx:.35*Math.sin(f.angle),vz:.35*Math.cos(f.angle),
      vy:braced?.1:.8,angle:f.angle,spin:braced?0:1.3}});
  Object.assign(emit(m,braced?"gear-set":"gear-drop",f,null,
    equipment[obj.kind].name+(braced?" set for a landing":" dropped")),{prop:obj.kind});
}

export function objectAction(m,f,p,input,hooks) {
  if(m.version<31 || f.mode!=="ready" || !m.objects)return false;
  const key=input.act, held=heldPiece(m,f.slot);
  if(key==="prop") {
    if(held) {
      place(m,f,held,!!input.guard,hooks.emit);
      f.objectMove=null;
      return true;
    }
    // Keep the existing lift intent when a downed rival is within reach.
    if(p?.mode==="down" && distance(f,p)<1.55 && f.outside===p.outside &&
      !(!p.landed && p.age<13 && bodyOnTable(m,p)) &&
      !(tableOnFloor(m,f) && cutsTable(m.table,f,p)) && !fixedBetween(m,f,p))return false;
    const piece=loosePiece(m,f);
    if(!piece)return false;
    hooks.state(f,"pickup",15);
    f.objectMove={kind:piece.kind,style:"pickup",t:m.tick,x:piece.x,z:piece.z,side:1};
    updatePiece(m,piece.kind,{pickup:{slot:f.slot,t:m.tick,at:m.tick+15},settle:null});
    hooks.emit(m,"gear-reach",f,null,"Reaching for "+equipment[piece.kind].name);
    return true;
  }
  if(!held || !p)return false;
  const thrust=key==="headbutt" && f.outside===p.outside && heldThrust(m,held);
  if(thrust) {
    if(!hooks.startMove(f,thrust,p,m.version))return true;
    f.objectMove={kind:held.kind,style:held.kind+"_drive",moveId:thrust,range:distance(f,p),t:m.tick};
    const event=hooks.emit(m,"gear-swing",f,p,moves[thrust].displayName);
    Object.assign(event,{prop:held.kind,side:f.objectMove.side});
    return true;
  }
  if(key==="punch") {
    // At rules >= 39 a held-piece swing resolves as its named
    // environmental move (chair sweep / overhead, bin sweep / overhead);
    // older versions keep the generic prop move, byte for byte.
    const swingId=m.version>=39?envSwingMove(held.kind,!!input.guard):null;
    if(!hooks.startMove(f,swingId??"prop",p,m.version))return false;
    f.objectMove={kind:held.kind,style:objectStyle(held.kind,input.guard),moveId:swingId??"prop",
      side:held.uses%2?1:-1,t:m.tick,...(sections[held.kind]?{range:distance(f,p)}:{})};
    const event=hooks.emit(m,"gear-swing",f,p,
      equipment[held.kind].name+(input.guard?" · close pressure":" · sweeping strike"));
    Object.assign(event,{prop:held.kind,side:f.objectMove.side});
    return true;
  }
  if(key==="kick" || key==="throw") {
    if(!hooks.startMove(f,"prop_throw",p,m.version))return false;
    const profile=objectProfiles[held.kind];
    const stick=Math.hypot(input.x??0,input.z??0);
    // A deliberate direction wins. A neutral throw aims along the acquired
    // opponent line, then stays committed instead of homing in flight.
    const angle=stick>.55?Math.atan2(input.x,input.z):f.angle;
    f.objectMove={kind:held.kind,style:"throw",moveId:m.version>=39?envThrowMove(held.kind):null,side:1,t:m.tick,releaseAt:profile.release,angle};
    updatePiece(m,held.kind,{windup:{slot:f.slot,t:m.tick,at:m.tick+profile.release,angle},settle:null});
    return true;
  }
  return false;
}

// Segment versus a vertical body interval: fast gear cannot tunnel between
// tick endpoints, and a can at shoulder height cannot hit a prone ankle.
export function sweptObjectContact(a,b,f,radius) {
  const prone=["down","covered","grounded","out"].includes(f.mode);
  const jump=f.mode==="jump"?.72*Math.sin(Math.PI*clamp(f.age/34,0,1)):0;
  const floor=(f.outside?-.67:0)+riseAt(f);
  const center={x:f.x-(prone?.9:0)*Math.sin(f.angle),z:f.z-(prone?.9:0)*Math.cos(f.angle)};
  const dx=b.x-a.x,dz=b.z-a.z,dy=b.y-a.y,den=dx*dx+dz*dz;
  const reach=radius+(prone?.58:.30);
  const bottom=floor+jump+.12,top=floor+jump+(prone?.43:1.78);
  const rx=a.x-center.x,rz=a.z-center.z;
  let enter=0,leave=1;
  if(den<1e-12) {
    if(rx*rx+rz*rz>reach*reach)return null;
  } else {
    const linear=2*(rx*dx+rz*dz),constant=rx*rx+rz*rz-reach*reach;
    const discriminant=linear*linear-4*den*constant;
    if(discriminant<0)return null;
    const root=Math.sqrt(discriminant);
    enter=Math.max(enter,(-linear-root)/(2*den));
    leave=Math.min(leave,(-linear+root)/(2*den));
  }
  if(Math.abs(dy)<1e-12) {
    if(a.y<bottom-radius || a.y>top+radius)return null;
  } else {
    const t0=(bottom-radius-a.y)/dy,t1=(top+radius-a.y)/dy;
    enter=Math.max(enter,Math.min(t0,t1));
    leave=Math.min(leave,Math.max(t0,t1));
  }
  if(enter>leave)return null;
  return {k:enter,x:a.x+dx*enter,y:a.y+dy*enter,z:a.z+dz*enter};
}

export function sweptObjectBox(a,b,box,radius) {
  let enter=0,leave=1;
  for(const axis of ["x","y","z"]) {
    const delta=b[axis]-a[axis],low=box.min[axis]-radius,high=box.max[axis]+radius;
    if(Math.abs(delta)<1e-9) {if(a[axis]<low || a[axis]>high)return null;continue;}
    const t0=(low-a[axis])/delta,t1=(high-a[axis])/delta;
    enter=Math.max(enter,Math.min(t0,t1));leave=Math.min(leave,Math.max(t0,t1));
    if(enter>leave)return null;
  }
  return {k:enter,x:a.x+(b.x-a.x)*enter,y:a.y+(b.y-a.y)*enter,z:a.z+(b.z-a.z)*enter};
}

function impact(m,obj,air,point,target,hooks) {
  const source=m.players[air.slot];
  const toward=Math.atan2(-air.vx,-air.vz);
  const guard=target.guard && Math.cos(target.angle-toward)>.15;
  const before=target.hp;
  const prone=["down","covered","grounded"].includes(target.mode);
  // The projectile impact resolves with the named environmental throw at
  // rules >= 39 (identical damage data to prop_throw by construction);
  // the event carries the env move id either way it is recorded below.
  const envThrow=m.version>=39?envThrowMove(obj.kind):null;
  const move=(envThrow && moveAt(envThrow,m.version)) || moves.prop_throw;
  if(guard) {
    target.stamina=Math.max(0,target.stamina-12);
    target.blocks++;
    target.guardContact={t:m.tick,side:air.side??1,force:.9};
    const e=hooks.emit(m,"block",target,source,"Blocked "+equipment[obj.kind].name);
    Object.assign(e,{attacker:source.slot,defender:target.slot,move:"prop_throw",outcome:"block",
      zone:"guard",side:air.side??1,axis:air.angle,impulse:.84,prop:obj.kind,damage:0,moveId:move.id});
    if(target.stamina===0 && !prone)hooks.state(target,"stun",24);
  } else {
    const partner=m.players[target.target];
    if(partner?.target===target.slot && ["grip","held","cover","covered","lock","trapped"].includes(target.mode)) {
      hooks.ready(partner);
      if(m.pin && [m.pin.attacker,m.pin.defender].includes(target.slot))m.pin=null;
      if(m.lock && [m.lock.owner,m.lock.defender].includes(target.slot))m.lock=null;
    }
    releasePiece(m,target);
    const e=hooks.observeHit(m,source,target,move,"gear-hit");
    Object.assign(e,{attacker:source.slot,defender:target.slot,move:"prop_throw",outcome:"hit",moveId:move.id,
      zone:point.y>(target.outside?-.67:0)+riseAt(target)+1.34?"head":"body",
      side:air.side??1,axis:air.angle,impulse:.96,prop:obj.kind,damage:before-target.hp,
      label:equipment[obj.kind].name+" · Air Mail"});
    target.poise=Math.max(0,target.poise-20);
    if(target.climb){
      hooks.dropFromSupport(m,target,source,hooks,false);
      return guard;
    }
    if(prone) {
      target.wake=null;
      if(target.mode!=="down") {
        hooks.state(target,"down",50);
        target.landed=true;
      } else target.duration=Math.max(target.duration,target.age+26);
    } else if(target.poise<=0)hooks.knockdown(m,target,110/60);
    else hooks.state(target,"stun",26);
    target.reaction={t:m.tick,duration:24,angle:air.angle,travel:.32,impulse:.96,
      mode:prone?"ground":"reel",side:air.side??1,zone:e.zone,settle:18};
    if(equipped(m) && !prone && rearHit(target,air.angle)){
      e.rear=true;
      target.reaction.rearGear="drive";
    }
    hooks.terminal(m,source,target);
  }
  return guard;
}

function settle(m,obj,air,point,guard=false) {
  const floor=floorAt(m,point.x,point.z);
  updatePiece(m,obj.kind,{x:point.x,z:point.z,outside:floor<0,flight:null,windup:null,
    braced:false,restAngle:air.angle,restTilt:Math.PI/2,
    brokenAt:obj.uses<=0?m.tick:null,
    settle:{t:m.tick,x:point.x,z:point.z,y:Math.max(floor,point.y-.25),
      vx:air.vx*(guard?-.16:.17),vz:air.vz*(guard?-.16:.17),vy:.9,
      angle:air.angle,spin:guard?-2.5:2.1}});
}

export function objectTick(m,hooks,{damage=true}={}) {
  if(m.version<31 || !m.objects)return;
  if(m.objectTickAt===m.tick)return;
  m.objectTickAt=m.tick;
  for(const obj of m.objects) {
    if(obj.pickup) {
      const f=m.players[obj.pickup.slot];
      if(!f || f.mode!=="pickup" || f.objectMove?.t!==obj.pickup.t || distance(f,obj)>1.5 || fixedBetween(m,f,obj)) {
        updatePiece(m,obj.kind,{pickup:null});
      } else if(m.tick>=obj.pickup.at) {
        updatePiece(m,obj.kind,{owner:f.slot,pickup:null,braced:false,settle:null,
          releasedAt:null,releasedFrom:null,releasedFlight:null});
        if(equipped(m))hooks.cancelPresses(f,m.tick,"hands-full");
        hooks.emit(m,"pickup",f,null,equipment[obj.kind].name);
      }
      continue;
    }
    if(obj.windup) {
      const wind=obj.windup,f=m.players[wind.slot];
      if(!f || obj.owner!==f.slot || f.mode!=="attack" || f.action!=="prop_throw" ||
          f.objectMove?.t!==wind.t) {
        // Every incapacitation path must disarm a canceled gather, even when
        // the state transition arrives before the ordinary damage hook.
        if(f && obj.owner===f.slot &&
            ["stun","down","held","thrown","covered","trapped","out"].includes(f.mode))
          releasePiece(m,f);
        else updatePiece(m,obj.kind,{windup:null});
        continue;
      }
      if(m.tick<wind.at)continue;
      const profile=objectProfiles[obj.kind],angle=wind.angle;
      const x=f.x+.52*Math.sin(angle),z=f.z+.52*Math.cos(angle);
      const air={physical:true,t:m.tick,slot:f.slot,x,z,y:(f.outside?-.67:0)+1.23,
        vx:profile.speed*Math.sin(angle),vz:profile.speed*Math.cos(angle),vy:2.1,
        radius:profile.radius,angle,side:f.objectMove.side,spin:obj.kind==="chair"?6.5:4.1};
      updatePiece(m,obj.kind,{owner:null,uses:obj.uses-1,x,z,windup:null,flight:air,braced:false,
        releasedAt:m.tick,releasedFrom:f.slot,releasedFlight:air});
      Object.assign(hooks.emit(m,"gear-throw",f,m.players[f.target],"Air Mail · "+equipment[obj.kind].name),
        {prop:obj.kind,axis:angle});
      continue;
    }
    const air=obj.flight;
    if(air?.physical) {
      const a=objectArc(air,m.tick-1),b=objectArc(air,m.tick);
      const source=m.players[air.slot];
      let closest=null;
      for(const f of m.players) {
        if(f===source || f.eliminated || ["out","carrier","carried","throw","thrown"].includes(f.mode) ||
          (m.options.mode==="tag" && source && f.slot%2===source.slot%2))continue;
        const contact=sweptObjectContact(a,b,f,air.radius);
        if(contact && (!closest || contact.k<closest.point.k))closest={f,point:contact};
      }
      for(const o of m.objects) {
        if(o===obj || o.owner!=null || o.brokenAt!=null || equipment[o.kind]?.portable)continue;
        const spec=equipment[o.kind],floor=o.outside?-.67:0;
        const contact=sweptObjectBox(a,b,{min:{x:o.x-spec.rx,y:floor,z:o.z-spec.rz},
          max:{x:o.x+spec.rx,y:floor+(spec.height??.8),z:o.z+spec.rz}},air.radius);
        if(contact && (!closest || contact.k<closest.point.k))closest={object:o,point:contact};
      }
      if(!m.table.broken) {
        const floor=venues[m.options.venue].ring?-.67:0;
        const contact=sweptObjectBox(a,b,{min:{x:m.table.x-tableSize.width/2,y:floor,z:m.table.z-tableSize.depth/2},
          max:{x:m.table.x+tableSize.width/2,y:floor+tableSize.height,z:m.table.z+tableSize.depth/2}},air.radius);
        if(contact && (!closest || contact.k<closest.point.k))closest={table:true,point:contact};
      }
      if(closest?.table) {
        Object.assign(hooks.emit(m,"gear-clang",source,null,equipment[obj.kind].name+" hits the table"),
          {prop:"table",axis:air.angle});
        settle(m,obj,air,closest.point,true);
        continue;
      }
      if(closest?.object) {
        const hit=closest.object;
        updatePiece(m,hit.kind,{struck:m.tick,bend:air.angle});
        Object.assign(hooks.emit(m,"gear-clang",source,null,
          equipment[obj.kind].name+" hits "+equipment[hit.kind].name),{prop:hit.kind,axis:air.angle});
        settle(m,obj,air,closest.point,true);
        continue;
      }
      if(closest && source) {
        // The referee has stopped the exchange during a count or interval.
        // Props still collide and settle, but cannot restart a finish.
        const blocked=damage?impact(m,obj,air,closest.point,closest.f,hooks):false;
        settle(m,obj,air,closest.point,blocked);
        continue;
      }
      const floor=floorAt(m,b.x,b.z),v=venues[m.options.venue],edge=v.ring?2.5:.15;
      if(b.y<=floor+.22 || Math.abs(b.x)>v.x+edge || Math.abs(b.z)>v.z+edge || m.tick-air.t>90) {
        b.x=clamp(b.x,-v.x-edge,v.x+edge);b.z=clamp(b.z,-v.z-edge,v.z+edge);
        b.y=Math.max(floor+.22,b.y);
        settle(m,obj,air,b);
      } else updatePiece(m,obj.kind,{x:b.x,z:b.z,outside:floor<0});
      continue;
    }
    if(obj.settle && obj.brokenAt==null && obj.owner==null) {
      const s=obj.settle,age=(m.tick-s.t)/60;
      const displacement=(1-Math.exp(-6*age))/6;
      // Floor clearance remains authoritative; visual bounce may never drag
      // a loose prop back through a wrestler that has already displaced it.
      const prior=(1-Math.exp(-6*Math.max(0,age-1/60)))/6;
      const v=venues[m.options.venue],edge=v.ring?2.5:.15;
      const x=clamp(obj.x+s.vx*(displacement-prior),-v.x-edge,v.x+edge),
        z=clamp(obj.z+s.vz*(displacement-prior),-v.z-edge,v.z+edge);
      const outside=floorAt(m,x,z)<0;
      const crossed=outside!==obj.outside;
      const oldFloor=obj.outside?-.67:0;
      updatePiece(m,obj.kind,{x,z,outside,
        ...(crossed?{settle:{...s,t:m.tick,x,z,y:oldFloor+.08,vy:0,
          vx:s.vx*Math.exp(-6*age),vz:s.vz*Math.exp(-6*age)}}:
          age>.65?{settle:null,restAngle:s.angle+s.spin*.65}:{})});
    }
  }
}

// Ownership/release/contact are discrete authority decisions. Reconstruct
// their boundary inside a multi-tick room packet rather than attaching a
// prop early or leaving it in the hand after its projectile has hit.
export function sampleObjectFrames(previous,next,tick,k) {
  if(!previous || !next || previous===next)return previous;
  return previous.map((old,index)=>{
    const obj=next[index];
    if(!obj || obj.kind!==old.kind)return old;
    if(old.owner!=null && obj.owner==null && obj.releasedFrom===old.owner && Number.isFinite(obj.releasedAt)) {
      if(tick<obj.releasedAt)return old;
      const impactAt=obj.brokenAt??obj.settle?.t;
      if(obj.releasedFlight && Number.isFinite(impactAt) && tick<impactAt)
        return {...obj,owner:null,flight:obj.releasedFlight,settle:null,brokenAt:null};
      return obj;
    }
    if(old.seat && !obj.seat)return tick>=(obj.brokenAt??obj.releasedAt)?obj:old;
    // A settling record persists over many room packets. Its original tick
    // is not a new transition; interpolate the authority positions instead.
    // A new bounce, apron crossing, acquisition or fracture stays discrete.
    if(old.owner==null && obj.owner==null && !old.flight && !obj.flight &&
       !old.pickup && !obj.pickup && !old.windup && !obj.windup &&
       old.brokenAt==null && obj.brokenAt==null && old.outside===obj.outside &&
       old.releasedAt===obj.releasedAt && old.settle &&
       (old.settle.t===obj.settle?.t || !obj.settle)) {
      const finished=!obj.settle && tick>=old.settle.t+40;
      const fraction=clamp(k,0,1);
      return {...(finished?obj:old),x:old.x+(obj.x-old.x)*fraction,z:old.z+(obj.z-old.z)*fraction};
    }
    const boundary=obj.brokenAt??obj.seat?.t??obj.settle?.t??obj.flight?.t??obj.windup?.t??
      (old.pickup && obj.owner===old.pickup.slot?old.pickup.at:obj.pickup?.t);
    if(Number.isFinite(boundary))return tick>=boundary?obj:old;
    if(old.owner===obj.owner && !old.flight && !obj.flight && old.outside===obj.outside)
      return {...old,x:old.x+(obj.x-old.x)*k,z:old.z+(obj.z-old.z)*k};
    return old;
  });
}
