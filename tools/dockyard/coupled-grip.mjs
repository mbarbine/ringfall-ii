// Offline two-arm correction. Use the moving material points of both rigs
// in the same small linear solve. A contact on one chain can otherwise put
// the other forearm back through a bicep on the very next iteration.
import {Quaternion,Triangle,Vector3} from 'three';
import {applySkin,gripNodes} from './grip.js';
import {gripWitnesses} from './surface.mjs';
import {tieBounds,tieContact} from './tie-search.mjs';

const position=node=>node.getWorldPosition(new Vector3());
const rotation=node=>node.getWorldQuaternion(new Quaternion());
const axis=(v,r)=>new Quaternion().setFromAxisAngle(v,r);
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
const up=new Vector3(0,1,0),identity=new Quaternion();

// Initial directions from original synthetic fits, in radians. Each row
// is shared across all sizes, handedness and seats. Use three axes at the
// upper arm, elbow and wrist, first leading hand then following hand.
// These are search seeds only. Every pose has to pass the fitted skin audit.
const start=(backward,angles)=>Object.freeze({backward,angles:Object.freeze(angles)});
const collar=Object.freeze([
  start(false,[-.27,.34,-.16, .14,.04,-.13, -.02,0,.02,  .10,-.30,.29, .09,-.15,-.06, .06,-.04,.05]),
  start(false,[-.12,.47,-.17, -.37,-.36,-.23, -.28,.18,-.30,  -.20,-.17,-.34, .01,-.09,.41, -.01,-.05,.19]),
  start(true,[-.46,.18,-.17, .12,.16,-.14, -.16,-.09,-.23,  -.13,-.44,.25, -.27,.04,.32, -.43,.08,-.31])
]);

const shoulder=Object.freeze([
  start(false,[-.088,-.201,-.069, .076,.112,-.018, .086,.251,.006, .183,.172,-.038, -.139,.001,.003, -.041,-.177,.003])
]);
export const coupledStarts=Object.freeze({collar,shoulder});

function chain(actors,link){
  const {i,k}=link,actor=actors[i],{arm}=actor.contacts[k],sign=k?-1:1;
  const fwd=position(actors[1-i].bones.chest).sub(position(actor.bones.chest)).setY(0).normalize();
  if(fwd.lengthSq()<.999)throw Error('Missing tie direction');
  const side=fwd.clone().cross(up),nodes=gripNodes(actor,k,true);
  const saved=nodes.map(b=>b.quaternion.clone()),wrist=position(arm.tip);
  const world=nodes.slice(0,3).map(rotation),inverse=world.map(q=>q.clone().invert());
  function move(values,offset){
    const angles={};
    for(let j=0;j<3;j++){
      const d=offset+3*j;
      const change=inverse[j].clone().multiply(axis(up,values[d]*sign))
        .multiply(axis(side,values[d+1])).multiply(axis(fwd,values[d+2]*sign))
        .multiply(world[j]).normalize();
      nodes[j].quaternion.copy(saved[j]).multiply(change).normalize();
      angles['angle'+j]=identity.angleTo(change);
    }
    const e=position(arm.lower),w=position(arm.tip);
    const flex=e.clone().sub(position(arm.upper)).angleTo(w.clone().sub(e));
    return {...angles,turn:Math.max(...Object.values(angles)),flex,travel:w.distanceTo(wrist)};
  }
  const result=()=>({...link,q:nodes.map((n,j)=>saved[j].clone().invert().multiply(n.quaternion).normalize())});
  return {arm,move,result};
}

// Store a material point by its barycentric coordinates. Its world
// position changes as all the bones contributing to the face move.
function point(skin,ids,p){
  const triangle=new Triangle(...ids.map(skin.vertex));
  const bc=triangle.getBarycoord(new Vector3(...p),new Vector3());
  if(!bc||!bc.toArray().every(Number.isFinite))return null;
  const weights=bc.toArray(),normal=triangle.getNormal(new Vector3());
  const project=n=>ids.reduce((s,id,j)=>s+weights[j]*skin.vertex(id).dot(n),0);
  return {normal,project};
}

