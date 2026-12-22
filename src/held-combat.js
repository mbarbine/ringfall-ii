// src/held-combat.js
import {traversal} from "./climb.js";
import {heldPiece,releasePiece,updatePiece} from "./environment.js";
import {venues} from "./league.js";
import {tableGap} from "./table.js";

export const equipmentPolicy="hands-full-v1";
export const equipped=m=>m.version>=39 && m.options?.equipmentPolicy===equipmentPolicy;
const allowed=new Set(["punch","kick","throw","headbutt","prop","action"]);
export const lockedOut=(m,f,key)=>key && equipped(m) && !allowed.has(key) && !!heldPiece(m,f.slot);
export const chairBreak=68;
export const escapeBy=18;
// Inputs are sampled before the next seat tick advances.
export const canTurnChair=(m,p)=>traversal(m)&&p?.mode==="seated"&&p.age>=30&&p.age<43&&p.stamina>=8;
export const rearHit=(p,axis)=>Math.cos(p.angle-axis)>.55;

// The seat is between the two wrestlers. Leave space on the floor for
// the fall and keep the escape path clear of the ropes and table.
export function seatAvailable(m,f,p,gear){
  if(!equipped(m)||gear?.kind!=="chair"||gear.uses<=0||m.players.length!==2||
     m.tick+chairBreak>=m.limit||!p||f.outside!==p.outside||p.eliminated||
     !["ready","stun","taunt"].includes(p.mode)||p.wire||p.guard)return false;
  const dx=p.x-f.x,dz=p.z-f.z,d=Math.hypot(dx,dz);
  if(d<.55||d>1.5||!rearHit(p,Math.atan2(dx,dz)))return false;
  const v=venues[m.options.venue];
  for(const t of [-.88,-.24,.44]){
    const x=p.x+t*dx/d,z=p.z+t*dz/d;
    if(v.ring && (Math.abs(x)<v.x+.12&&Math.abs(z)<v.z+.12)===!!p.outside)return false;
    if(!m.table.broken && (!v.ring||p.outside) && tableGap(m.table,{x,z})<.38)return false;
  }
  return true;
}

export function beginSeat(m,f,p,hit,api){
  const angle=Math.atan2(p.x-f.x,p.z-f.z);
  const seat={t:m.tick,owner:f.slot,rider:p.slot,angle,startX:f.x,startZ:f.z,turn:p.angle};
  releasePiece(m,p);
  updatePiece(m,"chair",{owner:null,seat,restTilt:0,restAngle:angle,outside:p.outside,
    x:p.x-.22*Math.sin(angle),z:p.z-.22*Math.cos(angle),braced:false,settle:null});
  api.state(f,"seating",chairBreak,null,p.slot);
  api.state(p,"seated",chairBreak,null,f.slot);
  f.objectMove=null;
  f.angle=angle;
  hit.label="Take a seat";
  hit.spot="chair";
}

export function advanceSeat(m,inputs,api){
  const chair=m.objects?.find(o=>o.seat);
  if(!chair)return 0;
  const {seat:s}=chair,age=m.tick-s.t,f=m.players[s.owner],p=m.players[s.rider];
  const valid=f.mode==="seating" && p.mode==="seated" && !m.intermission &&
    chair.brokenAt==null && f.outside===p.outside;
  const escape=valid && age<=escapeBy && inputs[p.slot].act==="dodge";
  const counter=valid && canTurnChair(m,p) && inputs[p.slot].act==="grapple" && inputs[p.slot].guard;
  const mask=(1<<s.owner)|(1<<s.rider);
  if(!valid||escape||counter){
    updatePiece(m,"chair",{seat:null,restTilt:Math.PI/2,releasedAt:m.tick});
    if(f.mode==="seating")api.state(f,"stun",counter?27:15);
    if(!counter && p.mode==="seated")api.ready(p);
    if(counter){
      p.stamina-=8;
      api.state(p,"chair-turn",16,null,f.slot);
      api.inputReceipt(p,m.tick,inputs[p.slot],"started","chair-counter");
      api.emit(m,"chair-counter",p,f,"Turned the chair drive").prop="chair";
      return mask;
    }
    if(escape){
      // Both seats are consumed by the escape mask; account for the owner edge too.
      if(inputs[f.slot].act)api.inputReceipt(f,m.tick,inputs[f.slot],"rejected","busy");
      api.inputReceipt(p,m.tick,inputs[p.slot],"started","escape");
      api.emit(m,"escape",p,f,"Slipped the chair");
    }
    return escape?mask:0;
  }
  for(const actor of [f,p]){
    actor.age=age;
    const cmd=inputs[actor.slot];
    if(cmd.act)api.inputReceipt(actor,m.tick,cmd,"rejected","busy");
  }
  const t=Math.min(1,age/20),u=t*t*(3-2*t);
  f.x=s.startX+(p.x-.92*Math.sin(s.angle)-s.startX)*u;
  f.z=s.startZ+(p.z-.92*Math.cos(s.angle)-s.startZ)*u;
  p.angle=s.angle+(1-u)*Math.atan2(Math.sin(s.turn-s.angle),Math.cos(s.turn-s.angle));
  if(age===23)api.emit(m,"chair-seat",f,p,"Seated");
  if(age===44)api.emit(m,"chair-press",f,p,"Shoulder drive");
  if(age>=chairBreak){
    updatePiece(m,"chair",{seat:null,shattered:true,uses:0,brokenAt:m.tick});
    Object.assign(api.emit(m,"gear-break",f,p,"Chair gives way"),{prop:"chair",axis:s.angle,x:chair.x,z:chair.z});
    api.ready(f);
    // Ground poses are boot anchored. Move the feet forward as the hips drop.
    p.x+=.55*Math.sin(s.angle);
    p.z+=.55*Math.cos(s.angle);
    api.knockdown(m,p,1.75);
    p.reaction={t:m.tick,angle:s.angle,impulse:1,side:1,mode:"reel",zone:"body",
      duration:25,travel:.12,settle:19,seatFall:true};
  }
  return mask;
}
