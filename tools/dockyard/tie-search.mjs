// Offline only. Fit the two linked arm pairs against the skinned opponent.
// The initiating collar leads the receiving forearm. The receiving post
// leads the initiator's sleeve. The post also depends on the fitted sleeve.
import {Quaternion,Vector3} from 'three';
import {solveChain} from '../../src/contact.js';
import {applySkin,gripNodes} from './grip.js';
import {handQuery,supportQuery} from './surface.mjs';
import {inspectHandVolume} from './skin-volume.js';

const position=bone=>bone.getWorldPosition(new Vector3());
const rotation=bone=>bone.getWorldQuaternion(new Quaternion());
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export const tieBounds=Object.freeze({travelM:.125,turnRad:.54,minimumM:.0006,maximumM:.004});
const {travelM,turnRad,minimumM,maximumM}=tieBounds;

// Near and far paths in the leading hand's frame. Lengths in metres,
// angles in radians. One route must span the complete interval.
export const tieRoutes=Object.freeze({
  collar:[
    {raise:.07,arc:.20,turn:-.56,orbit:0,slide:-.06,swivel:-.24},
    {raise:.07,arc:.20,turn:-.53,orbit:0,slide:-.06,swivel:-.24},
    {raise:.06,arc:.05,turn:-.50,orbit:0,slide:-.045,swivel:-.24},
    {raise:.06,arc:.05,turn:-.50,orbit:0,slide:-.06,swivel:-.24}
  ],
  shoulder:[
    {turn:0,orbit:0,slide:-.082,swivel:0},
    {turn:.20,orbit:.60,slide:-.04,swivel:.22},
    {turn:0,orbit:.60,slide:-.04,swivel:0}
  ]
});
for(const list of Object.values(tieRoutes)){
  list.forEach(Object.freeze);
  Object.freeze(list);
}

function chain(actors,{i,k,name}){
  const actor=actors[i],arm=actor.contacts[k].arm,nodes=gripNodes(actor,k,true);
  const read=()=>nodes.map(n=>n.quaternion.clone());
  const original=read(),start=position(arm.tip);
  function seed(){
    const q=read(),root=position(arm.upper),wrist=position(arm.tip);
    const elbow=position(arm.lower),pole=elbow.clone().sub(root),face=rotation(arm.tip);
    // Leave one milliradian at either stop for interpolation between
    // solutions. Never change the limits on the source rig.
    const fitted=arm.limits?{...arm,limits:{min:arm.limits.min+.001,max:arm.limits.max-.001}}:arm;
    function place(target,turn){
      nodes.forEach((n,j)=>n.quaternion.copy(q[j]));
      arm.upper.updateWorldMatrix(true,true);
      const axis=target.clone().sub(root).normalize();
      solveChain(fitted,target,pole.clone().applyAxisAngle(axis,turn));
      const hand=arm.tip.quaternion;
      hand.copy(rotation(arm.tip.parent).invert().multiply(face)).normalize();
      // Reserve 30 mrad of the existing joint envelope for the wrist.
      const angle=hand.angleTo(original[2]);
      if(angle>.51)hand.rotateTowards(original[2],angle-.51);
      arm.tip.updateWorldMatrix(true,true);
    }
    function result(){
      const distance=position(arm.tip).distanceTo(start);
      const current=read(),turn=Math.max(...current.slice(0,3).map((r,j)=>r.angleTo(original[j])));
      if(!(distance<=travelM&&turn<=turnRad))return null;
      return {i,k,name,q:current.map((r,j)=>original[j].clone().invert().multiply(r).normalize())};
    }
    return {actor,arm,i,k,name,start,elbow,wrist,place,result};
  }
  return {seed};
}

