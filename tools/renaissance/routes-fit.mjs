// Headless body measurements on the submitted tick, using the fitted rigs
// and skinning transforms. Separate them from collision, cloth and cameras.
import {Vector3} from 'three';
import {poseCard} from '../../src/ensemble.js';
import {preload,fittedActor} from '../grip-continuity.mjs';
import {articulationFrom,rigSample} from '../standing-strike-audit.mjs';
import {authorityIssues,drive} from './routes-input.mjs';

function patch(actor,joint){
  const mesh=actor.surfaces[0]?.mesh,bone=actor.bones[joint];
  if(!mesh||!bone)return [];
  const selected=new Set([bone]);
  // Include the actual fingers and toes along with the palm or boot.
  if(/Hand$|Foot$/.test(joint))bone.traverse(o=>{if(o.isBone)selected.add(o);});
  const use=mesh.skeleton.bones.map(b=>selected.has(b));
  const {skinIndex,skinWeight}=mesh.geometry.attributes;
  mesh.skeleton.update();
  const points=[];
  for(let i=0;i<skinIndex.count;i++){
    let weight=0;
    for(let k=0;k<4;k++)if(use[skinIndex.getComponent(i,k)])weight+=skinWeight.getComponent(i,k);
    if(weight<=.5)continue;
    const v=mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld);
    if(!v.toArray().every(Number.isFinite))throw Error('Nonfinite posed skin.');
    points.push({i,v});
  }
  return points;
}

// Exact minimum between these two weighted vertex sets. This is an upper
// bound on triangle separation, never a signed penetration measurement.
export function skinDistance(attacker,defender,{from,to}){
  const a=patch(attacker,from),b=patch(defender,to);
  if(!a.length||!b.length)return null;
  const byX=(p,q)=>p.v.x-q.v.x;
  a.sort(byX);
  b.sort(byX);
  let left=0,min=Infinity,source,target;
  for(const p of a){
    while(left<b.length&&b[left].v.x<p.v.x-min)left++;
    for(let j=left;j<b.length&&b[j].v.x<=p.v.x+min;j++){
      const d=p.v.distanceTo(b[j].v);
      if(d<min){min=d;source=p;target=b[j];}
    }
  }
  return {gapM:min,from,to,vertices:[a.length,b.length],indices:[source.i,target.i],
    worldM:[source.v.toArray(),target.v.toArray()]};
}

export function fitIssues(pick,r,guard){
  const issues=authorityIssues(pick,r,guard),g=r.row?.results[0]?.pose?.geometry;
  if(!(r.row?.presentation?.motionM>.02&&r.row.presentation.frames>1&&r.attackM>.001&&r.responseM>.001))
    issues.push('pair-articulation');
  if(!Number.isFinite(g?.jointGapM)||g.jointGapM>.45)issues.push('joint-witness');
  if(!Number.isFinite(r.skin?.gapM)||r.skin.gapM<0||r.skin.from!==g?.from||r.skin.to!==g?.to||
     r.skin.tick!==r.row?.results[0]?.tick)issues.push('skin-witness');
  // A nearby joint alone can conceal a visible gap (for example a knee
  // whose folded shin stops short of a raised guard). Inspect the patches.
  else if(r.skin.gapM>.1)issues.push('skin-separation');
  if(r.frames[0]?.tick!==Math.max(0,pick.tick-4)||r.frames.at(-1)?.tick!==r.ticks||
     r.frames.some((frame,i)=>frame.tick!==r.frames[0].tick+i))issues.push('pose-clock');
  return issues;
}

export async function fit(script,pick,guard){
  await preload(script.ids);
  const actors=script.ids.map(fittedActor),seat=script.seat,frames=[];
  let skin=null;
  function pose(m,journey){
    poseCard(actors,m);
    for(const actor of actors)actor.root.updateMatrixWorld(true);
    journey.submit(actors);
    const bodies=actors.map(rigSample);
    if(bodies.some(body=>Object.values(body).some(point=>!point.every(Number.isFinite))))
      throw Error('Nonfinite fitted bone.');
    frames.push({tick:m.tick,modes:m.players.map(p=>p.mode),bodies});
    if(m.tick<=pick.tick||!m.events.some(e=>e.t===m.tick&&e.attacker===seat&&e.outcome))return;
    const row=journey.trace.report().rows.find(r=>r.start?.tick===pick.tick&&r.start.move===pick.move);
    const geometry=row?.results.find(r=>r.tick===m.tick)?.pose?.geometry;
    if(!geometry)return;
    const sample=skinDistance(actors[seat],actors[1-seat],geometry);
    if(sample)skin={tick:m.tick,...sample};
  }
  try{
    const r=drive(script,{pick,guard,pose});
    const contact=r.row?.results[0]?.tick;
    const motion=(slot,start,end)=>{
      const segment=frames.filter(f=>f.tick>=start&&f.tick<=end).map(f=>f.bodies[slot]);
      return segment.length>1?articulationFrom(segment[0],segment.slice(1)):null;
    };
    const evidence={...r,frames,skin,attackM:motion(seat,pick.tick-1,contact),
      responseM:motion(1-seat,contact-1,contact+8)};
    return {...evidence,issues:fitIssues(pick,evidence,guard)};
  }finally{actors.forEach(a=>a.release());}
}
