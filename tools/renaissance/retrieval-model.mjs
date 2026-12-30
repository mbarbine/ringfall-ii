// Offline numerical comparisons only. This module cannot select or return a pose.
import {createHash} from 'node:crypto';
import {Quaternion,Vector3} from 'three';
import {compatiblePair} from '../../src/motion-lab-matching.js';
import {throwStage} from '../../src/performance.js';
import {joints} from '../dockyard/fit.js';

export const HORIZON=4;
export const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const modes=['ready','grip','held','throw','thrown','down','recover','grapple','reversal'];
const phases=['approach','tie','lift','impact','recovery','counter','reversed','settled'];
const oneHot=(names,value)=>names.map(name=>Number(name===value));
const local=([x,y,z],angle)=>{
  const c=Math.cos(angle),s=Math.sin(angle);
  return [c*x-s*z,y,s*x+c*z];
};
const delta=(a,b,angle)=>local(a.map((v,i)=>v-b[i]),angle);
const finite=x=>{if(!x.length||!x.every(Number.isFinite))throw Error('Invalid retrieval vector');return x;};
const active=p=>['throw','thrown'].includes(p.mode);
const stage=p=>active(p)?throwStage(p):p.duration?Math.min(1,p.age/p.duration):0;

// finishExchange annotates a complete tape. This separate clock only sees
// events that have *already* arrived at the current tick.
export function observePhase(before,{match,events}){
  let phase=before==='impact'?'recovery':before==='counter'?'reversed':before??'approach';
  for(const e of events){
    if(e.t!==match.tick)throw Error('Off-clock event');
    if(e.type==='grip')phase='tie';
    if(e.type==='lift')phase='lift';
    if(e.type==='throw')phase='impact';
    if(e.type==='reversal')phase='counter';
  }
  if(['recovery','reversed'].includes(phase)&&match.players.every(f=>f.mode==='ready'))phase='settled';
  if(!phases.includes(phase))throw Error('Unobserved phase');
  return phase;
}

// During the symmetric approach we have not yet seen an initiator. Never
// borrow this role from the script or the eventual outcome of the tie-up.
export function observeInitiator(before,{commands,events}){
  let initiator=before;
  if(initiator===null&&commands){
    const slot=commands.findIndex(c=>c.act==='grapple'&&!c.guard);
    if(slot>=0)initiator=slot;
  }
  for(const e of events)if(e.type==='grip'&&e.slot!==initiator)throw Error('Unobserved initiating input');
  return initiator;
}

// This is an eligibility key for comparing numerical descriptors across
// different rigs. A runtime clip still needs the stronger compatiblePair.
export function semanticKey({match:m,events},seat,phase,contacts){
  if(m.version!==39||m.options.mode!=='singles'||m.players.length!==2||contacts.length!==2||
    !([0,1].includes(seat)||seat===null&&phase==='approach')||!phases.includes(phase))
    throw Error('Invalid paired context');
  const pair=m.players.map((f,i)=>{
    const c=contacts[i];
    if(f.slot!==i||!Number.isSafeInteger(f.actionInstance)||!Number.isSafeInteger(f.age)||
       !Number.isFinite(f.duration)||!f.mode||!Array.isArray(c.hands)||
       ![c.soles,c.palms].every(mask=>Number.isInteger(mask)&&mask>=0&&mask<4))
      throw Error('Missing seat state');
    return [i,f.mode,f.action,f.actionInstance,f.target,f.age,f.duration,f.outside,f.rear,
      f.rack,f.fromCarry,!!f.flight,!!f.landed,!!f.guard,!!f.hit,stage(f),c.soles,c.palms,
      c.hands,c.patches];
  });
  return JSON.stringify([m.version,m.options.mode,m.options.venue,m.options.seed,m.phase,
    seat,phase,pair,events.map(e=>[e.type,e.slot,e.target,e.move,e.outcome])]);
}

