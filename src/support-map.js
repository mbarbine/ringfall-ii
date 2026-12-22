// src/support-map.js
import {stageSites} from './stage-platforms.js';
import {deckSite,rimAt,surfaceAt,hasSurface} from './mesh-surface.js';
import {venues} from './league.js';
import {tableSize} from './table.js';

export const freePolicy='climb-v2';
export const originalMesh='climb-v3';
export const meshPolicy='climb-v4';
export const extended=m=>m?.version>=39 && m.options?.traversal===meshPolicy;
export const meshClimb=m=>extended(m)||m?.version>=39 && m.options?.traversal===originalMesh;
export const freeClimb=m=>meshClimb(m)||m?.version>=39 && m.options?.traversal===freePolicy;
export const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
export const smooth=n=>{const t=clamp(n,0,1);return t*t*(3-2*t);};
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const names={tree:'Oak',cage:'Cage',wall:'Wall',table:'Table'};
const height={tree:1.48,cage:1.92,wall:1.62};
const mounts=Object.fromEntries(Object.entries(venues).map(([id,v])=>{
  const back=-v.z-(v.ring?2.6:0);
  const kinds=id==='yard'?['tree','wall']:id==='backstage'?['wall','cage']:['cage','wall'];
  return [id,kinds.map((kind,i)=>Object.freeze({
    kind,name:names[kind],x:(i?1:-1)*v.x*.53,z:back+.32,
    size:kind==='tree'?.63:1.53,height:height[kind],ticks:kind==='cage'?50:43
  }))];
}));
export const fixtures=id=>mounts[id]??[];

// Measurements in metres from the fitted GLBs. The renderer never supplies
// mesh data or a collision result to the match or the room authority.
const shapes={
  table:['Table',tableSize.width/2,tableSize.depth/2,tableSize.height,26],
  speakerLeft:['Left stack',.39,.325,1.65,42],speakerRight:['Right stack',.39,.325,1.65,42],
  steps:['Steps',.56,.625,.68,22],pallet:['Pallet',.87,.688,.221,14],
  rail:['Rail',1.07,.35,1.177,33]
};
const reach=(kind,cx,cz,rx,rz,height,ticks,name,front=false)=>({
  kind,cx,cz,rx,rz,height,ticks,name,front,
  spanX:Math.max(0,rx-.28),
  spanZ:front||kind==='rail'?0:Math.max(0,rz-.24)
});
export function supports(m){
  const out=fixtures(m.options.venue).map(s=>reach(s.kind,s.x,s.z,s.size,.36,s.height,s.ticks,s.name,true));
  function add(o){
    const [name,rx,rz,h,t]=shapes[o.kind];
    const s=reach(o.kind,o.x,o.z,rx,rz,h,t,name);
    if(meshClimb(m)&&hasSurface(o.kind))s.mesh=o.kind;
    out.push(s);
  }
  const deck=meshClimb(m)&&deckSite(m.options.venue);
  if(deck)out.push(deck);
  if(extended(m))out.push(...stageSites(m.options.venue));
  if(m.table&&!m.table.broken)add({...m.table,kind:'table'});
  for(const o of m.objects??[])if(o.brokenAt==null && o.owner==null && !o.flight && !o.pickup && o.restTilt==null &&
    Object.hasOwn(shapes,o.kind) && o.outside===venues[m.options.venue].ring)add(o);
  return out;
}
export const claimed=(m,f,kind)=>m.players.find(p=>p!==f&&!p.eliminated&&p.climb?.kind===kind);
export const intact=(m,s)=>s.front || s.mesh==='ramp' ||
  extended(m)&&stageSites(m.options.venue).some(site=>site.kind===s.kind) || (s.kind==='table'?!m.table.broken:
  m.objects.some(o=>o.kind===s.kind&&o.brokenAt==null&&o.owner==null&&!o.flight&&o.restTilt==null&&!o.pickup));

