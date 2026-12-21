// src/body-clearance.js
import { equipment, landingAt } from "./environment.js";
import { fighters, moves, venues } from "./league.js";
import { tableSize } from "./table.js";

const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const standing=new Set(["ready","stun","attack","taunt","sidestep","dodge",
  "jump","carrier","grip","held","lock","trapped","pickup","whipped"]);
const partnerMode={grip:"held",carrier:"carried",lock:"trapped"};
const epsilon=1e-7;

function available(f) {
  return !f.eliminated && !f.spillLanding && !f.cornerLanding &&
    !(f.mode==="attack" && f.airFrom && moves[f.action]?.category==="aerial");
}

// A tie, carry or pressure hold has one position constraint. Moving its
// members separately stretches the hands and can change a committed hit.
export function clearancePairs(m) {
  if(m.version<21)return [];
  const pairs=[];
  for(const f of m.players) {
    const p=m.players[f.target];
    if(partnerMode[f.mode] && p?.mode===partnerMode[f.mode] &&
        p.target===f.slot && f.outside===p.outside && available(f) && available(p))
      pairs.push([f,p]);
  }
  return pairs;
}

function bodyRadius(f) {
  return clamp(fighters[f.id].physics.shoulderWidthM/2+.055,.32,.4);
}

function boundsPoints(group,full=false) {
  return group.flatMap(f=>{
    if(f.mode==="carried")return [];
    if(f.mode!=="down" || (f.outside && !full))
      return [{x:f.x,z:f.z,r:f.outside?(full?bodyRadius(f):0):.22}];
    // The fitted down pose is anchored at the boots, not at its centre.
    // Expand with the fall so a knockdown near a rope does not teleport late.
    const t=f.landed?1:clamp(f.age/24,0,1), fall=t*t*(3-2*t);
    const height=fighters[f.id].physics.standingHeightM, width=bodyRadius(f);
    if(f.outside && full) {
      // Half the body translates with the hips, the rest follows a
      // rotating spine. Keep the head clear during the fall as well.
      const arc=Math.sin(fall*Math.PI/2);
      return [[0,.20],[.21,.245],[.43,.30],[.62,width],[.77,width+.045],[.91,.26],[.98,.18]]
        .map(([along,r])=>{
          const reach=height*(Math.min(.49,along)*fall+Math.max(0,along-.49)*arc);
          return {x:f.x-Math.sin(f.angle)*reach,z:f.z-Math.cos(f.angle)*reach,r:.27+(r-.27)*fall};
        });
    }
    return [[0,.23],[.22,.25],[.44,.29],[.65,width],[.79,width],[.95,.2]]
      .map(([along,r])=>({x:f.x-Math.sin(f.angle)*height*along*fall,
        z:f.z-Math.cos(f.angle)*height*along*fall,r:.22+(r-.22)*fall}));
  });
}

function boundary(group,v,dx=0,dz=0,full=false,apronPad=0) {
  const points=boundsPoints(group,full), outside=group[0].outside;
  // The aisle ends at the standing root (also the authored pull exit).
  // Keep the entire prone silhouette within it and preserve inner clearance.
  const margin=full && group[0].mode!=="down"?Math.min(...points.map(p=>p.r)):0;
  const xLimit=v.x+(outside?2.6+margin:0),zLimit=v.z+(outside?2.6+margin:0);
  const minX=Math.min(...points.map(p=>p.x-p.r)),maxX=Math.max(...points.map(p=>p.x+p.r));
  const minZ=Math.min(...points.map(p=>p.z-p.r)),maxZ=Math.max(...points.map(p=>p.z+p.r));
  dx=clamp(dx,-xLimit-minX,xLimit-maxX);
  dz=clamp(dz,-zLimit-minZ,zLimit-maxZ);
  const gap=full?.025+apronPad:.25;
  if(outside && points.some(p=>Math.abs(p.x+dx)<v.x+gap+p.r && Math.abs(p.z+dz)<v.z+gap+p.r)) {
    const choices=[{x:v.x+gap-minX,z:dz},{x:-v.x-gap-maxX,z:dz},
      {x:dx,z:v.z+gap-minZ},{x:dx,z:-v.z-gap-maxZ}];
    const fit=choices.filter(p=>minX+p.x>=-xLimit && maxX+p.x<=xLimit &&
      minZ+p.z>=-zLimit && maxZ+p.z<=zLimit)
      .sort((a,b)=>(a.x-dx)**2+(a.z-dz)**2-((b.x-dx)**2+(b.z-dz)**2))[0];
    if(fit)return fit;
  }
  return {x:dx,z:dz};
}

