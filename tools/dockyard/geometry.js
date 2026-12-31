// CPU skin observations on buildActor's actual fitted meshes, before the final
// vertex shader. See README for the pinned FRWF1 contact-test lineage.
import {Triangle,Vector3} from 'three';
import {palmCenter} from '../../src/contact-patches.js';
import {throwStage} from '../../src/performance.js';
import {links} from './fit.js';

const sides=['left','right'];
const pos=b=>b.getWorldPosition(new Vector3());
const sq=x=>x*x;
const horizontal=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);

// Select by skin influence, never by a vertex number from another model.
function classify(mesh){
  const {skinWeight:w,skinIndex:j,position:p}=mesh.geometry.attributes;
  const names=mesh.skeleton.bones.map(b=>b.name);
  return Array.from({length:p.count},(_,i)=>{
    let k=0;
    for(let c=1;c<4;c++)if(w.getComponent(i,c)>w.getComponent(i,k))k=c;
    return names[j.getComponent(i,k)];
  });
}

// Deterministic farthest-point sampling in the neutral fitted skin. Include
// fingers and palm. The measured gap is a sampled unsigned surface distance.
function handSites(mesh,ids){
  if(!ids.length)throw Error('Missing skinned hand');
  const points=ids.map(i=>mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld));
  const nearest=new Float64Array(ids.length).fill(Infinity);
  const result=[];
  let next=0;
  while(result.length<24){
    result.push(ids[next]);
    let far=0;
    const anchor=points[next];
    for(let i=0;i<ids.length;i++){
      nearest[i]=Math.min(nearest[i],anchor.distanceToSquared(points[i]));
      if(nearest[i]>far){far=nearest[i];next=i;}
    }
    if(far<1e-10)break;
  }
  return result;
}

const regions={
  leftHand:/^left(Hand|Index|Little|Middle|Ring|Thumb)/,
  rightHand:/^right(Hand|Index|Little|Middle|Ring|Thumb)/,
  collar:/^(head|chest)$/, shoulder:/UpperArm$|^chest$/, sleeve:/UpperArm$/,
  forearm:/Forearm$|Hand$/, carry:/^(pelvis|abdomen|chest)$|Thigh$/,
  waist:/^(pelvis|abdomen|chest)$/
};

