// src/climb.js
import {stageSites} from './stage-platforms.js';
import {clearDeck,deckSite} from './mesh-surface.js';
import {gripSurface,releaseFrom,startDescent,stepSurface} from './free-climb.js';
import {extended,fixtures,meshClimb,freeClimb,arcHeight,approach,jumps} from './support-map.js';
export {fixtures,freePolicy,meshPolicy,originalMesh,freeClimb} from './support-map.js';
import {venues,moves} from './league.js';
import {heldPiece,recordLanding} from './environment.js';
import {tableOnFloor,tableSize,tableGap,cutsTable} from './table.js';


export const traversalPolicy='climb-v1';
export const traversal=m=>m?.version>=39 && (m.options?.traversal===traversalPolicy||freeClimb(m));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
const smooth=n=>{const t=clamp(n,0,1);return t*t*(3-2*t);};
// Keep standing bodies on the aisle side of the rungs. Paired throws,
// flight and the mount own their own paths.
const standing=new Set(['ready','stun','attack','dodge','pickup','taunt']);
export function clearSupports(m,f){
  if(!standing.has(f.mode)||f.airFrom||f.outside!==venues[m.options.venue].ring)return;
  if(meshClimb(m)){
    const site=deckSite(m.options.venue);
    if(site)clearDeck(site,f);
    if(extended(m))for(const gear of stageSites(m.options.venue))clearDeck(gear,f);
  }
  for(const s of fixtures(m.options.venue)){
    if(Math.abs(f.x-s.x)<s.size+.16 && f.z<s.z+.71){
      f.z=s.z+.71;
      f.vz=Math.max(0,f.vz);
    }
  }
}

export function climbOffer(m,f){
  if(!traversal(m)||!f||f.mode!=='ready'||f.eliminated||f.wire||f.launch||f.rack||f.surge||
     f.stamina<10||m.phase!=='live'||m.pin||m.lock||m.standCount||m.intermission||
     f.outside!==venues[m.options.venue].ring||heldPiece(m,f.slot))return null;
  if(freeClimb(m))return approach(m,f);
  const free=k=>!m.players.some(a=>a.climb?.kind===k);
  if(tableOnFloor(m,f)&&tableGap(m.table,f)<.96&&free('table')){
    return {kind:'table',name:'Table',x:m.table.x,z:m.table.z,height:tableSize.height,ticks:26};
  }
  for(const site of fixtures(m.options.venue)){
    if(!free(site.kind))continue;
    const x=clamp(f.x,site.x-site.size+.42,site.x+site.size-.42);
    if(Math.hypot(x-f.x,f.z-site.z)<1.22 &&
       !(tableOnFloor(m,f)&&cutsTable(m.table,f,{x,z:site.z},.28)))return {...site,x};
  }
  return null;
}

export const onTop=f=>!!f.climb && !f.climb.down && (f.climb.top??(f.age>=f.climb.ticks));
export const canPull=(m,f,p)=>traversal(m)&&m.phase==='live'&&!m.pin&&!m.lock&&
  !m.standCount&&!m.intermission&&!!p?.climb && !p.climb.down && !p.climb.flight &&
  f.mode==='ready'&&!f.wire&&!f.launch&&!f.eliminated&&!p.eliminated&&
  f.outside===p.outside&&f.stamina>=9&&!heldPiece(m,f.slot)&&distance(f,p)<=1.63 &&
  (p.climb.kind==='table'||!tableOnFloor(m,f)||!cutsTable(m.table,f,p));
export function launchClear(m,f,p){
  if(!onTop(f)||!p||p.eliminated||p.climb||f.outside!==p.outside)return false;
  const d=distance(f,p);
  if(d<.65||d>6.5)return false;
  // A ringside dive cannot cut through the canvas to the opposite aisle.
  const v=venues[m.options.venue];
  if(f.outside && !(Math.sign(f.x)===Math.sign(p.x)&&Math.min(Math.abs(f.x),Math.abs(p.x))>=v.x ||
      Math.sign(f.z)===Math.sign(p.z)&&Math.min(Math.abs(f.z),Math.abs(p.z))>=v.z))return false;
  return true;
}
export function climbFraction(f){
  const s=f.climb;
  if(!s)return 0;
  if(s.progress!=null)return s.progress;
  return s.down?s.down.start*(1-clamp((f.age-s.down.at)/s.down.time,0,1)):Math.min(1,f.age/s.ticks);
}
export const riseAt=f=>f.climb?.flight?arcHeight(f.climb.flight,clamp(f.age/f.climb.flight.ticks,0,1)):
  f.climb?f.climb.height*smooth((climbFraction(f)-.06)/.68):0;
