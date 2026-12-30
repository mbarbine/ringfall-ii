// src/cloth-contact.js
import {sweepPair,sweepShell} from './cloth-sweep.js';
import {shellContacts} from './cloth-shell.js';
import {foldConstraints} from './cloth-folds.js';
import {DynamicDrawUsage,Float32BufferAttribute,Matrix4,Vector3} from 'three';

// Bind once. Each pose starts with the drape just computed by ringwear.js.
// Skinning after the IK pass gives both garments a common metre scale.
export function bindClothContact(pattern,cloth,body,bones){
  const {geometry:g,h,sourceIndex,inside}=pattern;
  const {position,skinIndex,skinWeight,clothPattern:cut,limbWeight:limb}=g.attributes;
  const count=position.count;
  const lastCloth=new Float32BufferAttribute(new Float32Array(count*3),3).setUsage(DynamicDrawUsage);
  g.setAttribute("frLastCloth",lastCloth);
  const rest=position.array.slice(),world=new Float32Array(rest.length),start=world.slice();
  const weights=skinWeight.array.slice(),indices=skinIndex.array.slice();
  const joints=cloth.skeleton.bones,matrices=joints.map(()=>new Matrix4());
  const pelvis=joints.indexOf(bones.pelvis),local=new Matrix4(),point=new Vector3();
  let fitted=false;
  const basis=new Float32Array(count*9),section=new Uint8Array(count);
  const flex=g.morphAttributes.position[0].array;
  const anchors=[];
  const under=new Float32BufferAttribute(new Float32Array(body.geometry.attributes.position.count*3),3);
  body.geometry.setAttribute('kitCompression',under.setUsage(DynamicDrawUsage));
  // Torso, left/right sleeve, seat, left/right leg. Keep the shirt and
  // waistband on separate supports so lifting the arms can raise the hem.
  const groups=Array.from({length:6},()=>[]);
  const inverse=body.matrixWorld.clone().invert();
  const center=new Vector3();
  function site(group,name,x,y,z,r){
    const bone=bones[name],point=new Vector3(x,y,z).multiplyScalar(h).applyMatrix4(body.matrixWorld);
    const anchor={bone,local:bone.worldToLocal(point),point:new Vector3(),radius:r*h,group};
    groups[group].push(anchor);anchors.push(anchor);
  }
  const at=name=>bones[name].getWorldPosition(center).applyMatrix4(inverse).divideScalar(h);
  const shoulder=at('rightUpperArm').clone(),hip=at('rightThigh').clone();
  for(const s of [-1,1]){
    for(const t of [.18,.56]){
      const end=at('rightForearm').clone().lerp(shoulder,1-t);
      site(s<0?1:2,s<0?'leftUpperArm':'rightUpperArm',s*end.x,end.y,end.z,.044);
    }
    for(const t of [.13,.39,.66]){
      const end=at('rightShin').clone().lerp(hip,1-t);
      site(s<0?4:5,s<0?'leftThigh':'rightThigh',s*end.x,end.y,end.z,.055);
    }
    site(0,'chest',s*.039,shoulder.y-.048,.017,.076);
    site(0,'abdomen',s*.028,.657,.009,.074);
    site(0,'pelvis',s*.032,.59,.009,.072);
    site(3,'pelvis',s*.036,.551,.005,.078);
  }
  for(let i=0;i<count;i++){
    const side=cut.getX(i)<0?1:2;
    const upper=cut.getW(i)>0;
    const weight=upper?limb.getX(i):limb.getZ(i);
    section[i]=(upper?0:3)+(weight>.5?side:0);
  }

  const graph=connect(g,inside,h);
  // A seam can have more than two UV copies. Compare against each
  // earlier exterior copy, since a wider fitted offset on the first
  // vertex should not leave a crack between two later, coincident ones.
  const twins=[],previous=new Map();
  for(let i=0;i<count;i++){
    if(inside[i])continue;
    const key=graph.rep[i];
    if(!previous.has(key))previous.set(key,[]);
    const copies=previous.get(key);
    for(const j of copies){
      const a=3*i,b=3*j;
      if(flex[a]===flex[b]&&flex[a+1]===flex[b+1]&&flex[a+2]===flex[b+2])twins.push(a,b);
    }
    copies.push(i);
  }
  const against=groups.map((_,s)=>anchors.filter(a=>a.group!==s&&(s>=3?a.group>=3:a.group!==3)));
  // A support query compares |v-a|²-r². Drop the common |v|² and
  // pack the four plane coefficients once per pose, not once per vertex.
  const banks=[...groups,...against,anchors];
  for(const bank of banks)bank.planes=new Float64Array(4*bank.length);
  const mesh={frame:bones.pelvis.matrixWorld,graph,against,anchors,groups,world,section,count,start,inside,rest,h,
    prepare,inherit,commit,clear,refit,bounds:new Float32Array(6)};
  mesh.folds=foldConstraints(mesh,g);
  function refit(passes,support,freeBand,restart){
    // A deep crease can survive every relaxation of the compressed seed.
    if(restart){
      // Alternate smoothing and renewed limb support instead of allowing
      // one long smoothing pass to draw the waistband through a raised knee.
      world.set(start);
      for(let i=0;i<5;i++){
        relax(mesh,passes,true);
        project(mesh);
      }
      passes=9;
    }
    if(support){
      relax(mesh,passes-4,freeBand);
      project(mesh);
      relax(mesh,4,freeBand);
    }else relax(mesh,passes);
    if(restart&&mesh.opponents)separateOutfits(mesh,mesh.opponents);
    inherit();
  }
  function prepare(){
    const bounds=mesh.bounds;
    bounds.fill(Infinity,0,3);bounds.fill(-Infinity,3);
    for(let i=0;i<joints.length;i++){
      const m=matrices[i];
      m.multiplyMatrices(joints[i].matrixWorld,cloth.skeleton.boneInverses[i]).multiply(cloth.bindMatrix);
    }
    const scale=body.matrixWorld.getMaxScaleOnAxis();
    for(const a of anchors){
      a.point.copy(a.local).applyMatrix4(a.bone.matrixWorld);
      a.r2=(a.radius*scale)**2;
    }
    for(const bank of banks){
      const c=bank.planes;
      for(let i=0;i<bank.length;i++){
        const {point:{x,y,z},r2}=bank[i],j=4*i;
        c[j]=x;c[j+1]=y;c[j+2]=z;c[j+3]=.5*(x*x+y*y+z*z-r2);
      }
    }
    const weight=cloth.morphTargetInfluences[0],p=position.array;
    for(let i=0;i<count;i++){
      const j=i*3,o=i*9;
      let a=0,b=0,c=0,d=0,e=0,f=0,k=0,l=0,m=0,X=0,Y=0,Z=0;
      for(let q=i*4;q<i*4+4;q++){
        const w=weights[q];if(!w)continue;
        const v=matrices[indices[q]].elements;
        a+=w*v[0];b+=w*v[4];c+=w*v[8];X+=w*v[12];
        d+=w*v[1];e+=w*v[5];f+=w*v[9];Y+=w*v[13];
        k+=w*v[2];l+=w*v[6];m+=w*v[10];Z+=w*v[14];
      }
      basis[o]=a;basis[o+1]=b;basis[o+2]=c;
      basis[o+3]=d;basis[o+4]=e;basis[o+5]=f;
      basis[o+6]=k;basis[o+7]=l;basis[o+8]=m;
      const x=p[j]+weight*flex[j],y=p[j+1]+weight*flex[j+1],z=p[j+2]+weight*flex[j+2];
      world[j]=a*x+b*y+c*z+X;world[j+1]=d*x+e*y+f*z+Y;world[j+2]=k*x+l*y+m*z+Z;
      for(let n=0;n<3;n++){
        bounds[n]=Math.min(bounds[n],world[j+n]);
        bounds[n+3]=Math.max(bounds[n+3],world[j+n]);
      }
    }
    start.set(world);
  }
  function clear(){
    under.array.fill(0);under.needsUpdate=true;
  }
  function inherit(){
    for(const i of graph.facing){
      const a=i*3,b=graph.rep[i]*3;
      for(let k=0;k<3;k++)world[a+k]=start[a+k]+world[b+k]-start[b+k];
    }
  }
  // A blended skin matrix can lose a whole axis as the shoulder twists.
  // Keep the original four weights for fitting. Stream the finished surface
  // through one rigid frame so even a singular joint preserves the solution.
  // Update the existing attributes only when switching playback policies.
  function setFrame(usePelvis){
    if(usePelvis===fitted)return;
    fitted=usePelvis;
    if(fitted){
      skinIndex.array.fill(pelvis);skinWeight.array.fill(0);
      for(let i=0;i<count;i++)skinWeight.array[i*4]=1;
    }else{
      skinIndex.array.set(indices);skinWeight.array.set(weights);
    }
    skinIndex.needsUpdate=skinWeight.needsUpdate=true;
  }
  function commit(full=false){
    if(full){lastCloth.array.set(mesh.sweep?.prior!=null?mesh.sweep.from:world);lastCloth.needsUpdate=true;}
    const p=position.array;
    clear();
    setFrame(full&&pelvis>=0);
    const transform=inverse.copy(body.matrixWorld).invert().elements;
    if(fitted)local.copy(matrices[pelvis]).invert();
    const weight=cloth.morphTargetInfluences[0];
    for(let i=0;i<count;i++){
      const j=i*3,o=i*9;
      const x=world[j]-start[j],y=world[j+1]-start[j+1],z=world[j+2]-start[j+2];
      let limit=1;
      if(fitted){
        limit=Math.min(1,.179/Math.sqrt(x*x+y*y+z*z));
        if(limit<1){
          world[j]=start[j]+limit*x;world[j+1]=start[j+1]+limit*y;world[j+2]=start[j+2]+limit*z;
        }
        point.fromArray(world,j).applyMatrix4(local);
        p[j]=point.x-weight*flex[j];p[j+1]=point.y-weight*flex[j+1];p[j+2]=point.z-weight*flex[j+2];
      }else{
        if(x===0&&y===0&&z===0)continue;
        const a=basis[o],b=basis[o+1],c=basis[o+2];
        const d=basis[o+3],e=basis[o+4],f=basis[o+5];
        const k=basis[o+6],l=basis[o+7],m=basis[o+8];
        const det=a*(e*m-f*l)+b*(f*k-d*m)+c*(d*l-e*k);
        if(Math.abs(det)<1e-5)continue;
        const u=((e*m-f*l)*x+(c*l-b*m)*y+(b*f-c*e)*z)/det;
        const v=((f*k-d*m)*x+(a*m-c*k)*y+(c*d-a*f)*z)/det;
        const w=((d*l-e*k)*x+(b*k-a*l)*y+(a*e-b*d)*z)/det;
        limit=Math.min(1,.07*h/Math.sqrt(u*u+v*v+w*w));
        p[j]+=u*limit;p[j+1]+=v*limit;p[j+2]+=w*limit;
      }
      // Match the covered skin after skinning, also in a non-singular frame.
      if(sourceIndex[i]>=0)under.setXYZ(sourceIndex[i],
        (transform[0]*x+transform[4]*y+transform[8]*z)*limit,
        (transform[1]*x+transform[5]*y+transform[9]*z)*limit,
        (transform[2]*x+transform[6]*y+transform[10]*z)*limit);
    }
    if(fitted)for(let i=0;i<twins.length;i+=2){
      const k=twins[i],j=twins[i+1];
      if((p[k]-p[j])**2+(p[k+1]-p[j+1])**2+(p[k+2]-p[j+2])**2<.00005**2){
        world[k]=world[j];world[k+1]=world[j+1];world[k+2]=world[j+2];
        p[k]=p[j];p[k+1]=p[j+1];p[k+2]=p[j+2];
      }
    }
  }
  return mesh;
}