function translate(group,{x,z}) {
  const distance=Math.hypot(x,z);
  if(distance<epsilon)return;
  const nx=x/distance,nz=z/distance;
  for(const f of group) {
    f.x+=x;f.z+=z;
    for(const key of ["turnStart","takeoff"])
      if(f[key])f[key]={...f[key],x:f[key].x+x,z:f[key].z+z};
    if(f.rack?.origin)f.rack={...f.rack,origin:{...f.rack.origin,
      x:f.rack.origin.x+x,z:f.rack.origin.z+z}};
    if(f.mode==="ready") {
      const inward=Math.min(0,f.vx*nx+f.vz*nz),old=f.speed;
      f.vx-=inward*nx;f.vz-=inward*nz;f.speed=Math.hypot(f.vx,f.vz);
      f.distance=Math.max(0,f.distance-(old-f.speed)/60);
      if(f.speed<.15){f.runTicks=0;if(f.coast)f.coast=0;}
    } else if(f.mode==="carrier") {
      const lost=Math.min(f.speed,distance*60);
      f.speed-=lost;f.distance=Math.max(0,f.distance-lost/60);
    }
  }
}

function overlaps(points,rect,dx=0,dz=0) {
  return points.some(p=>Math.hypot(
    Math.max(0,Math.abs(p.x+dx-rect.x)-rect.rx),
    Math.max(0,Math.abs(p.z+dz-rect.z)-rect.rz))<p.r-epsilon);
}

function project(group,rect,v,full) {
  const points=full && group[0].mode==="down"?boundsPoints(group,true):group.filter(f=>standing.has(f.mode)).map(f=>({x:f.x,z:f.z,
    r:rect.table?(f.outside?.34:.53):bodyRadius(f)}));
  if(!points.length || !overlaps(points,rect))return;
  const choices=[];
  for(const p of points) {
    const dx=p.x-rect.x,dz=p.z-rect.z;
    let nx=dx-clamp(dx,-rect.rx,rect.rx),nz=dz-clamp(dz,-rect.rz,rect.rz);
    const length=Math.hypot(nx,nz);
    if(length>epsilon && length<p.r)choices.push({x:nx*(p.r-length)/length,z:nz*(p.r-length)/length});
  }
  // Shared face exits also solve a pair straddling a bin; repeatedly pushing
  // each wrestler along its own nearest normal would oscillate forever.
  choices.push(
    {x:rect.x-rect.rx-Math.max(...points.map(p=>p.x+p.r)),z:0},
    {x:rect.x+rect.rx-Math.min(...points.map(p=>p.x-p.r)),z:0},
    {x:0,z:rect.z-rect.rz-Math.max(...points.map(p=>p.z+p.r))},
    {x:0,z:rect.z+rect.rz-Math.min(...points.map(p=>p.z-p.r))});
  const fit=choices.map(p=>boundary(group,v,p.x,p.z,full))
    .filter(p=>!overlaps(points,rect,p.x,p.z))
    .sort((a,b)=>a.x*a.x+a.z*a.z-(b.x*b.x+b.z*b.z))[0];
  if(fit)translate(group,fit);
}

function settle(m,group,v) {
  const outside=group[0].outside;
  const full=outside && m.version>=25 && v.ring;
  const obstacles=(m.objects??[]).filter(o=>o.outside===outside && o.owner==null &&
    o.brokenAt==null && !o.flight && equipment[o.kind] && (m.version<22 || !equipment[o.kind].portable))
    .map(o=>({x:o.x,z:o.z,rx:equipment[o.kind].rx,rz:equipment[o.kind].rz}));
  if(!m.table.broken && outside===v.ring)obstacles.push({x:m.table.x,z:m.table.z,
    rx:tableSize.width/2,rz:tableSize.depth/2,table:true});
  // Only search neighbouring faces when the iterative solution is
  // wedged between two fixtures. Preserve the grip vector throughout.
  for(let pass=0;pass<4;pass++) {
    const {x,z}=group[0];
    if(full)translate(group,boundary(group,v,0,0,true));
    for(const obstacle of obstacles)project(group,obstacle,v,full);
    if(!full && (group.length>1 || group[0].mode==="down"))translate(group,boundary(group,v));
    if(Math.hypot(group[0].x-x,group[0].z-z)<epsilon)break;
  }
  if(full) {
    const pts=boundsPoints(group,true);
    if(!obstacles.some(o=>overlaps(pts,o)))return;
    const xs=[0],zs=[0];
    for(const o of obstacles) {
      if(Math.hypot(o.x-group[0].x,o.z-group[0].z)>4.5)continue;
      for(const sign of [-1,1]) {
        xs.push(o.x+sign*(o.rx+Math.max(...pts.map(p=>p.r-sign*p.x))));
        zs.push(o.z+sign*(o.rz+Math.max(...pts.map(p=>p.r-sign*p.z))));
      }
    }
    let best,low=Infinity;
    for(const x of xs)for(const z of zs) {
      const pos=boundary(group,v,x,z,true),score=pos.x**2+pos.z**2;
      if(score<low && !obstacles.some(o=>overlaps(pts,o,pos.x,pos.z))) {
        low=score;best=pos;
      }
    }
    if(best)translate(group,best);
  }
}