// Continuous distances use the same nine blocks in both arms. The command
// is the one just consumed. Planned inputs and observed future motion never
// enter a descriptor, including when the applied command is neutral.
export function describe({match,commands},players,before,contacts,phase,seat){
  const blocks={pose:[],jointVelocity:[],rootVelocity:[],desired:[],orientation:[],
    ground:[],action:[],opponent:[],phase:[]};
  if(!phases.includes(phase)||players.length!==2||before.length!==2||commands?.length!==2)
    throw Error('Missing current or backward sample');
  for(const [i,p] of players.entries()){
    const f=match.players[i],q=players[1-i],old=before[i],contact=contacts[i],a=p.angle;
    if(p.slot!==i||f.slot!==i||p.id!==f.id||old.id!==p.id||old.slot!==i||
       f.mode!==p.mode||p.age!==f.age||f.actionInstance!==p.instance||p.move!==(f.action??null))
      throw Error('Detached fitted actor');
    for(const j of joints){
      blocks.pose.push(...delta(p.bones[j],p.bones.pelvis,a));
      blocks.jointVelocity.push(...delta(p.bones[j],old.bones[j],a).map(v=>v*60));
    }
    blocks.rootVelocity.push(...delta(p.root,old.root,a).map(v=>v*60),...local([p.vx,0,p.vz],a));
    const dir=local([commands[i].x??0,0,commands[i].z??0],a);
    for(const dt of [.1,.25,.4])blocks.desired.push(dir[0]*dt,dir[2]*dt);
    const chest=new Quaternion(...p.orientations.chest);
    blocks.orientation.push(Math.sin(a),Math.cos(a),...new Vector3(0,1,0).applyQuaternion(chest).toArray(),
      ...new Vector3(0,0,1).applyQuaternion(chest).toArray());
    blocks.ground.push(contact.soles&1,contact.soles>>1,contact.palms&1,contact.palms>>1,...contact.heights);
    blocks.action.push(Number(i===seat),...oneHot(modes,p.mode),Number(!modes.includes(p.mode)),
      Number(!!p.move),Number(p.move==='dockyard_powerslam'),Number(!!f.rear),Number(!!f.rack),
      Number(!!f.outside),Number(f.target===1-i),contact.hands.length);
    blocks.opponent.push(...delta(q.root,p.root,a),...delta(q.bones.pelvis,p.bones.pelvis,a));
    blocks.phase.push(...oneHot(phases,phase),stage(f));
  }
  const layout=Object.fromEntries(Object.entries(blocks).map(([name,v])=>[name,v.length]));
  return {layout,x:finite(Float32Array.from(Object.values(blocks).flat()))};
}

// Supervision only. The same start-frame orientation is used for the entire
// displacement, including the contribution of root motion and rotation.
export function displacement(start,end){
  return finite(Float32Array.from(start.flatMap((p,i)=>joints.flatMap(j=>
    delta(end[i].bones[j],p.bones[j],p.angle)))));
}

function centered(rows){
  const n=rows[0].length,mean=new Float64Array(n);
  for(const row of rows){
    if(finite(row).length!==n)throw Error('Inconsistent vector length');
    for(let i=0;i<n;i++)mean[i]+=row[i]/rows.length;
  }
  return mean;
}
function dot(a,b){
  let sum=0;
  for(let i=0;i<a.length;i++)sum+=a[i]*b[i];
  return sum;
}
function transposeTimes(matrix,v){
  const out=new Float64Array(matrix[0].length);
  for(let i=0;i<matrix.length;i++){
    const row=matrix[i],s=v[i];
    for(let j=0;j<out.length;j++)out[j]+=row[j]*s;
  }
  return out;
}
function scale(x,k){
  for(let i=0;i<x.length;i++)x[i]*=k;
  return x;
}
function unit(x){
  const l=Math.sqrt(dot(x,x));
  if(!(l>1e-12))throw Error('Degenerate latent axis');
  return scale(x,1/l);
}
function minus(row,w,t){
  for(let j=0;j<row.length;j++)row[j]-=t*w[j];
}

