// src/free-climb.js
// Match-clock traversal. A recording contains inputs, never client positions.
import {moveOnMesh,rimAt} from './mesh-surface.js';
import {arcHeight,clamp,claimed,distance,edge,extended,floorJump,lane,inside,intact,jumpCost,jumps,smooth} from './support-map.js';
import {fighters,venues} from './league.js';
import {surfaceTraction,touchdown,landingRetention} from './movement-dynamics.js';
import {recordLanding} from './environment.js';

const turn=(a,b,k)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*k;
const bearing=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
export function gripSurface(site,f){
  return {...site,fromX:f.x,fromZ:f.z,heading:f.angle,progress:0,top:false,manual:false,
    stride:0,travel:0,rest:0,chain:0};
}
export function jumpFrom(m,f,p,input,api){
  const route=jumps(m,f,input)[0]??floorJump(m,f,input);
  if(!route){f.actionRefusal={reason:f.stamina<jumpCost?'stamina':'no-landing'};return;}
  const {dest,q,occupant}=route,chain=f.climb.chain+1;
  f.stamina-=jumpCost;
  api.state(f,'scaling',0,null,occupant?.slot??p.slot);
  f.climb={...dest,progress:1,top:false,flight:q,chain};
  Object.assign(api.emit(m,'transfer',f,occupant??p,'Jump to '+dest.name),
    {from:q.from,prop:dest.kind,x:dest.x,z:dest.z,ticks:q.ticks,chain});
}

function land(m,f,p,api,input){
  const s=f.climb,q=s.flight;
  if(!q.check){f.x=s.x;f.z=s.z;}
  if(s.kind==='floor'){
    const vx=q.dx*60/q.ticks,vz=q.dz*60/q.ticks;
    const grip=surfaceTraction(venues[m.options.venue],f.outside,m.options.movementTuning?.tractionScale);
    const jump={height:q.h0+.44,speed:Math.hypot(vx,vz)};
    const landing=touchdown(jump,m.tick,grip,vx,vz,fighters[f.id].physics.massKg);
    const retain=landingRetention(landing,input);
    api.ready(f);
    f.landingMotion=landing;
    f.vx=vx*retain;f.vz=vz*retain;f.speed=Math.hypot(f.vx,f.vz);
    api.emit(m,'land-floor',f,p,'Back on the floor').from=q.from;
    return;
  }
  const other=claimed(m,f,s.kind);
  // Read support and spacing again at contact. An opponent can leave or
  // brace while the jumper is committed, and a board can disappear.
  if(!intact(m,s)){
    api.dropFromSupport(m,f,p,api,false);
    return;
  }
  if(other){
    const defended=other.climb.brace!=null && m.tick-other.climb.brace>=5 && other.stamina>=8;
    const touch=other.climb.top&&distance(other,f)<.84;
    if(!touch||defended){
      if(defended&&touch)other.stamina-=8;
      api.emit(m,defended&&touch?'ledge-counter':'ledge-miss',other,f,
        defended&&touch?'Braced the landing':'No foothold').prop=s.kind;
      api.dropFromSupport(m,f,other,api,false);
      return;
    }
    api.emit(m,'ledge-check',f,other,'Shoulder check').prop=s.kind;
    releaseFrom(m,other,f,other.climb,other.climb.height,api,true,Math.atan2(q.dx,q.dz));
    if(!intact(m,s)){
      api.dropFromSupport(m,f,other,api,false);
      return;
    }
  }
  const chain=s.chain;
  api.state(f,'scaling',0,null,p?.slot);
  const {flight,...surface}=s;
  // Descend towards the arrival side unless the wrestler moves to another lip.
  const e=edge(s,q);
  const exit=inside(m,e.edgeX,e.edgeZ)?e:edge(s,{x:0,z:0});
  f.climb={...surface,...exit,fromX:exit.edgeX,fromZ:exit.edgeZ,heading:f.angle,
    top:true,manual:true,rest:0,stride:0,travel:0,landed:m.tick,chain,
    ...(q.check?{arrival:{x:f.x,z:f.z}}:{})};
  Object.assign(api.emit(m,'land-support',f,p,'Landed on '+s.name),
    {from:q.from,prop:s.kind,chain,x:f.x,z:f.z});
}