// A folded return and duplicate UV vertices inherit the outer displacement.
// Only the exterior triangles provide smoothing neighbours.
function connect(g,inside,h){
  const cut=g.attributes.clothPattern;
  const joins=Array.from({length:cut.count},()=>new Set());
  const rep=new Uint16Array(cut.count),weld=new Map(),facing=[];
  const blend=new Float32Array(cut.count);
  for(let i=0;i<cut.count;i++){
    const upper=cut.getW(i)>0,x=cut.getX(i)/h,y=cut.getY(i)/h;
    const key=[upper,Math.round(x*1e5),Math.round(y*1e5),Math.round(cut.getZ(i)/h*1e5)].join('/');
    if(!weld.has(key))weld.set(key,i);
    rep[i]=weld.get(key);
    if(rep[i]!==i)facing.push(i);
    const seam=Math.min(1,Math.abs(cut.getW(i))/.011);
    const fold=upper?Math.min(1,Math.max(0,(Math.abs(x)-.065)/.03)):
      Math.max(0,Math.min(1,(y-.38)*12));
    // Free cuffs can round over the shoulder. Keep hems and leg openings crisp.
    blend[i]=(.11+.67*fold)*(upper&&y>.63?1:.13+.87*seam);
  }
  const idx=g.index.array;
  for(let t=0;t<idx.length;t+=3){
    if(inside[idx[t]]||inside[idx[t+1]]||inside[idx[t+2]])continue;
    for(let j=0;j<3;j++){
      const a=rep[idx[t+j]],b=rep[idx[t+(j+1)%3]];
      joins[a].add(b);joins[b].add(a);
    }
  }
  const row=new Uint32Array(joins.length+1),list=[],active=[];
  for(let i=0;i<joins.length;i++){
    if(joins[i].size)active.push(i);
    for(const b of joins[i])list.push(3*b);
    row[i+1]=list.length;
  }
  return {row,active:Uint16Array.from(active),list:Uint16Array.from(list),blend,rep,facing,tmp:new Float32Array(3*cut.count)};
}