// On a front release the direction can still change after pickup. Blend
// toward the same ring or aisle constraint as the eventual prone pose, once the
// hands have released. Only the real path can hit a table or loose prop.
export function clearFloorDescent(victim,venue,progress){
  if(progress<=.57 || !venue.ring)return;
  const down={mode:"down",outside:victim.outside,landed:true,id:victim.id,
    x:victim.x,z:victim.z,angle:victim.angle};
  // The crown sweeps past the flat silhouette while the spine unrolls.
  // Fade this clearance out before the final, fully supported sample.
  const release=clamp((1-progress)/.1,0,1);
  const pad=.09*release*release*(3-2*release);
  const shift=boundary([down],venue,0,0,victim.outside,pad);
  const t=clamp((progress-.57)/.32,0,1),weight=t*t*(3-2*t);
  victim.x+=shift.x*weight;
  victim.z+=shift.z*weight;
}

// Forecast the boot anchor AND the prone silhouette before the lift. Only
// the actual descent owns breakage, damage and surface contact.
export function planRearLanding(m,f,p) {
  const v=venues[m.options.venue],german=f.action==="german_suplex";
  if(!v.ring || p.spillLanding || (!german && !["olympic_slam","full_nelson_slam"].includes(f.action)))return;
  const angle=f.angle+(f.action==="olympic_slam"?1.72:0),reach=german?-1.36:1.36;
  const projected=turn=>({mode:"down",id:p.id,landed:true,outside:p.outside,
    x:f.x+Math.sin(angle+turn)*reach,z:f.z+Math.cos(angle+turn)*reach,
    angle:angle+turn+(german?0:Math.PI)});
  if(p.outside) {
    const end=projected(0),{x,z}=end;
    const target=landingAt(m,x,z,true,end.angle);
    settle({...m,objects:m.objects?.filter(o=>o.kind!==target),
      table:target==="table"?{...m.table,broken:true}:m.table},[end],v);
    if(Math.hypot(end.x-x,end.z-z)>epsilon)f.rearLanding={dx:end.x-x,dz:end.z-z};
    return;
  }
  // Prefer a short pivot to sliding the planted wrestler across the ring.
  // Keep the chosen release and its relative arc, even in a corner.
  let best,score=Infinity;
  for(let i=0;i<=24;i++) {
    const turn=Math.ceil(i/2)*(i%2?1:-1)*Math.PI/12;
    if(.34*Math.abs(turn)>=score)break;
    const shift=boundary([projected(turn)],v);
    const cost=Math.hypot(shift.x,shift.z)+.34*Math.abs(turn);
    if(cost<epsilon)return;
    if(cost<score){
      best={x:f.x,z:f.z,angle:f.angle,turn,dx:shift.x,dz:shift.z};
      score=cost;
    }
  }
  f.rearLanding=best;
}

export function clearBodies(m,pairs=clearancePairs(m)) {
  if(m.version<21)return;
  const v=venues[m.options.venue],paired=new Set(pairs.flat());
  const groups=[...pairs,...m.players.filter(f=>!paired.has(f) && available(f) &&
    (standing.has(f.mode)||f.mode==="down")).map(f=>[f])];
  // Throws, aerials, pins and ground exchanges retain their authored paths
  // and their one landing/breakage event. This pass never deals damage.
  for(const group of groups)settle(m,group,v);
  for(const f of m.players)if(f.mode==="ring-out" && f.age===0 && f.cross) {
    // Choose a clear destination before the crossing curve starts, instead
    // of correcting a body-length overlap on its first standing frame.
    const landing={...f,x:f.cross.tx,z:f.cross.tz,outside:true,mode:"ready"};
    settle(m,[landing],v);
    f.cross={...f.cross,tx:landing.x,tz:landing.z};
  }
}