export function stepSurface(m,f,p,input,api){
  const s=f.climb={...f.climb},q=s.flight;
  if(q){
    const u=clamp(f.age/q.ticks,0,1);
    f.x=q.x+q.dx*u;f.z=q.z+q.dz*u;
    f.angle=turn(q.heading,Math.atan2(q.dx,q.dz),smooth(u/.22));
    if(f.age>=q.ticks)land(m,f,p,api,input);
    return;
  }
  if(!intact(m,s)){
    api.dropFromSupport(m,f,p,api,false);
    return;
  }
  const x=Math.abs(input.x)>.16?input.x:0,z=Math.abs(input.z)>.16?input.z:0;
  const old=s.progress,beforeX=f.x,beforeZ=f.z;
  if(s.down)s.progress=Math.max(0,old-1/(s.ticks*.76));
  else if(!s.top){
    // The direction of a jump belongs to the press. Do not also spend
    // that tick lowering the grip or sliding sideways off the offered line.
    const jumping=input.act==='jump';
    if(!jumping && (x||z||input.guard))s.manual=true;
    const drive=input.guard||jumping?0:s.manual?-z:1;
    s.progress=clamp(old+drive*(input.run?1.32:1)/s.ticks,0,1);
    if(s.progress>=1-1e-8)s.progress=1;
    // Traverse the face instead of sliding to a prescribed centre point.
    if(s.progress>.14&&!input.guard&&!jumping){
      if(s.mesh){
        const target={x:s.edgeX+.39*Math.sin(s.face)-x*.034*Math.cos(s.face),
          z:s.edgeZ+.39*Math.cos(s.face)+x*.034*Math.sin(s.face),height:s.height};
        const e=rimAt(s,target,(x,z)=>inside(m,x,z));
        if(e&&distance(e,s)<.1)Object.assign(s,e);
      }else if(Math.abs(Math.cos(s.face))>.5){
        const delta=-x*.034*Math.sign(Math.cos(s.face));
        s.edgeX=s.x=clamp(s.x+delta,s.cx-s.spanX,s.cx+s.spanX);
      }else{
        s.edgeZ=s.z=clamp(s.z+x*.034,s.cz-s.spanZ,s.cz+s.spanZ);
      }
    }
    if(s.progress===1){
      s.top=true;
      api.emit(m,'perch',f,p,'On '+s.name).prop=s.kind;
    }
  }else if(!input.act && !input.guard){
    const speed=(input.run?.049:.029)/Math.max(1,Math.hypot(x,z));
    const tx=s.mesh?s.x+x*speed:clamp(s.x+x*speed,s.cx-s.spanX,s.cx+s.spanX);
    const tz=s.mesh?s.z+z*speed:clamp(s.z+z*speed,s.cz-s.spanZ,s.cz+s.spanZ);
    if(inside(m,tx,tz)){
      if(s.mesh)moveOnMesh(s,tx,tz);
      else{s.x=tx;s.z=tz;}
    }
  }
  const u=s.progress,approach=smooth(u/.26);
  const step=s.height<1?smooth((u-.52)/.4):smooth((u-.68)/.26);
  f.x=s.fromX+(s.edgeX-s.fromX)*approach+(s.x-s.edgeX)*step;
  f.z=s.fromZ+(s.edgeZ-s.fromZ)*approach+(s.z-s.edgeZ)*step;
  if(s.arrival){
    const push=smooth((f.age-2)/9);
    f.x=s.arrival.x+(f.x-s.arrival.x)*push;
    f.z=s.arrival.z+(f.z-s.arrival.z)*push;
    if(push===1)delete s.arrival;
  }
  const toward=p?bearing(f,p):s.heading;
  f.angle=s.top&&!s.down?turn(f.angle,toward,.21):
    turn(turn(s.heading,s.face,smooth(u/.26)),toward,smooth((u-.72)/.28));
  const travel=Math.hypot(f.x-beforeX,f.z-beforeZ)+Math.abs(old-u)*s.height;
  s.travel=travel;s.stride+=travel;
  s.rest=travel>.0001?0:s.rest+1;
  if(input.guard&&s.top&&!s.down)s.brace??=m.tick;
  else delete s.brace;
  if(!s.down && (s.rest>240||f.age>900))startDescent(m,f,p,api);
  if(u<=1e-8&&(s.down||z>0)){
    if(!s.down)api.emit(m,'climb-down',f,p,'Off '+s.name).prop=s.kind;
    api.ready(f);
  }
}