export function bindGeometry(actor){
  actor.root.updateMatrixWorld(true);
  const feet=[[],[]],soleSets=[],groups={},hands=[],handIds=[],palms=[];
  let body,labels,hair;
  const calves=[[],[]],tape=[[],[]],elbows=[[],[]];
  actor.body.traverse(mesh=>{
    if(!mesh.isSkinnedMesh || !mesh.visible)return;
    if(mesh.material.name==='hair')hair=mesh;
    if(mesh.name==='Stitched knee pads, laced boots and wrist tape'){
      // The whole section retains its ordered bind pair. At a cuff either
      // joint can have zero influence, so the dominant label loses vertices.
      const joints=mesh.geometry.attributes.skinIndex,bones=mesh.skeleton.bones;
      for(let i=0;i<joints.count;i++){
        const a=bones[joints.getX(i)].name,b=bones[joints.getY(i)].name;
        for(const [k,side] of sides.entries()){
          if(a===side+'Forearm'&&b===side+'Hand')tape[k].push([mesh,i]);
          if(a===side+'UpperArm'&&b===side+'Forearm')elbows[k].push([mesh,i]);
        }
      }
      return;
    }
    const skin=mesh.material.name==='skin-and-ring-gear';
    if(!skin && mesh.name!=='articulated-wrestling-boot-uppers')return;
    const dominant=classify(mesh),index=mesh.geometry.index?.array;
    if(!index)throw Error('Expected indexed fitted skin');
    const ids=new Set(index);
    // The upstream all-vertex audit includes positions no longer present
    // in the draw index. Keep those in floor checks, only rendered triangles
    // in grip and hand distance queries.
    for(let i=0;i<dominant.length;i++){
      const name=dominant[i];
      if(skin&&(name==='leftShin'||name==='rightShin'))calves[Number(name==='rightShin')].push(i);
      if(name==='leftFoot'||name==='rightFoot')feet[Number(name==='rightFoot')].push([mesh,i]);
    }
    if(!skin)return;
    if(body)throw Error('Ambiguous fitted skin');
    body=mesh;labels=dominant;
    for(const side of sides){
      const hand=new RegExp('^'+side+'(Hand|Index|Little|Middle|Ring|Thumb)');
      const fingers=[...ids].filter(i=>hand.test(dominant[i]));
      handIds.push(fingers);
      palms.push(fingers.filter(id=>dominant[id]===side+'Hand'));
      hands.push(handSites(mesh,fingers));
    }
    for(const [name,region] of Object.entries(regions)){
      const list=[];
      for(let i=0;i<index.length;i+=3){
        const a=index[i],b=index[i+1],c=index[i+2];
        if(region.test(dominant[a]) && region.test(dominant[b]) && region.test(dominant[c]))list.push(a,b,c);
      }
      if(!list.length)throw Error('Missing contact region '+name);
      groups[name]=list;
    }
  });
  if(!body || feet.some(list=>!list.length))throw Error('Incomplete athlete skin');
  const tmp=new Vector3(),tri=new Triangle(),nearest=new Vector3();
  const world=Array.from({length:labels.length},()=>new Vector3());
  const tag=new Uint32Array(labels.length);
  let epoch=0;
  function update(){
    // SkinnedMesh refreshes its attached bindMatrixInverse in updateMatrixWorld.
    // updateWorldMatrix alone can double-apply the actor pivot after a seek.
    actor.root.updateMatrixWorld(true);
    epoch++;
  }
  function vertex(i){
    if(tag[i]!==epoch){
      body.getVertexPosition(i,world[i]).applyMatrix4(body.matrixWorld);
      tag[i]=epoch;
    }
    return world[i];
  }
  update();
  for(const [i,ids] of feet.entries()){
    const foot=actor.contacts[i].leg.tip;
    const centers=[new Vector3(),new Vector3()],counts=[0,0];
    for(const [m,id] of ids){
      m.getVertexPosition(id,tmp).applyMatrix4(m.matrixWorld);
      if(tmp.y>.008)continue;
      const end=Number(tmp.z>actor.contacts[i].ankle.z+.065);
      centers[end].add(tmp);counts[end]++;
    }
    if(counts.some(n=>!n))throw Error('Missing toe or heel skin');
    soleSets.push(centers.map((p,k)=>foot.worldToLocal(p.divideScalar(counts[k]))));
  }
  function boot(i,footprint=false){
    let y=Infinity,lowest;
    const near=[];
    for(const [mesh,id] of feet[i]){
      mesh.getVertexPosition(id,tmp).applyMatrix4(mesh.matrixWorld);
      if(tmp.y<y){y=tmp.y;lowest=tmp.toArray();}
      if(footprint&&Math.abs(tmp.y)<=.006)near.push([tmp.x,tmp.z]);
    }
    const [heel,toe]=soleSets[i].map(p=>actor.contacts[i].leg.tip.localToWorld(p.clone()).toArray());
    return {y,lowest,heel,toe,...(footprint?{outline:hull(near)}:{})};
  }
  function closest(name,points){
    const list=groups[name];
    if(!list)throw Error('Unknown contact region '+name);
    let best=Infinity,from,to,normal;
    for(let i=0;i<list.length;i+=3){
      const a=vertex(list[i]),b=vertex(list[i+1]),c=vertex(list[i+2]);
      const x=Math.min(a.x,b.x,c.x),X=Math.max(a.x,b.x,c.x);
      const y=Math.min(a.y,b.y,c.y),Y=Math.max(a.y,b.y,c.y);
      const z=Math.min(a.z,b.z,c.z),Z=Math.max(a.z,b.z,c.z);
      tri.set(a,b,c);
      for(const p of points){
        if(sq(Math.max(0,x-p.x,p.x-X))+sq(Math.max(0,y-p.y,p.y-Y))+sq(Math.max(0,z-p.z,p.z-Z))>=best)continue;
        tri.closestPointToPoint(p,nearest);
        const d=p.distanceToSquared(nearest);
        if(d<best){
          best=d;from=p.toArray();to=nearest.toArray();
          normal=tri.getNormal(tmp).toArray();
        }
      }
    }
    if(!Number.isFinite(best))throw Error('Unmeasurable contact surface');
    return {from,to,normal,gap:Math.sqrt(best)};
  }
  function handFloor(i){
    let y=Infinity;
    for(const id of handIds[i])y=Math.min(y,vertex(id).y);
    return y;
  }
  function palmFloor(k){
    let y=Infinity;
    for(const id of palms[k])y=Math.min(y,vertex(id).y);
    return y;
  }
  function wristFloor(k){
    let y=Infinity;
    // Preserve the combined arm-gear floor used by landing and clearance.
    for(const section of [tape[k],elbows[k]])for(const [mesh,i] of section){
      mesh.getVertexPosition(i,tmp).applyMatrix4(mesh.matrixWorld);
      y=Math.min(y,tmp.y);
    }
    return Number.isFinite(y)?y:null;
  }
  function shin(k){
    let y=Infinity,lowest;
    for(const id of calves[k]){
      const v=vertex(id);
      if(v.y<y){lowest=v;y=v.y;}
    }
    if(!lowest)throw Error('Missing fitted shin');
    return {y,lowest:lowest.toArray()};
  }
  function hairFloor(){
    if(!hair)return null;
    let y=Infinity;
    for(let j=0;j<hair.geometry.attributes.position.count;j++){
      hair.getVertexPosition(j,tmp).applyMatrix4(hair.matrixWorld);
      y=Math.min(y,tmp.y);
    }
    return y;
  }
  // Unlike the regional gap, include seam triangles with any vertex
  // belonging to this chain. Only materialize them for the support audit.
  const sleeves=new Map();
  function armSkin(k,lower){
    if(k!==0&&k!==1)throw Error('Unknown fitted arm');
    const side=sides[k],key=side+(lower?'Arm':'Hand');
    if(!sleeves.has(key)){
      const indices=body.geometry.index.array,list=[];
      const re=new RegExp('^'+side+(lower?'Forearm$':'(Hand|Index|Little|Middle|Ring|Thumb)'));
      for(let j=0;j<indices.length;j+=3){
        const a=indices[j],b=indices[j+1],c=indices[j+2];
        if(re.test(labels[a])||re.test(labels[b])||re.test(labels[c]))list.push(a,b,c);
      }
      if(!list.length)throw Error('Missing fitted sleeve');
      sleeves.set(key,list);
    }
    return {indices:sleeves.get(key),vertex};
  }
  return {update,boot,closest,handFloor,palmFloor,shin,wristFloor,hairFloor,hand:i=>hands[i].map(vertex),armSkin,
    skin:{indices:body.geometry.index.array,vertex},
    region:name=>({indices:groups[name],vertex}),
    inventory:{palmSamples:palms.map(s=>s.length),wristTapeSamples:tape.map(s=>s.length),elbowPadSamples:elbows.map(s=>s.length),shinSamples:calves.map(s=>s.length),hairSamples:hair?.geometry.attributes.position.count??0,bootSamples:feet.map(s=>s.length),handSamples:hands.map(s=>s.length),handFloorSamples:handIds.map(s=>s.length),
      regionTriangles:Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,v.length/3]))}};
}