// Jacobi passes spread compression across the welded fabric. Every vertex
// samples the same buffer, independent of the order of the mesh indices.
function relax(m,passes,freeBand=false){
  const {row,list,active,blend,tmp}=m.graph;
  // Welded neighbours are all active. Ping-pong the two scratch buffers
  // and leave seam copies to commit(), which follows the exterior vertex.
  for(let pass=0;pass<passes;pass++){
    const src=pass%2?tmp:m.world,p=pass%2?m.world:tmp;
    for(let k=0;k<active.length;k++){
      const i=active[k],begin=row[i],end=row[i+1],n=end-begin;
      let x=0,y=0,z=0;
      // Most panel interiors have six neighbours. Keep each addition in
      // its original order, including the initial +0 for signed zeros.
      if(n===6){
        const b=list[begin],c=list[begin+1],d=list[begin+2];
        const e=list[begin+3],f=list[begin+4],g=list[begin+5];
        x=0+src[b]+src[c]+src[d]+src[e]+src[f]+src[g];
        y=0+src[b+1]+src[c+1]+src[d+1]+src[e+1]+src[f+1]+src[g+1];
        z=0+src[b+2]+src[c+2]+src[d+2]+src[e+2]+src[f+2]+src[g+2];
      }else for(let j=begin;j<end;j++){
        const b=list[j];x+=src[b];y+=src[b+1];z+=src[b+2];
      }
      const a=3*i,w=freeBand?Math.max(.65,blend[i]):blend[i];
      p[a]=src[a]+w*(x/n-src[a]);
      p[a+1]=src[a+1]+w*(y/n-src[a+1]);
      p[a+2]=src[a+2]+w*(z/n-src[a+2]);
    }
  }
  if(passes%2)for(let k=0;k<active.length;k++){
    const a=3*active[k];
    m.world[a]=tmp[a];m.world[a+1]=tmp[a+1];m.world[a+2]=tmp[a+2];
  }
}

