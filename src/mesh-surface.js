// src/mesh-surface.js
// A trusted arena supplies local, Y-up triangles. Only small keys, points and
// normals cross the recording boundary. No render objects on the room clock.
import {platforms} from './stage-platforms.js';
import props from './climb-data.js';

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const mm=n=>Math.round(1000*n)/1000;
export function compileSurface({vertices,indices}){
  if(!vertices?.length||vertices.length%3||vertices.length>196608||
     vertices.some(n=>!Number.isFinite(n)||Math.abs(n)>128))throw RangeError('mesh vertices');
  const n=vertices.length/3,order=indices??Array.from({length:n},(_,i)=>i);
  if(!order.length||order.length%3||order.length>196608||
    order.some(i=>!Number.isInteger(i)||i<0||i>=n))throw RangeError('mesh indices');
  const points=[],weld=new Map(),rims=new Map(),faces=[],grid=new Map();
  for(let i=0;i<n;i++){
    const x=mm(vertices[3*i]),y=mm(vertices[3*i+1]),z=mm(vertices[3*i+2]),key=[x,y,z].join('/');
    if(!weld.has(key))weld.set(key,{x,y,z,id:i});
    points.push(weld.get(key));
  }
  let blocks=0;
  for(let k=0;k<order.length;k+=3){
    const a=points[order[k]],b=points[order[k+1]],c=points[order[k+2]];
    const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,u=c.x-a.x,v=c.y-a.y,w=c.z-a.z;
    const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u,len=Math.hypot(nx,ny,nz);
    if(Math.abs(ny)<1e-8)continue;
    const face={a,b,c,x,z,u,w,ny,normal:[nx/len,ny/len,nz/len],walk:ny/len>=.69};
    faces.push(face);
    for(let i=Math.floor(Math.min(a.x,b.x,c.x)*2);i<=Math.floor(Math.max(a.x,b.x,c.x)*2);i++)
      for(let j=Math.floor(Math.min(a.z,b.z,c.z)*2);j<=Math.floor(Math.max(a.z,b.z,c.z)*2);j++){
        if(++blocks>262144)throw RangeError('mesh extent');
        const key=i*1024+j;
        if(!grid.has(key))grid.set(key,[]);
        grid.get(key).push(face);
      }
    if(!face.walk)continue;
    for(const [p,q] of [[a,b],[b,c],[c,a]]){
      const key=Math.min(p.id,q.id)*65536+Math.max(p.id,q.id);
      if(rims.has(key)){rims.set(key,null);continue;}
      const dx=q.x-p.x,dz=q.z-p.z,length=Math.hypot(dx,dz);
      rims.set(key,{p,q,dx,dz,length,nx:dz/length,nz:-dx/length});
    }
  }
  const edges=[...rims.values()].filter(Boolean);
  if(!edges.length)throw RangeError('no walkable rim');
  function sample(x,z,reference=Infinity){
    const bucket=grid.get(Math.floor(x*2)*1024+Math.floor(z*2));
    if(!bucket)return;
    let best,ceiling=Infinity;
    for(const f of bucket){
      const {a,b,c,ny}=f,dx=x-a.x,dz=z-a.z;
      const B=(dz*f.u-dx*f.w)/ny,C=(dx*f.z-dz*f.x)/ny;
      if(B< -1e-7||C< -1e-7||B+C>1.0000001)continue;
      const height=mm(a.y+B*(b.y-a.y)+C*(c.y-a.y));
      if(height>reference+.255){ceiling=Math.min(height,ceiling);continue;}
      if(f.walk&&height>0&&(reference===Infinity||height>=reference-.255)){
        if(!best||height>best.height)best={height,normal:f.normal};
      }
    }
    if(best&&ceiling-best.height>=2)return best;
  }
  // The interior of an upward, clockwise XZ triangle is to the right.
  // Reject internal risers, undersized slivers and overhung entry points.
  function lip(x,z,reference=Infinity,accept=()=>true){
    let closest,d2=Infinity;
    for(const e of edges){
      const {p,q,dx,dz,nx,nz,length}=e;
      if(length<.26)continue;
      const t=clamp(((x-p.x)*dx+(z-p.z)*dz)/(length*length),.12/length,1-.12/length);
      const X=p.x+dx*t,Z=p.z+dz*t,Y=p.y+(q.y-p.y)*t;
      const score=(X-x)**2+(Z-z)**2;
      if(score>=d2||Number.isFinite(reference)&&Math.abs(Y-reference)>.26)continue;
      if(sample(X-nx*.06,Z-nz*.06,Y))continue;
      const edgeX=X-nx*.39,edgeZ=Z-nz*.39;
      if(!accept(edgeX,edgeZ))continue;
      const tx=X+nx*.185,tz=Z+nz*.185,support=sample(tx,tz,Y);
      if(!support)continue;
      d2=score;closest={x:tx,z:tz,edgeX,edgeZ,face:Math.atan2(nx,nz),...support};
    }
    return closest;
  }
  return {sample,lip,edges,faces};
}

