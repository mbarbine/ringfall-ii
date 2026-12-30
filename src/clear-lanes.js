// Opt-in local Singles, rules 39. Only the established open-floor kit
// supplies collision bounds. No scene meshes, camera positions or RNG.
import {fighters,venues} from "./league.js";
import {equipment,updatePiece,usesLanes,fixedFootprints,cutsFootprint} from "./environment.js";
import {enterPress,planPress} from "./pin.js";
import {tableSize} from "./table.js";

function addTable(m,rects){
  if(m.table&&!m.table.broken)rects.push({x:m.table.x,z:m.table.z,rx:tableSize.width/2,rz:tableSize.depth/2,kind:"table"});
  return rects;
}

// Probe a disposable copy through the very same eased, curved entry as
// handlePin. Testing just the two endpoints misses the boot's round-over.
export function clearEntry(path,d,rects,attacker){
  if(!Number.isSafeInteger(path.duration)||path.duration<1||path.duration>600)return false;
  if(!rects.length)return true;
  const pin={path,entry:0};
  const a={x:path.ax,z:path.az,distance:0},other={x:path.dx,z:path.dz};
  const height=fighters[d.id].physics.standingHeightM;
  const hx=-Math.sin(d.angle)*height,hz=-Math.cos(d.angle)*height;
  const length=fighters[attacker.id].physics.standingHeightM*.72;
  const shoulder={x:other.x+path.sx+hx*.68,z:other.z+path.sz+hz*.68};
  const heelAtRest={x:shoulder.x-Math.sin(path.facing+path.angle)*length,
    z:shoulder.z-Math.cos(path.facing+path.angle)*length};
  if(rects.some(r=>cutsFootprint(heelAtRest,shoulder,r,.22)))return false;
  for(let j=0;j<path.duration;j++){
    const previous={x:a.x,z:a.z},heel={x:other.x,z:other.z};
    enterPress(pin,a,other);
    const head={x:other.x+hx,z:other.z+hz};
    for(const rect of rects){
      if(cutsFootprint(previous,a,rect,.22)||cutsFootprint(heel,other,rect,.20)||
         cutsFootprint({x:heel.x+hx,z:heel.z+hz},head,rect,.20)||
         cutsFootprint(other,head,rect,.20)||cutsFootprint(a,other,rect,.06))return false;
    }
  }
  return true;
}

export function clearCover(m,a,d){
  if(!usesLanes(m))return planPress(a,d,m.options.venue,m.version);
  const rects=addTable(m,fixedFootprints(m));
  return planPress(a,d,m.options.venue,m.version,path=>clearEntry(path,d,rects,a));
}

// A single fall may span two pieces. Table contact keeps the one impact
// and damage award. A second breakable surface reacts only to a contained
// 20 cm segment of the actual settled silhouette, never to a root-to-root
// line, an approaching boot or the reserved table position on descent.
export function settleSecondSurface(m,f,d,event,primary){
  if(!usesLanes(m)||primary!=="table"||d.outside||event.t!==m.tick||event.outcome!=="hit"||
      event.attacker!==f.slot||event.defender!==d.slot||event.secondaryProp)return;
  const height=fighters[d.id].physics.standingHeightM;
  const dx=Math.sin(d.angle),dz=Math.cos(d.angle);
  for(const r of fixedFootprints(m)){
    if(equipment[r.kind].fixture)continue;
    // Intersect the centre line with the unexpanded physical footprint,
    // limiting it to the legs and trunk of this receiver.
    let lo=.08,hi=.84*height;
    for(const [delta,v,radius] of [[d.x-r.x,dx,r.rx],[d.z-r.z,dz,r.rz]]){
      if(Math.abs(v)<1e-9){
        if(Math.abs(delta)>=radius){hi=-1;break;}
        continue;
      }
      const a=(delta-radius)/v,b=(delta+radius)/v;
      lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
    }
    if(!(hi-lo>=.20))continue;
    updatePiece(m,r.kind,{brokenAt:m.tick,bend:f.angle});
    event.secondaryProp=r.kind;
    return;
  }
}

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const clearance=(p,r)=>Math.max(Math.abs(p.x-r.x)-r.rx,Math.abs(p.z-r.z)-r.rz);
function open(a,b,rects){
  // Standing clearance has round corners. A legal seat can already be
  // inside the padded square. Permit tangential or outward motion there
  // without allowing an edge to enter the physical footprint.
  return !rects.some(r=>cutsFootprint(a,b,r,Math.max(0,
    Math.min(r.kind==="table"?.51:.31,clearance(a,r)-1e-6,clearance(b,r)-1e-6))));
}

// Shortest visible path around the corners of intact solids. A shared
// canonical direction and stable corner order resolve symmetric choices.
// The small built-in layouts contribute at most four nodes per fixed prop.
function passage(start,end,rects,v){
  const nodes=[start,end];
  for(const r of rects)for(const sx of [-1,1])for(const sz of [-1,1]){
    const around=r.kind==="table"?.61:.46;
    const p={x:r.x+sx*(r.rx+around),z:r.z+sz*(r.rz+around)};
    if(Math.abs(p.x)>v.x-.32||Math.abs(p.z)>v.z-.32||!open(p,p,rects))continue;
    nodes.push(p);
  }
  const cost=nodes.map(()=>Infinity),via=nodes.map(()=>-1),done=nodes.map(()=>false);
  cost[0]=0;
  for(let pass=0;pass<nodes.length;pass++){
    let i=-1;
    for(let j=0;j<nodes.length;j++)if(!done[j]&&Number.isFinite(cost[j])&&
      (i<0||cost[j]<cost[i]-1e-8))i=j;
    if(i<0)return null;
    if(i===1){
      const path=[];
      for(let k=1;k!==-1;k=via[k])path.push(nodes[k]);
      return path.reverse();
    }
    done[i]=true;
    for(let j=1;j<nodes.length;j++){
      if(done[j])continue;
      const alt=cost[i]+distance(nodes[i],nodes[j]);
      if(alt+1e-8>=cost[j]||!open(nodes[i],nodes[j],rects))continue;
      cost[j]=alt;via[j]=i;
    }
  }
  return null;
}

export function floorDetour(m,f,p){
  if(!usesLanes(m)||f.mode!=="ready"||!p||f.outside||p.outside||m.pin||m.lock||
      m.standCount||f.wire||f.launch||f.climb||f.flight||f.commit||f.buffer||f.pendingPresses?.length||
      !["ready","attack","taunt","stun","down"].includes(p.mode)||p.flight||p.climb||
      m.objects?.some(o=>o.owner===f.slot))return null;
  const rects=fixedFootprints(m);
  if(open(f,p,rects))return null;
  addTable(m,rects);
  const first=f.slot<p.slot;
  const path=passage(first?f:p,first?p:f,rects,venues[m.options.venue]);
  if(!path||path.length<3)return null;
  const target=first?path[1]:path.at(-2),length=distance(f,target);
  if(length<1e-8)return null;
  return {x:(target.x-f.x)/length,z:(target.z-f.z)/length};
}