export function inside(m,x,z){
  const v=venues[m.options.venue],pad=v.ring?2.6:0;
  return Math.abs(x)<=v.x+pad-.21 && Math.abs(z)<=v.z+pad-.21 &&
    (!v.ring||Math.abs(x)>=v.x+.26||Math.abs(z)>=v.z+.26);
}
export function lane(m,a,b){
  const v=venues[m.options.venue];
  if(!inside(m,b.x,b.z))return false;
  if(!v.ring)return true;
  // Clip the segment against the apron, including oblique corner cuts.
  let lo=0,hi=1;
  for(const axis of ['x','z']){
    const d=b[axis]-a[axis],r=v[axis]+.24;
    if(Math.abs(d)<1e-8){
      if(Math.abs(a[axis])>r)return true;
    }else{
      const i=(-r-a[axis])/d,j=(r-a[axis])/d;
      lo=Math.max(lo,Math.min(i,j));hi=Math.min(hi,Math.max(i,j));
    }
  }
  return lo>hi;
}
export function edge(s,from){
  if(s.mesh){
    const {edgeX,edgeZ,face}=rimAt(s,from)??s;
    return {edgeX,edgeZ,face};
  }
  const dx=from.x-s.cx,dz=from.z-s.cz;
  if(!s.front && Math.abs(dx)-s.rx>Math.abs(dz)-s.rz){
    return {face:-Math.sign(dx)*Math.PI/2,edgeX:s.cx+Math.sign(dx)*(s.rx+.39),
      edgeZ:clamp(from.z,s.cz-s.spanZ,s.cz+s.spanZ)};
  }
  const sign=s.front?1:Math.sign(dz)||1;
  return {face:sign>0?Math.PI:0,edgeX:clamp(from.x,s.cx-s.spanX,s.cx+s.spanX),
    edgeZ:s.cz+sign*(s.rz+.39)};
}
export function atPoint(s,from){
  if(s.mesh){
    const rim=rimAt(s,from);
    if(!rim)return;
    const top=surfaceAt(s,from.x,from.z);
    return top?{...s,...rim,...top,x:from.x,z:from.z}:{...s,...rim};
  }
  const x=clamp(from.x,s.cx-s.spanX,s.cx+s.spanX),z=clamp(from.z,s.cz-s.spanZ,s.cz+s.spanZ);
  return {...s,x,z,...edge(s,from)};
}
export function approach(m,f){
  let nearest=null,score=Infinity;
  for(const s of supports(m)){
    if(claimed(m,f,s.kind))continue;
    const point=s.mesh?rimAt(s,f,(x,z)=>lane(m,f,{x,z})):atPoint(s,f);
    if(!point)continue;
    const lip={x:point.edgeX,z:point.edgeZ};
    const gap=distance(f,lip);
    if(gap>.81 || gap>=score || !lane(m,f,lip)||!inside(m,point.x,point.z))continue;
    nearest=s.mesh?{...s,...point,ticks:Math.max(14,Math.ceil(15+13*point.height))}:point;score=gap;
  }
  return nearest;
}