export function describeRig(actor,geometry){
  actor.root.updateMatrixWorld(true);
  const order=Object.keys(actor.bones).sort();
  if(order.length!==46 || links.some(([a,b])=>actor.bones[b]?.parent!==actor.bones[a]))
    throw Error('Requalify fitted skeleton');
  const bind=order.map(name=>{
    const b=actor.bones[name];
    return {name,parent:b.parent.name,position:b.position.toArray(),
      rotation:b.quaternion.toArray(),world:pos(b).toArray()};
  });
  const lengths=links.map(([a,b])=>pos(actor.bones[a]).distanceTo(pos(actor.bones[b])));
  return {id:actor.id,order,bind,lengths,bodyScale:actor.body.scale.toArray(),massKg:actor.mass,
    geometry:geometry.inventory,description:'Fitted native bind. Right handed, world metres, +Y up, +Z forward. Local xyzw.'};
}

export function gripRegions(f,p){
  // Skip acquisition and release for bearing-contact scores. Keep the game's
  // original weight/residual record even when it has no bearing sample.
  if(f.mode==='grip' && f.rear && f.age>=20 && f.age<=f.duration-10)
    return [-1,1].map(side=>({name:'waist',side}));
  if(f.mode==='throw' && throwStage(f)>=.32 && throwStage(f)<=.49)
    return p.grip.filter(g=>g.name==='carry');
  if(!f.rear && (f.mode==='grip'||f.mode==='held'))
    return p.grip.filter(g=>g.weight>=.95);
  return [];
}

// Monotone chain on the fitted boot vertices within 6 mm of the flat
// review mat. A point or an edge cannot establish a support area.
export function hull(points){
  const sorted=points.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  function half(path){
    const h=[];
    for(const p of path){
      while(h.length>1&&cross(h.at(-2),h.at(-1),p)<=1e-12)h.pop();
      h.push(p);
    }
    return h.slice(0,-1);
  }
  if(sorted.length<3)return [];
  const result=[...half(sorted),...half(sorted.reverse())];
  return result.length>=3?result:[];
}

function cross(a,b,p){return (b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);}

export function supportMargin(outline,p){
  if(outline.length<3)return null;
  let inside=true,closest=Infinity;
  for(const [i,a] of outline.entries()){
    const b=outline[(i+1)%outline.length];
    if(cross(a,b,p)<0)inside=false;
    const x=b[0]-a[0],z=b[1]-a[1];
    const u=Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*z)/(x*x+z*z)));
    closest=Math.min(closest,Math.hypot(p[0]-a[0]-u*x,p[1]-a[1]-u*z));
  }
  return inside?closest:-closest;
}