export function startDescent(m,f,p,api){
  const s=f.climb;
  if(s.flight||s.down)return;
  if(s.top){
    const e=s.mesh?rimAt(s,s,(x,z)=>inside(m,x,z)):edge(s,s);
    if(!e)return;
    if(inside(m,e.edgeX,e.edgeZ))Object.assign(s,{edgeX:e.edgeX,edgeZ:e.edgeZ,face:e.face},{fromX:e.edgeX,fromZ:e.edgeZ,heading:f.angle});
  }
  s.down={at:f.age};s.top=false;
  api.amendActionInstance(f);
  api.emit(m,'climb-down',f,p,'Down from '+s.name).prop=s.kind;
}

// Establish a fall away from the actual impact, bounded by the apron and
// arena wall. The legs clear the edge before the trunk loads the floor.
export function releaseFrom(m,victim,source,s,height,api,pulled,drive){
  const incoming=s.flight,axis=incoming?Math.atan2(-incoming.dx,-incoming.dz):
    s.front?0:drive??bearing(victim,source);
  const x=victim.x,z=victim.z;
  let dx=0,dz=0;
  for(const offset of [0,Math.PI/2,-Math.PI/2,Math.PI]){
    const ax=Math.sin(axis+offset),az=Math.cos(axis+offset);
    const d=s.front?Math.max(0,s.cz+.76-z):incoming?1.35:.89;
    if(inside(m,x+ax*(d+.5),z+az*(d+.5))){
      dx=ax*d;dz=az*d;break;
    }
  }
  // A successful check on a wall must carry the defender around the
  // arriving wrestler, then out into the aisle instead of through them.
  if(s.front && drive!=null){
    const lateral=(Math.sign(Math.sin(drive))||1)*1.66;
    if(inside(m,x+lateral,z+.89)){dx=lateral;dz=.89;}
    else if(inside(m,x-lateral,z+.89)){dx=-lateral;dz=.89;}
  }
  // A collapsing barricade carries a successful shoulder check forward.
  // Follow the defender's actual exit, glancing off to the open side.
  if(extended(m)&&s.kind==='rail'&&incoming?.check&&source?.cornerLanding&&!intact(m,s)){
    const path=source.cornerLanding,len=Math.hypot(path.dx,path.dz);
    if(len>.1)for(const side of [1,-1]){
      const ux=path.dx/len,uz=path.dz/len;
      const tx=ux*.98+side*uz*.49,tz=uz*.98-side*ux*.49;
      if(!lane(m,victim,{x:x+tx,z:z+tz}))continue;
      dx=tx;dz=tz;break;
    }
  }
  const exit=Math.atan2(-dx,-dz);
  // Spread the rotation onto the fall instead of flipping the launch pose
  // at the instant the rail lets go.
  const angle=extended(m)&&s.kind==='rail'?victim.angle:exit;
  const spin=Math.atan2(Math.sin(exit-angle),Math.cos(exit-angle));
  api.knockdown(m,victim,1.25+.32*height);
  victim.angle=angle;victim.dropHeight=height;
  victim.cornerLanding={x,z,angle,turn:spin,dx,dz,clearBy:Math.max(10,Math.round(9+height*4))};
  const force=1+.38*height;
  if(!incoming && intact(m,s) && ['table','pallet','rail','steps','speakerLeft','speakerRight'].includes(s.kind) &&
      distance({x:s.cx,z:s.cz},victim)<Math.max(s.rx,s.rz)+.22){
    recordLanding(m,source,victim,force,api.emit);
  }else if(pulled)recordLanding(m,source,victim,force,api.emit);
  const e=api.emit(m,'climb-fall',source,victim,pulled?'Swept from '+s.name:'Lost footing');
  Object.assign(e,{prop:s.kind,height,axis:exit,x,z,impulse:force});
  api.terminal(m,source,victim);
}