export function arcHeight(q,u){
  return q.h0+(q.h1-q.h0)*u+q.arc*u*(1-u);
}
function obstruction(o,x,z,padding){
  if(!o.mesh)return Math.abs(x-o.cx)<o.rx+padding&&Math.abs(z-o.cz)<o.rz+padding?o.height:-Infinity;
  let h=-Infinity;
  for(const [dx,dz] of [[0,0],[padding,0],[-padding,0],[0,padding],[0,-padding]])
    h=Math.max(h,surfaceAt(o,x+dx,z+dz)?.height??-Infinity);
  return h;
}
// Project the feet onto the actual top, then solve time of flight at 60 Hz.
// Higher ledges require a shorter horizontal approach. The aim stays fixed
// at takeoff even if the rival moves or the destination is destroyed.
function plan(m,f,s,all,h,aim){
  const occupant=claimed(m,f,s.kind);
  if(occupant && (!occupant.climb.top || occupant.climb.flight || occupant.climb.down ||
      m.options.mode==='tag'&&f.slot%2===occupant.slot%2))return;
  if(s.kind===f.climb.kind)return;
  const target=occupant??s;
  const x=target.x??s.cx,z=target.z??s.cz;
  const dx=x-f.x,dz=z-f.z,d=Math.hypot(dx,dz);
  if(d<.45)return;
  const align=aim?(dx*aim.x+dz*aim.z)/d:1;
  if(align<.77)return;
  // Project a steered ray onto the deck. Different aim points on a long
  // cage or rail produce different landings, including a contested edge.
  const point=aim?{x:f.x+aim.x*d,z:f.z+aim.z*d}:{x,z};
  let dest=atPoint(s,occupant??point);
  if(!dest)return;
  if(!occupant && distance(f,dest)>6.04-Math.max(0,dest.height-h)*.33)dest=atPoint(s,f);
  if(!dest)return;
  const rise=dest.height-h,limit=6.04-Math.max(0,rise)*.33;
  const travel=distance(f,dest);
  if(travel<.54||travel>limit||rise>1.58||!lane(m,f,dest))return;
  const peak=Math.max(h,dest.height)+.39+.068*travel;
  const time=Math.sqrt(2*(peak-h)/9.81)+Math.sqrt(2*(peak-dest.height)/9.81);
  const ticks=Math.ceil(time*60);
  if(travel*60/ticks>7.65)return;
  const q={x:f.x,z:f.z,h0:h,h1:dest.height,ticks,arc:4.905*(ticks/60)**2,
    dx:dest.x-f.x,dz:dest.z-f.z,from:f.climb.kind,heading:f.angle};
  // Stop the torso at shoulder range. The occupied deck is the follow-
  // through point only after a successful check or a vacated landing.
  if(occupant){
    const gap=Math.min(.74,travel*.48);
    q.check=true;
    q.dx*=1-gap/travel;q.dz*=1-gap/travel;
  }
  // Check intervening scenery at intervals shorter than the thinnest
  // support. A near rail can be cleared, a tall cabinet cannot be crossed.
  for(const other of all){
    if(other.kind===s.kind||other.kind===q.from)continue;
    for(let i=1;i<ticks;i++){
      const u=i/ticks;
      if(arcHeight(q,u)<obstruction(other,q.x+u*q.dx,q.z+u*q.dz,.11)+.08)return;
    }
  }
  return {dest,q,occupant,align,travel,x:dx/d,z:dz/d};
}
export const jumpCost=9;
export const aiming=input=>Math.hypot(input?.x??0,input?.z??0)>.32;
export function jumps(m,f,input){
  const c=f?.climb;
  if(!freeClimb(m)||!c||c.down||c.flight||c.progress<.42||f.stamina<jumpCost||
      m.phase!=='live'||m.pin||m.lock||m.standCount||m.intermission)return [];
  const h=c.height*smooth((c.progress-.06)/.68);
  const length=aiming(input)?Math.hypot(input.x,input.z):0;
  const aim=length?{x:input.x/length,z:input.z/length}:null;
  const all=supports(m),out=[];
  for(const s of all){
    const jump=plan(m,f,s,all,h,aim);
    if(jump)out.push(jump);
  }
  return out.sort((a,b)=>b.align-a.align||a.travel-b.travel);
}

// A deliberate leap into open space lands on the floor. Reject blocked
// paths rather than converting a missed aim into an attack on the rival.
export function floorJump(m,f,input){
  const s=f.climb;
  if(!freeClimb(m)||!s?.top||s.flight||s.down||!aiming(input)||f.stamina<jumpCost)return;
  const mag=Math.hypot(input.x,input.z),x=input.x/mag,z=input.z/mag;
  const length=1.34+1.46*Math.min(1,mag)+(input.run?.67:0);
  const dest={kind:'floor',name:'Floor',x:f.x+x*length,z:f.z+z*length,height:0};
  if(!lane(m,f,dest))return;
  const peak=s.height+.44,ticks=Math.ceil(60*(Math.sqrt(.88/9.81)+Math.sqrt(2*peak/9.81)));
  const q={x:f.x,z:f.z,h0:s.height,h1:0,arc:4.905*(ticks/60)**2,ticks,
    dx:dest.x-f.x,dz:dest.z-f.z,from:s.kind,heading:f.angle};
  for(const o of supports(m)){
    if(obstruction(o,dest.x,dest.z,.43)>0)return;
    if(o.kind===s.kind)continue;
    for(let i=1;i<ticks;i++){
      const u=i/ticks;
      if(arcHeight(q,u)<obstruction(o,q.x+u*q.dx,q.z+u*q.dz,.1)+.08)return;
    }
  }
  return {q,dest};
}

// A boot in contact often intersects a padded sightline box. Keep both
// supports visible through takeoff, including in the reverse replay angle.
export function inUse(m,kind){
  return freeClimb(m)&&m.players.some(f=>!f.eliminated&&
    (f.climb?.kind===kind||f.climb?.flight?.from===kind||f.airFrom?.support===kind));
}
