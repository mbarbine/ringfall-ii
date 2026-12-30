// src/cloth-folds.js
// Vertex against face contacts on the posed outer fabric. A welded seam is
// one particle. The turned edge follows its matching rim in the final pass.
// Metres. Deep overlaps are handled by the panel constraints before this pass.
const reach=.009,gap=.004,cellsPerMetre=30;
const hash=(x,y,z)=>(x+37*y+1369*z)&32767;

// A shared bit proves a nonnegative normal dot product on the SAME panel.
// An octant makes each product nonnegative. Each signed axis also owns a
// cone narrower than 45 degrees: the axial product strictly dominates the
// transverse dot product by Cauchy-Schwarz, with room for rounding.
function outward(x,y,z,upper){
  if(!Number.isFinite(x+y+z))return 0;
  const a=x*x,b=y*y,c=z*z;
  let mask=1<<((x<0)|((y<0)<<1)|((z<0)<<2));
  mask|=(a>1.125*(b+c))<<(8+(x<0));
  mask|=(b>1.125*(a+c))<<(10+(y<0));
  mask|=(c>1.125*(a+b))<<(12+(z<0));
  return mask<<(upper?14:0);
}

export function foldConstraints(mesh,g){
  const {world:p,rest,graph,inside,count,h}=mesh;
  const {rep}=graph;
  const index=g.index.array,cut=g.attributes.clothPattern;
  const heads=new Int32Array(32768),next=new Int32Array(count*3),top=new Uint8Array(count*3);
  const faces=[],normal=new Float32Array(count*3),delta=new Float32Array(count*3);
  for(let i=0;i<count;i++)top[3*i]=cut.getW(i)>0;
  const local=(.017*h)**2;
  const nearby=(i,j)=>(rest[i]-rest[j])**2+(rest[i+1]-rest[j+1])**2+(rest[i+2]-rest[j+2])**2<local;
  for(let k=0;k<index.length;k+=3){
    const a=index[k],b=index[k+1],c=index[k+2];
    if(!inside[a]&&!inside[b]&&!inside[c])faces.push(rep[a]*3,rep[b]*3,rep[c]*3);
  }
  const tri=Uint16Array.from(faces),faceNormal=new Float32Array(faces.length);
  function shift(i,w,x,y,z){
    delta[i]+=x*w;delta[i+1]+=y*w;delta[i+2]+=z*w;
  }
  return function solve(){
    heads.fill(-1);delta.fill(0);normal.fill(0);
    // Area-weighted normals distinguish touching outer folds from the two
    // sides of an ordinary thin sleeve. Each face contributes to all corners.
    for(let k=0;k<tri.length;k+=3){
      const a=tri[k],b=tri[k+1],c=tri[k+2];
      const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
      const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
      const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
      faceNormal[k]=nx;faceNormal[k+1]=ny;faceNormal[k+2]=nz;
      for(let j=k;j<k+3;j++){
        const i=tri[j];
        normal[i]+=nx;normal[i+1]+=ny;normal[i+2]+=nz;
      }
    }
    for(let i=0;i<count;i++){
      if(i!==rep[i]||inside[i])continue;
      const a=3*i,key=hash(Math.floor(p[a]*cellsPerMetre),Math.floor(p[a+1]*cellsPerMetre),Math.floor(p[a+2]*cellsPerMetre));
      // Vertex links are three slots apart. Store the intersection of the
      // remaining chain's valid directions alongside each link, in place.
      const prior=heads[key];
      next[a]=prior;heads[key]=a;
      next[a+1]=outward(normal[a],normal[a+1],normal[a+2],top[a])&(prior<0?-1:next[prior+1]);
    }
    let contacts=0;
    for(let k=0;k<tri.length;k+=3){
      const a=tri[k],b=tri[k+1],c=tri[k+2];
      const X=p[a],Y=p[a+1],Z=p[a+2];
      const x=p[b]-X,y=p[b+1]-Y,z=p[b+2]-Z;
      const u=p[c]-X,v=p[c+1]-Y,w=p[c+2]-Z;
      let nx=faceNormal[k],ny=faceNormal[k+1],nz=faceNormal[k+2];
      const area=nx*nx+ny*ny+nz*nz;
      if(area<1e-15)continue;
      const inv=1/Math.sqrt(area);
      nx*=inv;ny*=inv;nz*=inv;
      const upper=top[a],directions=outward(nx,ny,nz,upper);
      const loX=Math.floor((X+Math.min(0,x,u)-reach*Math.abs(nx))*cellsPerMetre);
      const loY=Math.floor((Y+Math.min(0,y,v)-reach*Math.abs(ny))*cellsPerMetre);
      const loZ=Math.floor((Z+Math.min(0,z,w)-reach*Math.abs(nz))*cellsPerMetre);
      const hiX=Math.floor((X+Math.max(0,x,u)+reach*Math.abs(nx))*cellsPerMetre);
      const hiY=Math.floor((Y+Math.max(0,y,v)+reach*Math.abs(ny))*cellsPerMetre);
      const hiZ=Math.floor((Z+Math.max(0,z,w)+reach*Math.abs(nz))*cellsPerMetre);
      for(let t=loZ;t<=hiZ;t++)for(let s=loY;s<=hiY;s++)for(let r=loX;r<=hiX;r++){
        for(let i=heads[hash(r,s,t)];i!==-1;i=next[i]){
          if(directions&next[i+1])break;
          const same=upper===top[i];
          const facing=normal[i]*nx+normal[i+1]*ny+normal[i+2]*nz;
          if(same&&facing>=0)continue;
          if(i===a||i===b||i===c)continue;
          const dx=p[i]-X,dy=p[i+1]-Y,dz=p[i+2]-Z;
          const signed=dx*nx+dy*ny+dz*nz;
          if(signed < -reach || signed > (same ? gap : reach))continue;
          // For nested layers with aligned normals, keep the shirt outside.
          const sign=!same&&upper&&facing>=0?-1:1;
          const distance=signed*sign;
          if(distance>=gap)continue;
          const B=((dy*w-dz*v)*nx+(dz*u-dx*w)*ny+(dx*v-dy*u)*nz)*inv;
          if(B<0||B>1)continue;
          const C=((y*dz-z*dy)*nx+(z*dx-x*dz)*ny+(x*dy-y*dx)*nz)*inv;
          const A=1-B-C;
          if(C<0||A<0)continue;
          if(same&&(nearby(i,a)||nearby(i,b)||nearby(i,c)))continue;
          // Split the correction between the point and all three face corners.
          const correction=(gap-distance)*sign/(1+A*A+B*B+C*C);
          shift(i,correction,nx,ny,nz);
          shift(a,-A*correction,nx,ny,nz);
          shift(b,-B*correction,nx,ny,nz);
          shift(c,-C*correction,nx,ny,nz);
          contacts++;
        }
      }
    }
    if(!contacts)return 0;
    for(let i=0;i<p.length;i+=3){
      const length=delta[i]**2+delta[i+1]**2+delta[i+2]**2;
      if(!length)continue;
      const w=Math.min(1,.005/Math.sqrt(length));
      p[i]+=delta[i]*w;p[i+1]+=delta[i+1]*w;p[i+2]+=delta[i+2]*w;
    }
    return contacts;
  };
}