// The moving wrist is the only variable during a ray search. Never reuse
// an acceleration structure after the opposing arm has moved.
function cast(probes,hand,center,normal,turn,lo,hi,margin){
  if(normal.lengthSq()<.999)return false;
  const query=handQuery(probes,hand.i,hand.k,hand.name);
  function gap(d){
    hand.place(center.clone().addScaledVector(normal,d),turn);
    return query().gap;
  }
  if(gap(lo)>=margin||gap(hi)<margin)return false;
  for(let j=0;j<9;j++){
    const mid=(lo+hi)/2;
    if(gap(mid)<margin)lo=mid;else hi=mid;
  }
  return gap(hi)<=maximumM;
}

function collar(probes,lead,other,route,sign){
  const chest=position(other.actor.bones.chest),up=position(other.actor.bones.head).sub(chest).normalize();
  const radial=lead.wrist.clone().sub(chest).projectOnPlane(up),radius=radial.length();
  const center=lead.wrist.clone().sub(radial).addScaledVector(up,route.raise);
  const normal=radial.normalize().applyAxisAngle(up,route.arc*sign);
  return cast(probes,lead,center,normal,route.turn*sign,radius-.115,radius+.120,.0018);
}

function nearestNormal(pair){
  return new Vector3(...pair.from).sub(new Vector3(...pair.to)).normalize();
}
function post(probes,lead,turn){
  const pair=handQuery(probes,lead.i,lead.k,lead.name)();
  const normal=pair.gap>0?nearestNormal(pair):lead.elbow.clone().sub(lead.wrist).normalize();
  lead.place(lead.wrist.clone().addScaledVector(normal,.0016),turn);
}

function follow(probes,lead,other,route,sign){
  const {upper,lower,tip}=lead.arm;
  const sleeve=other.name==='sleeve';
  const center=position(sleeve?upper:lower),line=position(sleeve?lower:tip).sub(center);
  if(line.lengthSq()<1e-10)return false;
  const along=clamp(other.start.clone().sub(center).dot(line)/line.lengthSq(),0,1);
  center.addScaledVector(line,along);
  line.normalize();
  const normal=other.start.clone().sub(center).normalize().applyAxisAngle(line,route.orbit*sign);
  center.addScaledVector(line,route.slide);
  return cast(probes,other,center,normal,route.swivel*sign,.02,.165,.002);
}

export function tieContact(probes,{i,k,name},arm){
  const gapM=handQuery(probes,i,k,name)().gap;
  const {handM,armM}=supportQuery(probes,i,k).check();
  const {wrist,palm}=inspectHandVolume(probes[1-i].skin,arm);
  const clear=gapM>=minimumM&&gapM<=maximumM&&handM>=minimumM&&armM>=minimumM&&
    wrist.state==='outside'&&palm.state==='outside';
  return {gapM,handM,armM,wrist:wrist.state,palm:palm.state,clear};
}

// Start at the transfer pose for this exact tick. The regional surface fit
// supplies the finger curl and wrist frame only within this detached trial.
export function fitLink({actors,probes},links,skin,route){
  const seeds=links.map(link=>chain(actors,link));
  applySkin(actors,skin,[[],[]]);
  const [lead,other]=seeds.map(s=>s.seed()),sign=lead.k?-1:1;
  const shoulder=lead.name==='shoulder';
  if(shoulder)post(probes,lead,route.turn*sign);
  else if(!collar(probes,lead,other,route,sign))return null;
  if(!follow(probes,lead,other,route,sign))return null;
  if(shoulder){
    // Moving the sleeve rotated the upper arm supporting the post. Allow
    // one bounded correction along the new closest pair and refit the grip.
    const pair=handQuery(probes,lead.i,lead.k,lead.name)();
    if(pair.gap>0&&Math.abs(pair.gap-.002)>.0004){
      const target=position(lead.arm.tip).addScaledVector(nearestNormal(pair),clamp(.002-pair.gap,-.005,.005));
      lead.place(target,route.turn*sign);
      if(!follow(probes,lead,other,route,sign))return null;
    }
  }
  const result=[lead.result(),other.result()];
  if(result.includes(null))return null;
  if(![lead,other].every(h=>tieContact(probes,h,h.arm).clear))return null;
  return result;
}