function descend(m,f,p,api){
  const s=f.climb;
  if(freeClimb(m))return startDescent(m,f,p,api);
  if(s.down)return;
  const start=climbFraction(f),time=Math.max(6,Math.round(s.ticks*start*.76));
  f.climb={...s,down:{at:f.age,time,start}};
  api.amendActionInstance(f);
  api.emit(m,'climb-down',f,p,'Down from '+s.kind).prop=s.kind;
}
export function mount(m,f,p,site,api){
  const x=f.x,z=f.z;
  f.stamina-=10;
  api.state(f,'scaling',0,null,p.slot);
  f.speed=f.runTicks=f.rebound=0;
  f.guard=false;
  if(freeClimb(m)){
    f.climb=gripSurface(site,f);
    api.emit(m,'climb',f,p,'Climb '+site.name).prop=site.kind;
    return;
  }
  // Choose the nearest lip once. Reversing the climb retraces this path.
  let edgeX=site.x,edgeZ=site.z+.74,face=Math.PI;
  if(site.kind==='table'){
    const dx=x-site.x,dz=z-site.z,w=tableSize.width/2,d=tableSize.depth/2;
    if(Math.abs(dx)-w>Math.abs(dz)-d){
      edgeX=site.x+Math.sign(dx)*(w+.3);
      edgeZ=site.z+clamp(dz,-d+.12,d-.12);
      face=-Math.sign(dx)*Math.PI/2;
    }else{
      edgeX=site.x+clamp(dx,-w+.19,w-.19);
      edgeZ=site.z+(Math.sign(dz)||1)*(d+.33);
      face=dz>=0?Math.PI:0;
    }
  }
  f.climb={...site,fromX:x,fromZ:z,heading:f.angle,edgeX,edgeZ,face};
  api.emit(m,'climb',f,p,'Climb '+site.kind).prop=site.kind;
}
export function scaleStep(m,f,p,api,input){
  if(freeClimb(m))return stepSurface(m,f,p,input,api);
  const s=f.climb;
  if(s.kind==='table'&&m.table.broken){
    dropFromSupport(m,f,p,api,false);
    return;
  }
  if(!s.down && f.age>=s.ticks+168)descend(m,f,p,api);
  const u=climbFraction(f),approach=smooth(u/.26);
  const step=s.kind==='table'?smooth((u-.52)/.4):smooth((u-.68)/.26);
  f.x=s.fromX+(s.edgeX-s.fromX)*approach+(s.x-s.edgeX)*step;
  f.z=s.fromZ+(s.edgeZ-s.fromZ)*approach+(s.z-s.edgeZ)*step;
  const turn=(a,b,k)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*k;
  const face=turn(s.heading,s.face,smooth(u/.28));
  f.angle=turn(face,p?Math.atan2(p.x-f.x,p.z-f.z):s.heading,smooth((u-.72)/.28));
  if(s.down && f.age>=s.down.at+s.down.time)api.ready(f);
}
export function climbInput(m,f,p,key,api){
  if(['action','corner','dodge'].includes(key))descend(m,f,p,api);
}

// Closing the last step takes time. No hit is booked until the reach
// completes, so a jump, descent, interruption or broken board can beat it.
export const pullAt=8;
export function startPull(m,f,p,api){
  f.stamina-=9;
  api.state(f,'unseat',pullAt+23,null,p.slot);
  f.angle=Math.atan2(p.x-f.x,p.z-f.z);
  api.emit(m,'climb-reach',f,p,'Reaching for the legs').prop=p.climb.kind;
}

export function pullStep(m,f,api){
  if(f.age>pullAt)return;
  const p=m.players[f.target];
  if(!p?.climb||p.climb.flight||p.climb.down||p.eliminated||f.outside!==p.outside||distance(f,p)>1.72||
     p.climb.kind==='table'&&m.table.broken){
    api.state(f,'stun',11);
    api.emit(m,'climb-miss',f,p,'Slipped the reach');
    return;
  }
  f.angle=Math.atan2(p.x-f.x,p.z-f.z);
  const step=clamp(distance(f,p)-.93,0,.084);
  f.x+=Math.sin(f.angle)*step;
  f.z+=Math.cos(f.angle)*step;
  if(f.age===pullAt)dropFromSupport(m,p,f,api,true);
}

// A counter lands on the same prop that supported the climb. The normal
// landing path owns table damage and breakage, including an occupied board.
export function dropFromSupport(m,victim,source,api,pulled){
  const s=victim.climb;
  if(!s)return;
  const height=riseAt(victim),table=s.kind==='table';
  if(freeClimb(m))return releaseFrom(m,victim,source??victim,s,height,api,pulled);
  const angle=table?Math.atan2(source.x-victim.x,source.z-victim.z):Math.PI;
  api.knockdown(m,victim,1.18+.26*height);
  victim.angle=angle;
  victim.dropHeight=height;
  if(!table){
    // Move boots out over the lip before the body drops below the rail.
    victim.cornerLanding={x:victim.x,z:victim.z,angle,turn:0,
      dx:0,dz:Math.max(0,s.z+.76-victim.z),clearBy:10};
  }
  if(table && !m.table.broken && tableGap(m.table,victim)<=.26)
    recordLanding(m,source,victim,1.15,api.emit);
  else if(pulled)recordLanding(m,source,victim,1+.32*height,api.emit);
  Object.assign(api.emit(m,'climb-fall',source,victim,table?'Table gives way':(pulled?'Pulled from ':'Knocked off ')+s.kind),
    {prop:s.kind,height,x:victim.x,z:victim.z});
  api.terminal(m,source,victim);
}