function constraint(probes,i,hit,aim){
  const {from,to,gap,faces}=hit;
  const a=point(probes[i].skin,faces[0],from),b=point(probes[1-i].skin,faces[1],to);
  if(!a||!b)return null;
  // At an intersection there is no signed depth. Use the opposing normals
  // as a trial direction only. Recompute both closest faces before accepting.
  const normal=gap>1e-7?new Vector3(...from).sub(new Vector3(...to)):b.normal.sub(a.normal);
  if(normal.lengthSq()<1e-18)return null;
  normal.normalize();
  const read=()=>a.project(normal)-b.project(normal),origin=read();
  return {lo:(gap===0?.002:aim?.00215:.00138)-gap,hi:aim&&gap>0?.00238-gap:Infinity,
    delta:()=>read()-origin};
}

function limits(rows,states,chains){
  for(const [i,pose] of states.entries()){
    const {min,max}=chains[i].arm.limits;
    const bound=(key,lo,hi)=>rows.push({lo:lo-pose[key],hi:hi-pose[key],delta:s=>s[i][key]-pose[key]});
    bound('travel',-Infinity,tieBounds.travelM-.002);
    for(const key of ['angle0','angle1','angle2'])bound(key,0,tieBounds.turnRad-.0015);
    bound('flex',min+.01,max-.005);
  }
}

// Project the proposed step onto the linearized contact and posture
// constraints. Cap each update in radians and always remeasure on the mesh.
function nextAngles(v,rows,move){
  const step=new Float64Array(v.length),h=1e-5;
  for(const row of rows)row.a=new Float64Array(v.length);
  for(let j=0;j<v.length;j++){
    const trial=v.slice();
    trial[j]+=h;
    const pose=move(trial);
    for(const row of rows)row.a[j]=row.delta(pose)/h;
  }
  for(let pass=0;pass<28;pass++)for(const {lo,hi,a} of rows){
    const at=dot(a,step),diff=Math.min(hi,Math.max(lo,at))-at;
    if(Math.abs(diff)<1e-9)continue;
    const scale=diff/Math.max(.00025,dot(a,a));
    for(let j=0;j<step.length;j++)step[j]+=a[j]*scale;
  }
  const factor=Math.min(.92,.064/Math.max(...step.map(Math.abs)));
  return v.map((x,j)=>x+factor*step[j]);
}

export function fitCoupled({actors,probes},links,skin,initial){
  const pair=links.map(h=>h.name).join('/');
  if(!['collar/forearm','shoulder/sleeve'].includes(pair)||!Array.isArray(initial)||
    initial.length!==18||!initial.every(Number.isFinite))throw Error('Invalid coupled grip');
  const chains=links.map(h=>chain(actors,h));
  if(chains.some(c=>!c.arm.limits))return null;
  // Retain the existing finger articulation. Rotate the upper arm, lower
  // arm and hand relative to the original pose for this particular tick.
  applySkin(actors,skin,[[],[]]);
  function move(v){
    const states=chains.map((c,i)=>c.move(v,9*i));
    probes.forEach(p=>p.update());
    return states;
  }
  let angles=initial;
  for(let attempt=0;attempt<32;attempt++){
    const state=move(angles),rows=[];
    let close=state.every(({turn,travel,flex},i)=>{
      const {min,max}=chains[i].arm.limits;
      return turn<=tieBounds.turnRad-.0003&&travel<=tieBounds.travelM-.0005&&flex>=min+.006&&flex<=max-.002;
    });
    for(const {i,k,name} of links){
      const {aim,hand,arm}=gripWitnesses(probes,i,k,name);
      if(!(aim.gap>=.0016&&aim.gap<=.0029&&hand.gap>=.00108&&arm.gap>=.00108))close=false;
      for(const hit of [aim,hand,arm]){
        if(hit!==aim&&hit.gap>.04)continue;
        const row=constraint(probes,i,hit,hit===aim);
        if(row)rows.push(row);
      }
    }
    if(close){
      if(!chains.every((c,j)=>tieContact(probes,links[j],c.arm).clear))return null;
      return {angles,plan:chains.map(c=>c.result())};
    }
    limits(rows,state,chains);
    angles=nextAngles(angles,rows,move);
    if(!angles.every(Number.isFinite))return null;
  }
  return null;
}
