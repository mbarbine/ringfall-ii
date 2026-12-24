// src/ringwear.js
import {DynamicDrawUsage,Float32BufferAttribute,Matrix4,Quaternion,SkinnedMesh,Vector3} from 'three';
import {bindClothContact} from './cloth-contact.js';
import {cutFor,cutPattern} from './ringwear-pattern.js';
import {ringwearMaterial} from './ringwear-material.js';

const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const bell=x=>Math.max(0,1-x*x)**2;

// Four shoulder-to-hip lines measure actual cloth extension after the
// partner, IK and floor solvers. Each line has its own relaxed length.
function tensionLine(mesh,bones,x,z,y,h){
  const point=new Vector3(x,y,z).multiplyScalar(h).applyMatrix4(mesh.matrixWorld);
  const waist=new Vector3(x*.91,.546,z*.89).multiplyScalar(h).applyMatrix4(mesh.matrixWorld);
  const length=point.distanceTo(waist);
  const top=bones.chest.worldToLocal(point),bottom=bones.pelvis.worldToLocal(waist);
  const a=new Vector3(),b=new Vector3();
  return ()=>{
    a.copy(top).applyMatrix4(bones.chest.matrixWorld);
    b.copy(bottom).applyMatrix4(bones.pelvis.matrixWorld);
    return clamp((a.distanceTo(b)/length-1)*4.2,-1,1);
  };
}

// Area-weighted normals for the indexed moving panels. Work directly on
// reusable packed arrays. The source rig and its normals stay immutable.
function surfaceNormals(g){
  const {normal,position}=g.attributes;
  const n=normal.array,p=position.array,index=g.index.array;
  n.fill(0);
  for(let i=0;i<index.length;i+=3){
    const a=index[i]*3,b=index[i+1]*3,c=index[i+2]*3;
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
    const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
    const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
    n[a]+=nx;n[a+1]+=ny;n[a+2]+=nz;
    n[b]+=nx;n[b+1]+=ny;n[b+2]+=nz;
    n[c]+=nx;n[c+1]+=ny;n[c+2]+=nz;
  }
  for(let i=0;i<n.length;i+=3){
    const inv=1/(Math.sqrt(n[i]**2+n[i+1]**2+n[i+2]**2)||1);
    n[i]*=inv;n[i+1]*=inv;n[i+2]*=inv;
  }
  normal.needsUpdate=true;
}

// Measure once on the fitted mesh. Smooth the silhouette across indentations
// such as the navel, keeping the original material coordinates for the print.
function prepare(pattern){
  const {geometry:g,h,inside,shoulder,axis,waist}=pattern;
  const {clothPattern:p,limbWeight:limb}=g.attributes;
  const fields=new Float32Array(p.count*13);
  // Keep the fitted cut's constants at JavaScript precision. Rounding these
  // coordinates to Float32 before draping would change the final surface.
  const fixed=new Float64Array(p.count*6),upperPanel=new Uint8Array(p.count);
  const pos=g.attributes.position;
  const relaxed=pos.array.slice(),next=relaxed.slice(),count=new Uint16Array(p.count);
  const indices=g.index.array;
  for(let pass=0;pass<4;pass++){
    next.fill(0);count.fill(0);
    for(let j=0;j<indices.length;j+=3)for(let k=0;k<3;k++){
      const a=indices[j+k],b=indices[j+(k+1)%3],c=indices[j+(k+2)%3];
      for(let d=0;d<3;d++)next[a*3+d]+=relaxed[b*3+d]+relaxed[c*3+d];
      count[a]+=2;
    }
    for(let i=0;i<p.count;i++)if(count[i])for(let k=i*3;k<i*3+3;k++)
      relaxed[k]+=.62*(next[k]/count[i]-relaxed[k]);
  }
  // Fit the front panel to the chest and abdomen on either side of
  // the centre line. Small anatomical dents cannot pull fabric inward.
  const profile=new Float32Array(100);
  for(let i=0;i<p.count;i++){
    const x=Math.abs(p.getX(i))/h,y=p.getY(i)/h,z=p.getZ(i)/h;
    if(x<.012||x>.041||z<.03||y<.5||y>.8)continue;
    for(let row=Math.floor(y*100)-4;row<=y*100+4;row++)
      profile[row]=Math.max(profile[row],z-10*(y-row*.01)**2);
  }
  for(let i=0;i<p.count;i++){
    const j=i*13,x=p.getX(i)/h,y=p.getY(i)/h,z=p.getZ(i)/h;
    const upper=p.getW(i)>0,sleeve=upper?smooth(.21,.86,limb.getX(i)):0;
    const side=x<0?-1:1;
    const leg=upper?0:smooth(.34,.88,limb.getZ(i));
    const reach=(-Math.abs(x)-shoulder.x)*axis.x+(y-shoulder.y)*axis.y+(z-shoulder.z)*axis.z;
    const dx=x+side*sleeve*(shoulder.x+reach*axis.x)-leg*side*(.063+.084*(.51-y));
    const dy=sleeve*(y-shoulder.y-reach*axis.y);
    const dz=z-(upper?.021:.008)+sleeve*(.021-shoulder.z-reach*axis.z);
    const scale=1/Math.max(.012,Math.hypot(dx,dy,dz));
    fields[j+10]=dy*scale;
    fields[j]=dx*scale;fields[j+1]=dz*scale;
    fields[j+2]=smooth(-.08,.08,x);fields[j+3]=smooth(-.04,.072,z);
    fields[j+4]=sleeve;fields[j+5]=1-.46*fields[j+3]*bell(x/.047);
    fields[j+6]=upper?smooth(.008,.20,.78-y)*(1-sleeve):0;
    fields[j+7]=upper?bell((y-waist-.042)/.146)*(1-sleeve):bell((y-.502)/.122);
    const bridge=((relaxed[i*3]/h-x)*dx+(relaxed[i*3+2]/h-z)*dz)*scale;
    fields[j+8]=clamp(bridge*1.35,0,.011)*(upper?1:.24);
    if(upper&&Math.abs(x)<.033&&z>.034&&y>.54&&y<.755){
      const r=Math.floor(y*100),span=profile[r]+(profile[r+1]-profile[r])*(100*y-r);
      const mix=(1-smooth(.003,.033,Math.abs(x)))*smooth(.54,.59,y)*(1-smooth(.69,.755,y));
      fields[j+8]+=mix*(clamp(span+.0015-z,0,.014)-fields[j+8]);
    }
    fields[j+9]=inside[i]?0:1;
    fields[j+11]=y+.26*Math.hypot(x,.023)+.074*x+.012*Math.sin(x*32+z*19);
    fields[j+12]=1-smooth(.0001,.005,Math.abs(p.getW(i)));
    const k=i*6;
    fixed[k]=x;fixed[k+1]=y;fixed[k+2]=z;upperPanel[i]=upper;
    fixed[k+3]=.38+.88*fields[j+6]+.19*fields[j+4];
    fixed[k+4]=fields[j+7]+.37*fields[j+4];
    fixed[k+5]=upper&&y<.62?(1-smooth(.575,.62,y))*.012:0;
  }
  return {fields,fixed,upperPanel};
}