// A cutaway loading deck. The renderer consumes the exact same indexed
// triangles, including the re-entrant shoulder and the change in gradient.
const outline=[[-1.46,-.36],[-1.46,.39],[-1.18,.67],[.25,.67],[.25,.36],[1.16,.36],
  [1.46,.06],[1.46,-.45],[1.23,-.68],[.25,-.68],[-1.14,-.68]];
const top=outline.flatMap(([x,z])=>[x,mm(.36+.32*Math.min(x+1.46,1.71)),z]);
const vertices=[...top,...top.map((n,i)=>i%3===1?0:n)];
const indices=[0,1,2,0,2,3,0,3,4,0,4,9,0,9,10,4,5,6,4,6,7,4,7,8,4,8,9];
export const deck={vertices,indices,outline,topCount:indices.length};
for(let i=0,n=outline.length;i<n;i++){
  const j=(i+1)%n;
  indices.push(i,i+n,j,j,i+n,j+n);
}
const meshes=Object.fromEntries(Object.entries({...props,...platforms,ramp:deck}).map(([key,mesh])=>[key,compileSurface(mesh)]));
export const hasSurface=kind=>Object.hasOwn(meshes,kind);
export const surfaceAt=(s,x,z,ref)=>meshes[s.mesh]?.sample(x-s.cx,z-s.cz,ref);
export function rimAt(s,from,accept){
  const near=meshes[s.mesh].lip(from.x-s.cx,from.z-s.cz,from.height,
    accept?(x,z)=>accept(x+s.cx,z+s.cz):undefined);
  if(!near)return;
  return {...near,x:near.x+s.cx,z:near.z+s.cz,edgeX:near.edgeX+s.cx,edgeZ:near.edgeZ+s.cz};
}
export function moveOnMesh(s,x,z){
  // Adjacent treads may be separated by a bevel. Only bridge it in
  // the direction of travel, with both step height and distance bounded.
  const d=Math.hypot(x-s.x,z-s.z);
  if(d<1e-8)return;
  let p=surfaceAt(s,x,z,s.height);
  if(!p&&s.mesh==='steps'){
    x+=.027*(x-s.x)/d;z+=.027*(z-s.z)/d;
    p=surfaceAt(s,x,z,s.height);
  }
  if(!p)return;
  const r=s.mesh==='steps'?.065:.159;
  for(const [dx,dz] of [[r,0],[-r,0],[0,r],[0,-r]]){
    if(!surfaceAt(s,x+dx,z+dz,p.height)&&
      !(s.mesh==='steps'&&surfaceAt(s,x+dx*1.4,z+dz*1.4,p.height)))return;
  }
  Object.assign(s,p,{x,z});
}

export const deckSite=id=>['yard','underground','backstage'].includes(id)?
  {kind:'ramp',mesh:'ramp',name:'Ramp',cx:id==='backstage'?-4.9:0,cz:id==='backstage'?-1.6:-5.9,
    rx:1.46,rz:.68,height:.907,ticks:26}:null;

export function clearDeck(s,f){
  if(Math.abs(s.cx-f.x)>s.rx+.34||Math.abs(s.cz-f.z)>s.rz+.34)return;
  const e=rimAt(s,f);
  if(!e)return;
  const dx=Math.sin(e.face),dz=Math.cos(e.face);
  const push=(f.x-e.edgeX)*dx+(f.z-e.edgeZ)*dz;
  if(push<=0||!surfaceAt(s,f.x+dx*.38,f.z+dz*.38)&&!surfaceAt(s,f.x,f.z))return;
  f.x-=push*dx;f.z-=push*dz;
  const into=Math.max(0,f.vx*dx+f.vz*dz);
  f.vx-=into*dx;f.vz-=into*dz;
}