function closest(group,x,y,z){
  let winner=0,score=-Infinity,i=0;
  const c=group.planes;
  // The paired plane evaluations are independent. Resolve in bank order
  // to keep the earlier support when two scores are exactly equal.
  for(;i+7<c.length;i+=8){
    const a=c[i]*x+c[i+1]*y+c[i+2]*z-c[i+3];
    const b=c[i+4]*x+c[i+5]*y+c[i+6]*z-c[i+7];
    if(a>score){score=a;winner=i;}
    if(b>score){score=b;winner=i+4;}
  }
  if(i<c.length&&c[i]*x+c[i+1]*y+c[i+2]*z-c[i+3]>score)winner=i;
  return group[winner>>2];
}

// A vertex can be buried too deeply for a local triangle test after a seek.
// Project it back onto its side of the weighted bisector of the two nearest
// supports. The radii give a larger wrestler more space at the same distance.
function project(mesh,other,final=false){
  const {world:p,groups,section,count}=mesh;
  const box=other?.bounds;
  let displaced=false;
  for(let i=0;i<count;i++){
    if(mesh.graph.rep[i]!==i)continue;
    const j=i*3,s=section[i],x=p[j],y=p[j+1],z=p[j+2];
    if(box&&(x<box[0]-.08||x>box[3]+.08||y<box[1]-.08||y>box[4]+.08||z<box[2]-.08||z>box[5]+.08))continue;
    const a=closest(final?mesh.anchors:groups[s],x,y,z);
    const b=other?closest(other.anchors,x,y,z):closest(mesh.against[s],x,y,z);
    const dx=a.point.x-b.point.x,dy=a.point.y-b.point.y,dz=a.point.z-b.point.z;
    const d2=dx*dx+dy*dy+dz*dz;
    if(d2<.00004)continue;
    const penetration=((a.point.x-x)*dx+(a.point.y-y)*dy+(a.point.z-z)*dz-.5*(d2+a.r2-b.r2));
    const slack=final ? .032 : other ? .008 : s<3 ? .012 : .004;
    if(penetration<0&&penetration*penetration>slack*slack*d2)continue;
    const d=Math.sqrt(d2);
    const depth=penetration/d+slack;
    if(depth<=0)continue;
    const amount=Math.min(depth,other ? .11 : .081)/d;
    p[j]+=dx*amount;p[j+1]+=dy*amount;p[j+2]+=dz*amount;
    displaced=true;
  }
  return displaced;
}

