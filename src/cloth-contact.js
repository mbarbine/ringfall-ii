// src/cloth-contact.js
import {sweepShell} from './cloth-sweep.js';
import {shellContacts} from './cloth-shell.js';
import {foldConstraints} from './cloth-folds.js';
import {DynamicDrawUsage,Float32BufferAttribute,Matrix4,Vector3} from 'three';

// Bind once. Each pose starts with the drape just computed by ringwear.js.
// Skinning after the IK pass gives both garments a common metre scale.
export function bindClothContact(pattern,cloth,body,bones){
  const {geometry:g,h,sourceIndex,inside}=pattern;
  const {position,skinIndex,skinWeight,clothPattern:cut,limbWeight:limb}=g.attributes;
  const count=position.count;
  const rest=position.array.slice(),world=new Float32Array(rest.length),start=world.slice();
  const joints=cloth.skeleton.bones,matrices=joints.map(()=>new Matrix4());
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
  // Some UV splits have exactly the same skin basis and rest position.
  // Snap sub-micron roundoff in bind space only for those copies.
  const same=(array,n,i,j)=>{
    for(let k=0;k<n;k++)if(array[n*i+k]!==array[n*j+k])return false;
    return true;
  };
  const twins=graph.facing.filter(i=>{
    const j=graph.rep[i];
    return !inside[i]&&same(rest,3,i,j)&&same(flex,3,i,j)&&
      same(skinIndex.array,4,i,j)&&same(skinWeight.array,4,i,j);
  });
  const against=groups.map((_,s)=>anchors.filter(a=>a.group!==s&&(s>=3?a.group>=3:a.group!==3)));
  // A support query compares |v-a|²-r². Drop the common |v|² and
  // pack the four plane coefficients once per pose, not once per vertex.
  const banks=[...groups,...against,anchors];
  for(const bank of banks)bank.planes=new Float64Array(4*bank.length);
  const mesh={frame:bones.pelvis.matrixWorld,graph,against,anchors,groups,world,section,count,start,inside,rest,h,
    prepare,inherit,commit,clear,bounds:new Float32Array(6)};
  mesh.folds=foldConstraints(mesh,g);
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
        const w=skinWeight.array[q];if(!w)continue;
        const v=matrices[skinIndex.array[q]].elements;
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
  // Invert the linear skin blend only for displaced vertices.
  function commit(full=false){
    const p=position.array;
    clear();
    for(let i=0;i<count;i++){
      const j=i*3,o=i*9;
      const x=world[j]-start[j],y=world[j+1]-start[j+1],z=world[j+2]-start[j+2];
      if(x===0&&y===0&&z===0)continue;
      const a=basis[o],b=basis[o+1],c=basis[o+2];
      const d=basis[o+3],e=basis[o+4],f=basis[o+5];
      const k=basis[o+6],l=basis[o+7],m=basis[o+8];
      const det=a*(e*m-f*l)+b*(f*k-d*m)+c*(d*l-e*k);
      if(Math.abs(det)<1e-5)continue;
      const u=((e*m-f*l)*x+(c*l-b*m)*y+(b*f-c*e)*z)/det;
      const v=((f*k-d*m)*x+(a*m-c*k)*y+(c*d-a*f)*z)/det;
      const w=((d*l-e*k)*x+(b*k-a*l)*y+(a*e-b*d)*z)/det;
      // Leave room for the shell to follow a folded hip. Clamping it to
      // the old panel limit can undo the last few millimetres of clearance.
      const limit=Math.min(1,(full?.085:.07)*h/Math.sqrt(u*u+v*v+w*w));
      p[j]+=u*limit;p[j+1]+=v*limit;p[j+2]+=w*limit;
      if(sourceIndex[i]>=0)under.setXYZ(sourceIndex[i],u*limit,v*limit,w*limit);
    }
    if(full)for(const i of twins){
      const j=3*graph.rep[i],k=3*i;
      if((p[k]-p[j])**2+(p[k+1]-p[j+1])**2+(p[k+2]-p[j+2])**2<1e-12){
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
function relax(m,passes){
  const {row,list,active,blend,tmp}=m.graph;
  // Welded neighbours are all active. Ping-pong the two scratch buffers
  // and leave seam copies to commit(), which follows the exterior vertex.
  for(let pass=0;pass<passes;pass++){
    const src=pass%2?tmp:m.world,p=pass%2?m.world:tmp;
    for(let k=0;k<active.length;k++){
      const i=active[k],end=row[i+1],n=end-row[i];
      let x=0,y=0,z=0;
      for(let j=row[i];j<end;j++){
        const b=list[j];x+=src[b];y+=src[b+1];z+=src[b+2];
      }
      const a=3*i,w=blend[i];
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
  let winner=0,score=-Infinity;
  const c=group.planes;
  for(let i=0;i<c.length;i+=4){
    const value=c[i]*x+c[i+1]*y+c[i+2]*z-c[i+3];
    if(value>score){score=value;winner=i;}
  }
  return group[winner>>2];
}

// A vertex can be buried too deeply for a local triangle test after a seek.
// Project it back onto its side of the weighted bisector of the two nearest
// supports. The radii give a larger wrestler more space at the same distance.
function project(mesh,other){
  const {world:p,groups,section,count}=mesh;
  const box=other?.bounds;
  let displaced=false;
  for(let i=0;i<count;i++){
    if(mesh.graph.rep[i]!==i)continue;
    const j=i*3,s=section[i],x=p[j],y=p[j+1],z=p[j+2];
    if(box&&(x<box[0]-.08||x>box[3]+.08||y<box[1]-.08||y>box[4]+.08||z<box[2]-.08||z>box[5]+.08))continue;
    const a=closest(groups[s],x,y,z);
    const b=other?closest(other.anchors,x,y,z):closest(mesh.against[s],x,y,z);
    const dx=a.point.x-b.point.x,dy=a.point.y-b.point.y,dz=a.point.z-b.point.z;
    const d2=dx*dx+dy*dy+dz*dz;
    if(d2<.00004)continue;
    const penetration=((a.point.x-x)*dx+(a.point.y-y)*dy+(a.point.z-z)*dz-.5*(d2+a.r2-b.r2));
    const slack=other ? .008 : s<3 ? .012 : .004;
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
function partners(m,actors){
  let displaced=false;
  for(const actor of actors){
    const other=actor.ringwear?.contact;
    if(other&&other!==m&&overlaps(m.bounds,other.bounds)&&project(m,other))displaced=true;
  }
  return displaced;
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
    // Unmarked cards keep the original performance shortcut.
    if((full||!actor.lightRig) && !free)m.folds();
    relax(m,passes);
    // Smoothing can pull a compressed surface back across the other fighter.
    if(compressed&&partners(m,actors))relax(m,1);
    m.inherit();
    if(full&&(!free||Number.isFinite(tick))){
      m.shell??=shellContacts(m,garment.cloth.geometry);
      m.selfContacts=m.shell(40,passes=>{relax(m,passes);m.inherit();});
    }else m.selfContacts=0;
    if(Number.isFinite(tick)){
      m.sweep??=sweepShell(m,garment.cloth.geometry);
      m.sweeps=m.sweep(tick,free,()=>{
        m.inherit();
        m.shell??=shellContacts(m,garment.cloth.geometry);
        m.selfContacts+=m.shell(40,passes=>{relax(m,passes);m.inherit();});
      });
    }else{m.sweep=null;m.sweeps=0;}
    m.commit(full);
    garment.finish();
  }
}