export function fitRingwear(surface,bones,id,design){
  if(!surface?.mesh?.isSkinnedMesh)return null;
  const body=surface.mesh,cut=cutFor(id,design);
  const pattern=cutPattern(body,bones,cut);
  if(!pattern)return null;
  const {geometry:g,h,shoulder}=pattern;
  const {fields,fixed,upperPanel}=prepare(pattern);
  const load=new Float32BufferAttribute(new Float32Array(fields.length/13*3),3);
  g.setAttribute('clothLoad',load.setUsage(DynamicDrawUsage));
  g.setAttribute('normal',new Float32BufferAttribute(new Float32Array(load.array.length),3).setUsage(DynamicDrawUsage));
  const material=ringwearMaterial(body.material);
  const cloth=new SkinnedMesh(g,material);
  cloth.name='FRWF fitted ringwear';
  cloth.position.copy(body.position);cloth.quaternion.copy(body.quaternion);cloth.scale.copy(body.scale);
  cloth.bindMode=body.bindMode;cloth.bind(body.skeleton,body.bindMatrix);
  cloth.frustumCulled=false;
  cloth.raycast=()=>{};
  cloth.castShadow=cloth.receiveShadow=true;
  cloth.visible=false;
  body.parent.add(cloth);
  const contact=bindClothContact(pattern,cloth,body,bones);
  const lines=[];
  for(const z of [-.049,.079])for(const x of [-.081,.081])
    lines.push(tensionLine(body,bones,x,z,shoulder.y-.03,h));
  const {position,clothPattern:p}=g.attributes;
  position.setUsage(DynamicDrawUsage);
  const down=new Vector3(),rotation=new Quaternion(),delta=new Vector3();
  const stance=(parent,end,reference)=>{
    reference.getWorldQuaternion(rotation).invert();
    return end.getWorldPosition(delta).sub(parent.getWorldPosition(down))
      .normalize().applyQuaternion(rotation).y;
  };
  const relative=new Matrix4();
  const bind=body.matrixWorld.clone().invert().multiply(bones.abdomen.matrixWorld);
  const palmL=new Vector3(),palmR=new Vector3(),chest=new Vector3();
  function update(f,tick,reduced,light,partner,defer=false){
    cloth.visible=true;
    cloth.morphTargetInfluences[0]=body.morphTargetInfluences?.[0]??0;
    const left=clamp((stance(bones.leftUpperArm,bones.leftForearm,bones.chest)+.69)*.62);
    const right=clamp((stance(bones.rightUpperArm,bones.rightForearm,bones.chest)+.69)*.62);
    const hipL=clamp(1+stance(bones.leftThigh,bones.leftShin,bones.pelvis));
    const hipR=clamp(1+stance(bones.rightThigh,bones.rightShin,bones.pelvis));
    const bl=lines[0](),br=lines[1](),fl=lines[2](),fr=lines[3]();
    bones.abdomen.getWorldQuaternion(rotation).invert();
    down.set(0,-1,0).applyQuaternion(rotation);
    const mat=f.mode==='down'||f.mode==='grounded'||f.mode==='covered'||f.mode==='pinned';
    // Approximate local support using the opponent's final hands and
    // chest in this garment's bind space, including rear and side holds.
    const touching=partner?.leftHand&&partner.rightHand&&partner.chest;
    if(touching){
      relative.copy(bones.abdomen.matrixWorld).invert().premultiply(bind);
      partner.leftHand.getWorldPosition(palmL).applyMatrix4(relative).divideScalar(h);
      partner.rightHand.getWorldPosition(palmR).applyMatrix4(relative).divideScalar(h);
      partner.chest.getWorldPosition(chest).applyMatrix4(relative).divideScalar(h);
    }
    const elapsed=tick-(f.reaction?.t??-Infinity);
    // A separated standing guard needs no compressed-fold search. Keep
    // the full solve through strikes, holds, falls and moving transitions.
    contact.relaxed=f.mode==="ready" && !touching && elapsed>=36 && f.age>=12 &&
      !f.guard && !f.launch && !f.wire && !f.salute && !f.exploring && f.speed<.3;
    const shock=elapsed>=0&&elapsed<36?Math.sin(elapsed*.38)*Math.exp(-elapsed*.09):0;
    const swing=reduced||light?0:.003*shock+.0016*clamp((f.speed??0)/4)*Math.sin((f.distance??0)*5);
    const ease=cut.ease*(1-.24*surface.wet.value);
    // Solve from this pose alone. No persistent velocity, frame count or
    // previous camera sample participates in a replay seek.
    for(let i=0;i<p.count;i++){
      const k=i*13,j=i*6,nx=fields[k],nz=fields[k+1],side=fields[k+2],front=fields[k+3];
      const free=fields[k+6],belt=fields[k+7];
      const x=fixed[j],y=fixed[j+1],z=fixed[j+2],upper=upperPanel[i];
      const lift=left+(right-left)*side,hip=hipL+(hipR-hipL)*side;
      const back=bl+(br-bl)*side,extension=back+(fl+(fr-fl)*side-back)*front;
      const stretch=upper?clamp(extension+.74*lift-.36*hip*belt*front,-1,1):hip*(1-2*front);
      const pressure=upper?clamp(.45-.46*stretch+.32*hip*front):hip;
      const gravity=nx*down.x+nz*down.z+fields[k+10]*down.y;
      let clasp=mat?Math.max(0,gravity):0;
      if(touching&&upper){
        delta.set(x,y,z);
        const palm=Math.min(delta.distanceToSquared(palmL),delta.distanceToSquared(palmR));
        const trunk=delta.distanceToSquared(chest);
        clasp=Math.max(clasp,1-smooth(.001,.0056,palm),1-smooth(.006,.020,trunk));
      }
      const edge=fields[k+12];
      // A suspended panel drifts toward gravity, except where the mat or
      // an opponent supports it. Ease is taken up before the fabric stretches.
      const slack=upper?ease*fixed[j+3]*(1-.44*stretch):.0016+.0011*cut.leg;
      const warp=fields[k+11]
        +lift*x*.14+extension*.014+hip*.021*front;
      const fold=Math.sin(warp*84+z*9)+.4*Math.sin(warp*131+x*19);
      const ridge=upper?(.002+.0048*pressure)*fixed[j+4]*fields[k+5]:(.001+.001*cut.leg)*(.26+pressure)*belt;
      const clearance=slack+fields[k+8]+ridge*fold+edge*(upper?.0018:.0007)
        +free*(gravity*.007+swing);
      let out=clamp(clearance,upper?.0024:.0014,upper?.029:.0055)*(1-.60*clasp);
      if(upper&&y<.62){
        // Stand the bottom binding clear of the waistband.
        out=Math.max(out,fixed[j+5]);
      }
      let rise=upper?free*(lift*.018+down.y*.006+hip*front*.007+swing):0;
      if(!fields[k+9]){out=-.0006;rise*=.86;}
      position.setXYZ(i,h*(x+nx*out),h*(y+rise+fields[k+10]*out),h*(z+nz*out));
      load.setXYZ(i,stretch,pressure,fields[k+9]?fold*(upper?fixed[j+4]:belt*.3):-4);
    }
    if(!defer)finish();
  }
  function finish(){
    position.needsUpdate=load.needsUpdate=true;
    surfaceNormals(g);
  }
  function dispose(){
    cloth.removeFromParent();g.dispose();material.dispose();
  }
  return {cloth,cut,update,contact,finish,dispose};
}