// Signed separating-axis clearance for two convex sole footprints. A
// positive projection is a lower bound on their planar separation. Zero
// means touch and a negative value flags overlap on every tested axis.
// This only covers the fitted vertices near the mat, not the whole shoe.
export function soleSeparation(a,b){
  if(a.length<3||b.length<3)return null;
  let gap=-Infinity;
  for(const points of [a,b])for(const [i,[x,z]] of points.entries()){
    const [s,t]=points[(i+1)%points.length],nx=z-t,nz=s-x,d=Math.hypot(nx,nz);
    if(!(d>1e-10))return null;
    const project=([u,v])=>((u-x)*nx+(v-z)*nz)/d;
    const p=a.map(project),q=b.map(project);
    gap=Math.max(gap,Math.min(...p)-Math.max(...q),Math.min(...q)-Math.max(...p));
  }
  return Number.isFinite(gap)?gap:null;
}

function midpoint(a,b){return a.map((x,k)=>(x+b[k])/2);}

// Torso midpoint and its axial projection are balance guides. No unmeasured
// joint forces, pressure, ground reaction or body mass distribution assumed.
export function measurePose(actors,probes,row,players){
  probes.forEach(p=>p.update());
  const result=players.map((p,i)=>{
    const f=row.match.players[i],probe=probes[i],actor=actors[i];
    const boots=[probe.boot(0,true),probe.boot(1,true)];
    const hands=gripRegions(f,p).map(({side,name})=>{
      const k=Number(side>0);
      return {name,side,palm:palmCenter(actor.contacts[k].arm,new Vector3()).toArray(),
        ...probes[1-i].closest(name,probe.hand(k))};
    });
    const handFloor=[0,1].map(k=>probe.handFloor(k));
    const brace=p.edits?.find(e=>e.basis==='assumed-mat-brace'&&e.planted);
    let post=null;
    if(brace){
      const k=Number(brace.joint==='rightHand'),arm=actor.contacts[k].arm;
      const root=pos(arm.tip),axis=pos(actor.bones[sides[k]+'Middle1']).sub(root);
      post={side:sides[k],floorM:probe.palmFloor(k),center:palmCenter(arm,new Vector3()).toArray(),
        residualM:root.distanceTo(new Vector3(...brace.anchor)),bendRad:axis.angleTo(root.sub(pos(arm.lower)))};
    }
    const landing=f.mode==='down'||f.mode==='thrown'&&throwStage(f)>.84;
    return {boots,hands,handFloor,post,palmFloor:landing?[probe.palmFloor(0),probe.palmFloor(1)]:null,tapeFloor:landing?[probe.wristFloor(0),probe.wristFloor(1)]:null,
      shinFloor:landing?[probe.shin(0).y,probe.shin(1).y]:null,
      hairFloor:landing&&p.bones.head[1]<.8?probe.hairFloor():null,torso:midpoint(p.bones.pelvis,p.bones.chest)};
  });
  const mass=actors[0].mass+actors[1].mass;
  const pair=result[0].torso.map((x,j)=>(x*actors[0].mass+result[1].torso[j]*actors[1].mass)/mass);
  for(const [i,r] of result.entries()){
    const f=row.match.players[i];
    const carried=f.mode==='throw' && result[i].hands.some(p=>p.name==='carry');
    r.balance=carried?pair:r.torso;
    r.basis=carried?'mass-weighted pair torso proxy':'own torso midpoint';
    const upright=['ready','held','grip','throw'].includes(f.mode);
    const soles=upright?r.boots.filter(b=>Math.abs(b.y)<=.006&&b.outline.length>2):[];
    const outline=hull(soles.flatMap(b=>b.outline));
    // Keep own and combined torso projections separate at pickup and release.
    r.supportArea={outline,boots:soles.length,marginM:supportMargin(outline,[r.balance[0],r.balance[2]]),
      ownMarginM:supportMargin(outline,[r.torso[0],r.torso[2]]),pairMarginM:carried?supportMargin(outline,[pair[0],pair[2]]):null};
    const anchors=r.boots.map(b=>midpoint(b.toe,b.heel));
    const [a,b]=actors[i].motion.lead===1?anchors:[anchors[1],anchors[0]];
    const width=horizontal(a,b);
    r.leadProjection=width<.05 || !['ready','held','grip','throw'].includes(f.mode) ||
      r.boots.some(b=>Math.abs(b.y)>.006)?null:
      ((r.balance[0]-a[0])*(b[0]-a[0])+(r.balance[2]-a[2])*(b[2]-a[2]))/(width*width);
  }
  return result;
}