function overlaps(a,b){
  for(let k=0;k<3;k++)if(a[k]>b[k+3]+.03||b[k]>a[k+3]+.03)return false;
  return true;
}
function partners(m,actors,final=false){
  let displaced=false;
  for(const actor of actors){
    const other=actor.ringwear?.contact;
    if(other&&other!==m&&overlaps(m.bounds,other.bounds)&&project(m,other,final))displaced=true;
  }
  return displaced;
}

// A newly visible pair has no swept history. Separate those poses too,
// including after a deep local refit that restored the uncompressed drape.
function separateOutfits(m,actors){
  for(let pass=0;pass<3;pass++){
    if(!partners(m,actors,true))return;
    relax(m,1);
  }
  partners(m,actors,true);
}

// Both fits must be available before either outfit is converted back to
// bind space. Union the two endpoint bounds so fast passes are eligible
// even if the wrestlers have already separated at the sampled pose.
function between(actors){
  for(const actor of actors){
    const m=actor.ringwear?.contact;
    if(!m?.sweep?.tree)continue;
    m.pairContacts=0;
    const {from,prior}=m.sweep;
    if(prior==null)continue;
    const box=m.interval??=new Float32Array(6);
    box.fill(Infinity,0,3);box.fill(-Infinity,3);
    for(let i=0;i<m.world.length;i+=3)for(let k=0;k<3;k++){
      box[k]=Math.min(box[k],m.world[i+k],from[i+k]);
      box[k+3]=Math.max(box[k+3],m.world[i+k],from[i+k]);
    }
  }
  for(let i=0;i<actors.length;i++){
    const a=actors[i].ringwear?.contact;
    if(a?.sweep?.prior==null)continue;
    for(let j=i+1;j<actors.length;j++){
      const b=actors[j].ringwear?.contact;
      if(a.sweep.prior!==b?.sweep?.prior||!overlaps(a.interval,b.interval))continue;
      const pairs=a.sweep.pairs??=new WeakMap();
      if(!pairs.has(b.sweep))pairs.set(b.sweep,sweepPair(a,b));
      const hits=pairs.get(b.sweep)();
      a.pairContacts+=hits;b.pairContacts+=hits;
    }
  }
  for(const actor of actors){
    const m=actor.ringwear?.contact;
    if(!m?.pairContacts)continue;
    relax(m,3);
    project(m);
    partners(m,actors);
    relax(m,2);
    // All outfit sections must agree on the final side of the contact.
    // At a shoulder or waistband the nearest support may have changed.
    separateOutfits(m,actors);
    m.inherit();
    m.selfContacts+=m.shell(40,m.refit);
  }
}