export function chooseClimb(m,f,p,roll,cmd){
  if(!p||m.options.mode==='training')return;
  if(f.mode==='attack'){
    const link=chainOptions(m,f,p,heldPiece(m,f.slot));
    if(link&&roll<.07)cmd.act=distance(f,p)>1.55||roll<.015?'throw':link;
  }else if(f.climb){
    cmd.act=null;cmd.x=cmd.z=0;
    if(freeClimb(m)){
      cmd.guard=false;
      if(f.climb.flight||f.climb.down)return;
      if(!onTop(f)){cmd.z=-1;return;}
      const threatened=m.players.some(a=>a.climb?.flight&&a.climb.kind===f.climb.kind);
      if(threatened && f.stamina>=8){cmd.guard=true;return;}
      if(f.climb.rest<9)return;
      if(f.climb.chain<2&&f.stamina>32){
        const next=jumps(m,f).find(j=>j.occupant===p||distance(j.dest,p)<distance(f,p)-1);
        if(next && (!launchClear(m,f,p)||roll<.28)){
          Object.assign(cmd,{act:'jump',x:next.x,z:next.z,guard:false});
          return;
        }
      }
    }
    if(onTop(f)&&(freeClimb(m)||f.age>=f.climb.ticks+8)){
      if(!launchClear(m,f,p)||f.stamina<22)cmd.act='action';
      else cmd.act=p.mode==='down'?'grapple':roll<.5?'kick':'jump';
    }
  }else if(canPull(m,f,p)&&p.age>9 && roll<.18)cmd.act='grapple';
  else if(f.mode==='ready' && f.stamina>35 && p.mode==='down' && p.duration-p.age>72 &&
    distance(f,p)>1.8 && distance(f,p)<5.6 && roll<.06 && climbOffer(m,f))cmd.act='corner';
}

// A fresh press can shorten recovery only after real contact, with the
// same target and the same intact item. Every follow-up has its own windup.
export function chainOptions(m,f,p,gear){
  if(!traversal(m)||!gear||gear.brokenAt!=null||gear.uses<=0||gear.windup||gear.flight||
     !p||f.mode!=='attack'||!f.confirmed||!f.hit||f.target!==p.slot||
     p.eliminated||p.outside!==f.outside||f.objectMove?.kind!==gear.kind||
     !['ready','stun','taunt','dodge','attack'].includes(p.mode)||f.objectMove?.linked)return null;
  const a=moves[f.action],verb=a?.environment?.verb;
  if(!['sweep','overhead','thrust'].includes(verb)||
     f.age<Math.ceil((a.anticipationDuration+a.activeDuration)*60)||f.age>=f.duration-1)return null;
  return verb==='thrust'?'punch':'headbutt';
}

// A standing body can compress into the rail and return into grab range.
// The original strike owns the damage. A second contact needs a new press.
export function loadSupport(m,f,p,hit){
  if(!traversal(m)||!p.reaction||p.outside!==venues[m.options.venue].ring||p.reaction.zone==='leg'||
      Math.cos(f.angle)>-.6||hit.contactQuality==='glancing'||p.reaction.collapse||
      p.reaction.strikeFall?.kind==='knees'||p.padRecoil)return;
  const s=fixtures(m.options.venue).find(site=>Math.abs(site.x-p.x)<site.size-.09 &&
    p.z>=site.z+.58 && p.z<=site.z+.87);
  if(!s)return;
  const contact=s.z+.71,returning=s.kind==='cage'?.42:s.kind==='wall'?.25:.31;
  p.reaction.support={kind:s.kind,source:f.slot,start:p.z,contact,returning};
  p.duration=Math.max(p.duration,s.kind==='cage'?29:24);
}

export function recoilStep(m,f,emit){
  const {kind,source,start,contact,returning}=f.reaction.support;
  if(f.reaction.t+f.age!==m.tick)return;
  f.z=start+(contact-start)*smooth(f.age/4)+returning*smooth((f.age-5)/14);
  if(f.age===4){
    Object.assign(emit(m,'scenery-hit',m.players[source],f,'Off the '+kind),
      {x:f.x,z:contact-.35,prop:kind});
  }
}
