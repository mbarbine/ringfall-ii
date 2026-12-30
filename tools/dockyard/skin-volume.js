// A wrist can be well inside a second closed surface without any two
// triangles touching. Measure containment independently of the grip BVH.
// Use the entire current indexed skin: a dominant-weight subset has open
// borders at the neck, sleeve and waist and cannot enclose a volume.
import {Triangle,Vector3} from 'three';
import {palmCenter} from '../../src/contact-patches.js';

const tau=2*Math.PI;
// The fitted skin has seams. Require a winding close to a single turn
// (or zero) and report ambiguous samples, including the boundary.
const tolerance=.1,boundaryM=.000025;

export function skinPoint({indices,vertex},point){
  if(!indices?.length||indices.length%3||!point?.isVector3)
    throw Error('Missing indexed skin or landmark');
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),cross=new Vector3();
  const tri=new Triangle(a,b,c),near=new Vector3(),origin=new Vector3(),closest=new Vector3();
  let total=0,d2=Infinity,faces=0;
  for(let j=0;j<indices.length;j+=3){
    a.subVectors(vertex(indices[j]),point);
    b.subVectors(vertex(indices[j+1]),point);
    c.subVectors(vertex(indices[j+2]),point);
    const det=a.dot(cross.crossVectors(b,c));
    // Exact degenerate faces do not contribute. Do not let a NaN skin
    // vertex turn into a plausible zero winding or distance.
    if(!Number.isFinite(det))throw Error('Non-finite fitted skin');
    if(!det&&tri.getArea()===0)continue;
    const x=a.length(),y=b.length(),z=c.length();
    total+=Math.atan2(det,x*y*z+a.dot(b)*z+b.dot(c)*x+c.dot(a)*y);
    faces++;
    tri.closestPointToPoint(origin,near);
    const r=near.lengthSq();
    if(r<d2){d2=r;closest.copy(near);}
  }
  const winding=total/tau,magnitude=Math.abs(winding),distanceM=Math.sqrt(d2);
  if(!faces||!Number.isFinite(winding)||!Number.isFinite(distanceM))
    throw Error('Inconclusive skin geometry');
  const state=distanceM<=boundaryM?'boundary':magnitude<tolerance?'outside':
    Math.abs(magnitude-1)<tolerance?'inside':'uncertain';
  return {state,winding,distanceM,nearest:closest.add(point).toArray()};
}

export function inspectHandVolume(skin,arm){
  const wrist=skinPoint(skin,arm.tip.getWorldPosition(new Vector3()));
  const palm=skinPoint(skin,palmCenter(arm,new Vector3()));
  const landmarks=[wrist,palm];
  const inside=landmarks.filter(p=>p.state==='inside');
  return {wrist,palm,buried:inside.length>0,
    uncertain:landmarks.some(p=>p.state==='uncertain'||p.state==='boundary'),
    deepestM:Math.max(0,...inside.map(p=>p.distanceM))};
}

export function volumeFlags(rows){
  let buried=0,uncertain=0,missed=0,peakM=0;
  for(const hit of rows){
    const v=hit.volume;
    if(!v)throw Error('Missing fitted volume observation');
    if(v.buried){buried++;if(!hit.intersection)missed++;}
    if(v.uncertain)uncertain++;
    peakM=Math.max(peakM,v.deepestM);
  }
  return {samples:rows.length,buried,uncertain,missed,peakM};
}