export function resolveClothContact(actors,full=false,tick=null){
  for(const actor of actors){
    const m=actor.ringwear?.contact;
    if(!m)continue;
    actor.root.updateWorldMatrix(true,true);
    m.prepare();
    project(m);
  }
  for(const actor of actors){
    const garment=actor.ringwear,m=garment?.contact;
    if(!m)continue;
    const free=m.relaxed && !actors.some(a=>{
      const other=a.ringwear?.contact;
      return other && other!==m && overlaps(m.bounds,other.bounds);
    });
    // Use the same relaxation in both new rigs. Cutting it short can leave
    // a folded sleeve after a fighter returns to a separated ready stance.
    const passes=actor.lightRig&&!full?(free?1:2):5;
    relax(m,passes);
    project(m);
    const compressed=partners(m,actors);
    m.opponents=full&&compressed?actors:null;
    // Unmarked cards keep the original performance shortcut.
    if((full||!actor.lightRig) && !free)m.folds();
    relax(m,passes);
    // Smoothing can pull a compressed surface back across the other fighter.
    if(compressed&&partners(m,actors))relax(m,1);
    if(full&&compressed)separateOutfits(m,actors);
    m.inherit();
    if(full&&(!free||Number.isFinite(tick))){
      m.shell??=shellContacts(m,garment.cloth.geometry);
      m.selfContacts=m.shell(40,m.refit);
    }else m.selfContacts=0;
    if(Number.isFinite(tick)){
      m.sweep??=sweepShell(m,garment.cloth.geometry);
      m.sweeps=m.sweep(tick,free,()=>{
        m.inherit();
        m.shell??=shellContacts(m,garment.cloth.geometry);
        m.selfContacts+=m.shell(40,m.refit);
      });
    }else{m.sweep=null;m.sweeps=0;m.pairContacts=0;}
  }
  if(full&&Number.isFinite(tick))between(actors);
  for(const actor of actors){
    const garment=actor.ringwear,m=garment?.contact;
    if(!m)continue;
    m.opponents=null;
    m.commit(full);
    if(m.sweep?.last)m.sweep.last.set(m.world);
    garment.finish();
  }
}