// Supervised PLS2 with fixed iteration count. Fit only on development windows
// that have a complete observed label. Equalize block energy for both searches.
export function fitRepresentation(development,layout){
  if(development.length<16||development.length>8192||development.some(r=>r.split!=='development'))
    throw Error('Expected bounded development observations');
  const rows=development.map(r=>r.x),mean=centered(rows),weights=new Float64Array(mean.length);
  let first=0;
  for(const width of Object.values(layout)){
    if(!Number.isInteger(width)||width<1||first+width>mean.length)throw Error('Invalid feature layout');
    let energy=0;
    for(const row of rows)for(let j=first;j<first+width;j++)energy+=(row[j]-mean[j])**2;
    weights.fill(1/Math.sqrt(Math.max(1e-6,energy/rows.length)),first,first+width);
    first+=width;
  }
  if(first!==mean.length)throw Error('Missing feature block');
  const normalize=x=>{
    if(finite(x).length!==mean.length)throw Error('Unknown feature shape');
    return Float64Array.from(x,(v,i)=>(v-mean[i])*weights[i]);
  };
  const X=rows.map(normalize),targets=development.map(r=>r.y),center=centered(targets);
  const Y=targets.map(y=>Float64Array.from(y,(v,i)=>v-center[i]));
  const axes=[];
  for(let k=0;k<12;k++){
    const energy=new Float64Array(Y[0].length);
    for(const y of Y)for(let j=0;j<y.length;j++)energy[j]+=y[j]**2;
    const peak=Math.max(...energy);
    if(peak<1e-12)break;
    const index=energy.indexOf(peak);
    let u=Y.map(y=>y[index]),w,t;
    for(let it=0;it<6;it++){
      w=unit(transposeTimes(X,u));
      t=X.map(x=>dot(x,w));
      const q=unit(transposeTimes(Y,t));
      u=Y.map(y=>dot(y,q));
    }
    const tt=dot(t,t);
    if(!(tt>1e-12))throw Error('Rank exhausted');
    const p=scale(transposeTimes(X,t),1/tt),q=scale(transposeTimes(Y,t),1/tt);
    const amplitude=Math.sqrt(dot(q,q));
    if(!Number.isFinite(amplitude))throw Error('Unstable representation');
    axes.push({w,p,amplitude});
    for(let i=0;i<X.length;i++){
      minus(X[i],p,t[i]);
      minus(Y[i],q,t[i]);
    }
  }
  if(!axes.length)throw Error('No learned signal');
  const direct=x=>finite(Float32Array.from(normalize(x)));
  const learned=x=>{
    const residual=normalize(x);
    return finite(Float32Array.from(axes,({w,p,amplitude})=>{
      const score=dot(residual,w);
      minus(residual,p,score);
      return score*amplitude;
    }));
  };
  return {direct,learned,dimensions:{direct:mean.length,learned:axes.length},
    trainingWindows:rows.length,modelSha256:digest({layout,mean,weights,axes})};
}

// No target table, pose, clip or trajectory is reachable through this search.
// Reject semantic mismatches before reading any continuous descriptors.
export function eligible(query,pool,control=false,checks=null){
  if(!query.key||query.holds.length)return [];
  const accepted=[];
  for(const candidate of pool){
    if(!candidate.key||candidate.holds.length||candidate.key!==query.key)continue;
    const same=compatiblePair(query.match,candidate.match);
    if(checks){
      checks.inspected++;
      if(same)checks.compatible++;
    }
    if(control){
      if(candidate.split!=='control'||query.split!=='control'||!same||
         !query.authoritySha256||query.authoritySha256!==candidate.authoritySha256)continue;
    }else{
      if(query.split!=='holdout'||candidate.split!=='development'||same||
        query.match.players.some(p=>candidate.match.players.some(c=>p.id===c.id)))
        throw Error('Overlapping roster or invalid evaluation source');
    }
    accepted.push(candidate);
  }
  return accepted;
}
export function nearest(query,eligibleRows,encoder,cache){
  if(!eligibleRows.length)return null;
  const x=encoder(query.x);
  let best=null;
  for(const row of eligibleRows){
    if(!cache.has(row.id))cache.set(row.id,encoder(row.x));
    const candidate=cache.get(row.id);
    let cost=0;
    if(candidate.length!==x.length)throw Error('Mismatched representations');
    for(let j=0;j<x.length;j++)cost+=(x[j]-candidate[j])**2;
    if(!Number.isFinite(cost))throw Error('Invalid distance');
    if(!best||cost<best.cost||(cost===best.cost&&row.id<best.id))best={id:row.id,cost};
  }
  return best;
}
