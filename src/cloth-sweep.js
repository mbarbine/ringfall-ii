// src/cloth-sweep.js
import {Matrix4} from 'three';

// Linear vertex paths between two skinned shells. A point can pass right
// through a triangle and finish clear. Candidate times are the roots of
// the signed volume of the four moving vertices, including edge/edge pairs.
const eps=1e-9;
const dot=(x,y,z,a,b,c)=>x*a+y*b+z*c;

// Split at both stationary points before bracketing. An endpoint sign
// check alone misses a crossing followed by a second crossing in one step.
export function volumeRoots(a,b,c,d,visit){
  // A cubic has at most two stationary points. Keep both boundaries in
  // locals instead of allocating a polynomial and interval callback for
  // every feature. Preserve endpoint visits and all 30 bisections.
  let lo=0,u=d,first=0,second=0,stops=0;
  const disc=b*b-3*a*c;
  if(Math.abs(a)<1e-18){
    if(Math.abs(b)>1e-18){first=-c/(2*b);stops=1;}
  }else if(disc>0){
    const root=Math.sqrt(disc),x=(-b-root)/(3*a),y=(-b+root)/(3*a);
    first=Math.min(x,y);second=Math.max(x,y);stops=2;
  }
  for(let i=0;i<=stops;i++){
    const hi=i===stops?1:i===0?first:second;
    if(hi<=lo||hi>1)continue;
    const v=((a*hi+b)*hi+c)*hi+d;
    if(u*v<0){
      let x=lo,y=hi;
      for(let k=0;k<30;k++){
        const mid=(x+y)*.5;
        if(u*(((a*mid+b)*mid+c)*mid+d)>0)x=mid;else y=mid;
      }
      visit((x+y)*.5);
    }else if(Math.abs(v)<1e-16)visit(hi);
    lo=hi;u=v;
  }
}

// One bit per strict order that holds at BOTH ends, on this world axis.
// Equal coordinates (including signed zero) prove neither direction.
function order(p,q,x,y){
  const a=p[x],b=p[y],c=q[x],d=q[y];
  return ((a<b)&(c<d))|(((a>b)&(c>d))<<1);
}

// A feature is separated exactly when every pair of its opposing corners
// has the same strict order. Factor the 15 extrema tests into nine shared
// comparisons per axis. Rows A/B/C pack columns D/E/F in two bits each.
function separatedFeatures(p,q,A,B,C,D,E,F){
  let mask=0;
  for(let k=0;k<3;k++){
    const a=order(p,q,A+k,D+k)|(order(p,q,A+k,E+k)<<2)|(order(p,q,A+k,F+k)<<4);
    const b=order(p,q,B+k,D+k)|(order(p,q,B+k,E+k)<<2)|(order(p,q,B+k,F+k)<<4);
    const c=order(p,q,C+k,D+k)|(order(p,q,C+k,E+k)<<2)|(order(p,q,C+k,F+k)<<4);
    const common=a&b&c,ab=a&b,bc=b&c,ca=c&a;
    // Each ten-bit group follows check(): row vs face, column vs face,
    // then the row edge against DE, EF and FD (rotate F back to D).
    const x=(a&(a>>2)&(a>>4)&3)|((common&3)<<2)|((ab&((ab>>2)|(ab<<4)))<<4);
    const y=(b&(b>>2)&(b>>4)&3)|(common&12)|((bc&((bc>>2)|(bc<<4)))<<4);
    const z=(c&(c>>2)&(c>>4)&3)|((common&48)>>2)|((ca&((ca>>2)|(ca<<4)))<<4);
    mask|=x|(y<<10)|(z<<20);
  }
  return mask;
}

function movingFeatures(previous,current,pair){
  const p=previous,q=current,accept=pair.contact;
  const at=(i,t)=>p[i]+t*(q[i]-p[i]);
  let a,b,c,d,edge;
  function test(t){
    if(t<=1e-8||t>1)return;
    const x=at(a,t),y=at(a+1,t),z=at(a+2,t);
    const ux=at(b,t)-x,uy=at(b+1,t)-y,uz=at(b+2,t)-z;
    const vx=at(c,t)-x,vy=at(c+1,t)-y,vz=at(c+2,t)-z;
    const dx=at(d,t)-x,dy=at(d+1,t)-y,dz=at(d+2,t)-z;
    const wx=edge?dx-vx:vx,wy=edge?dy-vy:vy,wz=edge?dz-vz:vz;
    const nx=uy*wz-uz*wy,ny=uz*wx-ux*wz,nz=ux*wy-uy*wx;
    const nn=nx*nx+ny*ny+nz*nz;
    if(nn<1e-21)return;
    const rx=edge?vx:dx,ry=edge?vy:dy,rz=edge?vz:dz;
    const s=dot(ry*wz-rz*wy,rz*wx-rx*wz,rx*wy-ry*wx,nx,ny,nz)/nn;
    const h=dot(uy*rz-uz*ry,uz*rx-ux*rz,ux*ry-uy*rx,nx,ny,nz)/nn;
    const v=edge?-h:h;
    if(s< -eps||v< -eps||s>1+eps||v>1+eps||!edge&&s+v>1+eps)return;
    if(edge)accept(t,a,b,c,d,1-s,s,v-1,-v,nx,ny,nz);
    else accept(t,a,b,c,d,s+v-1,-s,-v,1,nx,ny,nz);
  }
  // When the four points stay coplanar a zero volume polynomial carries
  // no time information. Find the moving point/segment boundary instead.
  function planar(i,j,k){
    const ux=p[j]-p[i],uy=p[j+1]-p[i+1],uz=p[j+2]-p[i+2];
    const vx=p[k]-p[i],vy=p[k+1]-p[i+1],vz=p[k+2]-p[i+2];
    const ax=q[j]-q[i]-ux,ay=q[j+1]-q[i+1]-uy,az=q[j+2]-q[i+2]-uz;
    const bx=q[k]-q[i]-vx,by=q[k+1]-q[i+1]-vy,bz=q[k+2]-q[i+2]-vz;
    const A=[ay*bz-az*by,az*bx-ax*bz,ax*by-ay*bx];
    const B=[ay*vz-az*vy+uy*bz-uz*by,az*vx-ax*vz+uz*bx-ux*bz,ax*vy-ay*vx+ux*by-uy*bx];
    const C=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx];
    let axis=0;
    for(let m=1;m<3;m++)if(Math.abs(A[m])+Math.abs(B[m])>Math.abs(A[axis])+Math.abs(B[axis]))axis=m;
    if(Math.abs(A[axis])+Math.abs(B[axis])<1e-14)return;
    volumeRoots(0,A[axis],B[axis],C[axis],t=>{
      const x=ux+ax*t,y=uy+ay*t,z=uz+az*t,n=x*x+y*y+z*z;
      if(n<1e-15)return;
      const h=dot(x,y,z,vx+bx*t,vy+by*t,vz+bz*t)/n;
      if(h<0||h>1||(vx+bx*t-h*x)**2+(vy+by*t-h*y)**2+(vz+bz*t-h*z)**2>1e-14)return;
      accept(t,i,j,k,k,h-1,-h,1,0,bx-h*ax,by-h*ay,bz-h*az);
    });
  }
  return (i,j,k,l,line)=>{
    const separated=pair.mask&3;
    pair.mask>>>=2;
    if(separated)return;
    a=i;b=j;c=k;d=l;edge=line;
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
    const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
    const X=q[b]-q[a],Y=q[b+1]-q[a+1],Z=q[b+2]-q[a+2];
    const U=q[c]-q[a],V=q[c+1]-q[a+1],W=q[c+2]-q[a+2];
    const h=p[d]-p[a],r=p[d+1]-p[a+1],s=p[d+2]-p[a+2];
    const H=q[d]-q[a],R=q[d+1]-q[a+1],S=q[d+2]-q[a+2];
    const i0=y*w-z*v,j0=z*u-x*w,k0=x*v-y*u;
    const i1=Y*W-Z*V,j1=Z*U-X*W,k1=X*V-Y*U;
    const ix=y*W-z*V+Y*w-Z*v,jx=z*U-x*W+Z*u-X*w,kx=x*V-y*U+X*v-Y*u;
    const A=dot(i0,j0,k0,h,r,s),D=dot(i1,j1,k1,H,R,S);
    const B=dot(ix,jx,kx,h,r,s)+dot(i0,j0,k0,H,R,S);
    const C=dot(ix,jx,kx,H,R,S)+dot(i1,j1,k1,h,r,s);
    // The convex hull of the cubic Bernstein coefficients bounds all roots.
    if(Math.min(A,B,C,D)>0||Math.max(A,B,C,D)<0)return;
    if(Math.max(Math.abs(A),Math.abs(B),Math.abs(C),Math.abs(D))<1e-16){
      planar(a,b,d);
      if(line){planar(a,b,c);planar(c,d,a);planar(c,d,b);}
      else{planar(b,c,d);planar(c,a,d);}
    }else volumeRoots(D-C+B-A,C-2*B+3*A,B-3*A,A,test);
  };
}

// Small diagonal subtrees have immutable welded neighbours. Compile their
// original oriented traversal once, removing only branches whose every leaf
// pair already returns at check()'s weld guard. Dynamic interval predicates
// remain in the same ancestor order; nonlocal traversal stays unchanged.
function selfPrograms(tree,index,rep){
  const nodes=tree.length/2,limit=16,maxBytes=1048576;
  if(!rep||rep.length>65536||nodes>32767)return null;
  for(let i=0;i<rep.length;i++)if(!Number.isInteger(rep[i])||rep[i]<0||rep[i]>=rep.length)return null;
  for(let i=0;i<nodes;i++)if(tree[2*i]<0){
    const k=~tree[2*i];
    if(index[k]>=rep.length||index[k+1]>=rep.length||index[k+2]>=rep.length)return null;
  }
  const start=new Int32Array(nodes),end=new Int32Array(nodes),size=new Uint8Array(nodes);
  start.fill(-1);
  for(let i=nodes-1;i>=0;i--){
    const child=tree[2*i];
    size[i]=child<0?1:Math.min(limit+1,size[child]+size[tree[2*i+1]]);
  }
  const maxEntries=Math.min(65536,Math.floor((maxBytes-start.byteLength-end.byteLength)/12));
  if(maxEntries<=0)return null;
  const raw=[];let clusters=0,removedLeaves=0;
  const overflow={};
  function emit(i,j){
    const a=tree[2*i],b=tree[2*j];
    if(i===j){
      if(a<0)return;
      const c=tree[2*i+1];
      emit(a,a);emit(c,c);emit(a,c);return;
    }
    if(a<0&&b<0){
      const k=~a,l=~b,A=rep[index[k]],B=rep[index[k+1]],C=rep[index[k+2]];
      const D=rep[index[l]],E=rep[index[l+1]],F=rep[index[l+2]];
      if(A===D||A===E||A===F||B===D||B===E||B===F||C===D||C===E||C===F){removedLeaves++;return;}
    }
    const offset=raw.length,entry=offset/3;
    if(entry>=maxEntries)throw overflow;
    raw.push(i,j,0);
    if(a>=0||b>=0){
      if(b<0||a>=0&&tree[2*i+1]-i>=tree[2*j+1]-j){
        emit(a,j);emit(tree[2*i+1],j);
      }else{
        emit(i,b);emit(i,tree[2*j+1]);
      }
      if(raw.length===offset+3){raw.length=offset;return;}
    }
    raw[offset+2]=raw.length/3;
  }
  function select(i){
    if(size[i]<=limit){
      clusters++;start[i]=raw.length/3;emit(i,i);end[i]=raw.length/3;
    }else{select(tree[2*i]);select(tree[2*i+1]);}
  }
  try{select(0);}catch(error){if(error===overflow)return null;throw error;}
  const code=Int32Array.from(raw);
  return {start,end,code,stats:{limit,clusters,entries:code.length/3,removedLeaves,
    bytes:start.byteLength+end.byteLength+code.byteLength}};
}

// The last split of two adjacent triangle groups is mostly welded pairs.
// Each 2- or 3-face group has a right-child offset of two, so the existing
// >= split rule always visits all columns of a row before the next row.
// Store only proved welds. A hash conflict or a dense fan leaves more work
// for the original guard in check(), never fewer collision candidates.
function terminalWelds(tree,index,rep,plan){
  const nodes=tree.length/2;
  if(!plan||nodes<128||plan.stats.bytes+2*nodes+131072>1048576)return null;
  const group=new Uint16Array(nodes),masks=new Uint32Array(32768);
  const corners=3*((nodes+1)>>1);
  const head=new Uint32Array(rep.length),next=new Uint32Array(corners+1);
  const ids=new Uint16Array(corners+1),degree=new Uint8Array(rep.length);
  let groups=0,used=0;
  for(let i=0;i<nodes;i++){
    if(tree[2*i]<0||tree[2*i+1]-i!==2)continue;
    if(groups===4096)return null; // triangular pair ID in 23 bits
    const size=tree[2*i+4]<0?2:3,id=groups++;
    group[i]=(id<<2)|size;
    for(let col=0;col<size;col++){
      const leaf=col?i+size+col-1:i+1,k=~tree[2*leaf];
      for(let corner=k;corner<k+3;corner++){
        const v=rep[index[corner]];
        if(degree[v]>=48)continue;
        for(let p=head[v];p;p=next[p]){
          const row=ids[p],earlier=row>>>2;
          if(earlier===id)continue;
          const key=(id*(id-1)>>1)+earlier,h=Math.imul(key,0x9e3779b1)>>>17;
          const bit=1<<(3*(row&3)+col),old=masks[h];
          masks[h]=(old>>>9===key?old:key<<9)|bit;
        }
        degree[v]++;ids[++used]=(id<<2)|col;next[used]=head[v];head[v]=used;
      }
    }
    i+=2*size-2;
  }
  return {group,masks,bytes:group.byteLength+masks.byteLength};
}

// Refit one persistent hierarchy in reverse order. Each node stores a
// box at each endpoint. Interpolating those bounds encloses linear motion.
function hierarchy(mesh,geometry){
  const {rest,inside}=mesh;
  const index=geometry.index.array,faces=[];
  for(let i=0;i<index.length;i+=3)if(!inside[index[i]]&&!inside[index[i+1]]&&!inside[index[i+2]])faces.push(i);
  const n=faces.length*2-1;
  if(n<1)return null;
  const tree=new Int32Array(n*2),boxes=new Float64Array(n*12);
  const centre=(i,k)=>rest[index[i]*3+k]+rest[index[i+1]*3+k]+rest[index[i+2]*3+k];
  let nodes=0;
  function build(ids){
    const r=nodes++;
    if(ids.length===1)tree[2*r]=~ids[0];
    else{
      let span=-1,axis=0;
      for(let k=0;k<3;k++){
        let lo=Infinity,hi=-Infinity;
        for(const i of ids){
          const t=centre(i,k);lo=Math.min(t,lo);hi=Math.max(t,hi);
        }
        if(hi-lo>span){span=hi-lo;axis=k;}
      }
      ids.sort((i,j)=>centre(i,axis)-centre(j,axis));
      const middle=ids.length>>1;
      tree[2*r]=build(ids.slice(0,middle));
      tree[2*r+1]=build(ids.slice(middle));
    }
    return r;
  }
  build(faces);
  function refit(previous,proposal,offset=0){
    for(let i=n-1;i>=0;i--){
      const j=tree[2*i],o=12*i;
      if(j<0){
        const a=offset+3*index[~j],b=offset+3*index[~j+1],c=offset+3*index[~j+2];
        for(let k=0;k<3;k++){
          boxes[o+k]=Math.min(previous[a+k],previous[b+k],previous[c+k]);
          boxes[o+k+3]=Math.max(previous[a+k],previous[b+k],previous[c+k]);
          boxes[o+k+6]=Math.min(proposal[a+k],proposal[b+k],proposal[c+k]);
          boxes[o+k+9]=Math.max(proposal[a+k],proposal[b+k],proposal[c+k]);
        }
      }else{
        const a=12*j,b=12*tree[2*i+1];
        for(let k=0;k<12;k+=6)for(let l=k;l<k+3;l++){
          boxes[o+l]=Math.min(boxes[a+l],boxes[b+l]);
          boxes[o+l+3]=Math.max(boxes[a+l+3],boxes[b+l+3]);
        }
      }
    }
  }
  const plan=selfPrograms(tree,index,mesh.graph.rep);
  return {tree,boxes,index,refit,selfPrograms:plan,terminals:terminalWelds(tree,index,mesh.graph.rep,plan)};
}

// The two trees can share scratch boxes because all solvers run serially.
// Only scratch positions and weld IDs are combined for a cross-body pass.
function constraints(left,right,previous,world,rep,inside){
  const paired=left!==right;
  const {tree,boxes,index}=left;
  const other=right.tree,second=right.boxes;
  const split=paired?left.size:0;
  const indices=paired?Uint32Array.from(right.index,i=>i+split/3):index;
  const terminals=paired?null:left.terminals;
  const sums=new Float64Array(world.length),hits=new Uint32Array(rep.length);
  // No positions change during visit(). All corrections accumulate in
  // sums, so the current world is already the immutable proposal for this
  // pass. Capture the rollback origin only before the first actual write.
  const proposal=world,start=world.slice();
  let collisions=0;
  function add(i,w,x,y,z){
    if(Math.abs(w)<1e-9)return;
    const j=rep[i/3];
    sums[3*j]+=w*x;sums[3*j+1]+=w*y;sums[3*j+2]+=w*z;hits[j]++;
  }
  function contact(t,a,b,c,d,u,v,w,r,x,y,z){
    const p=proposal,nn=x*x+y*y+z*z;
    if(nn<1e-23)return;
    // Signed travel since the impact. Cancel just the normal component,
    // sharing the correction by feature barycentrics on the two panels.
    const amount=x*(u*p[a]+v*p[b]+w*p[c]+r*p[d])+
      y*(u*p[a+1]+v*p[b+1]+w*p[c+1]+r*p[d+1])+
      z*(u*p[a+2]+v*p[b+2]+w*p[c+2]+r*p[d+2]);
    if(amount*amount<1e-12*nn)return;
    const scale=-(amount+Math.sign(amount)*.00009*Math.sqrt(nn))/(nn*(u*u+v*v+w*w+r*r));
    x*=scale;y*=scale;z*=scale;
    add(a,u,x,y,z);add(b,v,x,y,z);add(c,w,x,y,z);add(d,r,x,y,z);
    collisions++;
  }
  const accept={contact,mask:0};
  const feature=movingFeatures(previous,proposal,accept);
  function check(i,j){
    const a=index[i],b=index[i+1],c=index[i+2],d=indices[j],e=indices[j+1],f=indices[j+2];
    if(rep[a]===rep[d]||rep[a]===rep[e]||rep[a]===rep[f]||
       rep[b]===rep[d]||rep[b]===rep[e]||rep[b]===rep[f]||
       rep[c]===rep[d]||rep[c]===rep[e]||rep[c]===rep[f])return;
    // Three rows in the historic order. Visit the opposing vertex/face
    // features first, then this edge against DE, EF and FD. Keeping each
    // offset local avoids repeated index reads and modulo in this loop.
    const A=a*3,B=b*3,C=c*3,D=d*3,E=e*3,F=f*3;
    accept.mask=separatedFeatures(previous,proposal,A,B,C,D,E,F);
    feature(D,E,F,A,false);feature(A,B,C,D,false);
    feature(A,B,D,E,true);feature(A,B,E,F,true);feature(A,B,F,D,true);
    feature(D,E,F,B,false);feature(A,B,C,E,false);
    feature(B,C,D,E,true);feature(B,C,E,F,true);feature(B,C,F,D,true);
    feature(D,E,F,C,false);feature(A,B,C,F,false);
    feature(C,A,D,E,true);feature(C,A,E,F,true);feature(C,A,F,D,true);
  }
  function interval(x,y){
    // Intersect each axis's interval of possible overlap. Two boxes may
    // trade order along several axes without sharing any time in common.
    let lo=0,hi=1;
    for(let k=0;k<3;k++){
      const r=x+k,s=y+k;
      const a0=boxes[r+3]-second[s],a1=boxes[r+9]-second[s+6];
      if(a0<0){
        if(a1<0)return false;
        lo=Math.max(lo,a0/(a0-a1));
      }else if(a1<0)hi=Math.min(hi,a0/(a0-a1));
      const b0=second[s+3]-boxes[r],b1=second[s+9]-boxes[r+6];
      if(b0<0){
        if(b1<0)return false;
        lo=Math.max(lo,b0/(b0-b1));
      }else if(b1<0)hi=Math.min(hi,b0/(b0-b1));
      if(lo>hi+eps)return false;
    }
    return true;
  }
  function overlap(x,y){
    // Starting overlap on all axes gives a common witness at t=0.
    // Separation in the same direction at both ends excludes the entire
    // linear interval. Only a changing gap needs the full clipping test.
    let clip=false;
    if(boxes[x+3]<second[y]){if(boxes[x+9]<second[y+6])return false;clip=true;}
    else if(second[y+3]<boxes[x]){if(second[y+9]<boxes[x+6])return false;clip=true;}
    if(boxes[x+4]<second[y+1]){if(boxes[x+10]<second[y+7])return false;clip=true;}
    else if(second[y+4]<boxes[x+1]){if(second[y+10]<boxes[x+7])return false;clip=true;}
    if(boxes[x+5]<second[y+2]){if(boxes[x+11]<second[y+8])return false;clip=true;}
    else if(second[y+5]<boxes[x+2]){if(second[y+11]<boxes[x+8])return false;clip=true;}
    return !clip||interval(x,y);
  }
  function visitProgram(begin,end){
    const code=left.selfPrograms.code;
    for(let pc=begin;pc<end;){
      const offset=3*pc,i=code[offset],j=code[offset+1],after=code[offset+2];
      if(!overlap(12*i,12*j)){pc=after;continue;}
      const a=tree[2*i],b=other[2*j];
      if(a<0&&b<0)check(~a,~b);
      pc++;
    }
  }
  function terminal(i,j,u,v){
    const id=v>>>2,key=(id*(id-1)>>1)+(u>>>2);
    const known=terminals.masks[Math.imul(key,0x9e3779b1)>>>17];
    if(!known||known>>>9!==key)return false;
    const rows=u&3,cols=v&3;
    let active=(rows===2?0x03f:0x1ff)&(cols===2?0x0db:0x1ff)&~known;
    while(active){
      const bit=31-Math.clz32(active&-active),row=bit/3|0,col=bit%3;
      active&=active-1;
      const a=row?i+rows+row-1:i+1,b=col?j+cols+col-1:j+1;
      // Retain every ancestor interval test on the path to a surviving
      // leaf. No proposal can change while the sweep accumulates impulses.
      if(!overlap(12*a,12*b)||!overlap(12*a,12*j)||
        row&&rows===3&&!overlap(12*(i+2),12*j)||
        col&&cols===3&&!overlap(12*a,12*(j+2)))continue;
      check(~tree[2*a],~tree[2*b]);
    }
    return true;
  }
  function visit(i,j){
    const a=tree[2*i],b=other[2*j];
    if(!paired&&i===j){
      const plan=left.selfPrograms;
      if(plan&&plan.start[i]>=0){visitProgram(plan.start[i],plan.end[i]);return;}
      if(a<0)return;
      const c=tree[2*i+1];
      visit(a,a);visit(c,c);visit(a,c);
      return;
    }
    if(!overlap(12*i,12*j))return;
    if(terminals&&terminals.group[i]&&terminals.group[j]&&
      terminal(i,j,terminals.group[i],terminals.group[j]))return;
    if(a<0&&b<0)check(~a,~b);
    else if(b<0||a>=0&&tree[2*i+1]-i>=other[2*j+1]-j){
      visit(a,j);visit(tree[2*i+1],j);
    }else{
      visit(i,b);visit(i,other[2*j+1]);
    }
  }
  // Within one self sweep only the hit welds can move between passes.
  // An accepted contact always has a nonzero weight on at least one corner.
  // A subtree pair with no such corners therefore had no accepted contact
  // and has exactly the same trajectories now. Keep paired sweeps and the
  // first pass on the full path, including after interleaved use of a tree.
  const plan=left.selfPrograms,nodes=tree.length/2;
  const changed=!paired&&plan&&plan.stats.bytes+(terminals?.bytes??0)+nodes<=1048576?
    new Uint8Array(nodes):null;
  function refitHits(){
    // Read the previous counts before clearing them. All copies of a weld
    // are marked, including copies on the opposite side of a tree split.
    // The previous endpoint is fixed. Refit only current boxes, bottom up.
    for(let i=nodes-1;i>=0;i--){
      const j=tree[2*i];
      if(j<0){
        const a=index[~j],b=index[~j+1],c=index[~j+2];
        changed[i]=(hits[rep[a]]|hits[rep[b]]|hits[rep[c]])!==0;
        if(changed[i])for(let k=0;k<3;k++){
          const u=proposal[3*a+k],v=proposal[3*b+k],w=proposal[3*c+k],o=12*i+k;
          boxes[o+6]=Math.min(u,v,w);boxes[o+9]=Math.max(u,v,w);
        }
      }else{
        const k=tree[2*i+1];
        changed[i]=changed[j]|changed[k];
        if(changed[i])for(let l=6;l<9;l++){
          boxes[12*i+l]=Math.min(boxes[12*j+l],boxes[12*k+l]);
          boxes[12*i+l+3]=Math.max(boxes[12*j+l+3],boxes[12*k+l+3]);
        }
      }
    }
  }
  function retry(i,j){
    if(!(changed[i]|changed[j]))return;
    const a=tree[2*i],b=tree[2*j];
    // Preserve visit's split order. Hand small groups back to its ordinary
    // interval and terminal programs before reaching a precompiled cluster.
    const limit=2*plan.stats.limit;
    if(a<0||b<0||(tree[2*i+1]-i<=limit&&tree[2*j+1]-j<=limit))return visit(i,j);
    if(i===j){
      const c=tree[2*i+1];
      retry(a,a);retry(c,c);retry(a,c);
    }else if(overlap(12*i,12*j)){
      if(tree[2*i+1]-i>=tree[2*j+1]-j){
        retry(a,j);retry(tree[2*i+1],j);
      }else{
        retry(i,b);retry(i,tree[2*j+1]);
      }
    }
  }
  return function project(){
    let total=0;
    for(let pass=0;pass<(paired?5:3);pass++){
      if(pass&&changed)refitHits();
      // A clean pass never touches the accumulators, including when the
      // next query is a rewind or another pose at the same tick.
      if(collisions){hits.fill(0);sums.fill(0);collisions=0;}
      if(pass&&changed)retry(0,0);
      else{
        left.refit(previous,proposal);
        if(paired)right.refit(previous,proposal,split);
        visit(0,0);
      }
      if(!collisions)break;
      if(!pass)start.set(world);
      total+=collisions;
      // Isolated hits can spend the full travel budget. In a broad
      // compression distribute contact through the panel fit instead
      // of projecting many contradictory normals over a whole sleeve.
      const budget=Math.min(paired?.065:.03,Math.max(.012,.30/Math.sqrt(collisions)));
      for(let i=0;i<rep.length;i++){
        const j=rep[i],k=i*3;
        if(!hits[j]||inside[i])continue;
        const x=world[k]-start[k]+sums[3*j]/hits[j];
        const y=world[k+1]-start[k+1]+sums[3*j+1]/hits[j];
        const z=world[k+2]-start[k+2]+sums[3*j+2]/hits[j];
        const scale=Math.min(1,budget/Math.sqrt(x*x+y*y+z*z));
        world[k]=start[k]+x*scale;world[k+1]=start[k+1]+y*scale;world[k+2]=start[k+2]+z*scale;
      }
      if(collisions>2048)break;
    }
    return total;
  };
}

export function sweepShell(mesh,geometry){
  const {world,inside,graph:{rep}}=mesh;
  const from=world.slice(),previous=world.slice(),last=world.slice();
  const motion=new Matrix4(),priorFrame=new Matrix4(),lastFrame=new Matrix4();
  const tree=hierarchy(mesh,geometry);
  if(!tree)return ()=>0;
  tree.size=world.length;
  const project=constraints(tree,tree,previous,world,rep,inside);
  let tick=-Infinity,prior=-Infinity,quiet=false,wasQuiet=false;
  function resolve(time,free=false,refitStatic){
    if(time!==tick){
      from.set(last);priorFrame.copy(lastFrame);wasQuiet=quiet;
      prior=tick;tick=time;
    }
    const moving=time>prior&&time-prior<=6;
    resolve.prior=moving?prior:null;
    let total=0;
    if(moving&&!(free&&wasQuiet)){
      // Remove the common rigid motion first. A half-turn at a landing
      // must not interpolate every sleeve through the centre of the torso.
      if(mesh.frame){
        const m=motion.copy(mesh.frame).multiply(priorFrame).elements;
        for(let i=0;i<previous.length;i+=3){
          const x=from[i],y=from[i+1],z=from[i+2];
          previous[i]=m[0]*x+m[4]*y+m[8]*z+m[12];
          previous[i+1]=m[1]*x+m[5]*y+m[9]*z+m[13];
          previous[i+2]=m[2]*x+m[6]*y+m[10]*z+m[14];
        }
      }else previous.set(from);
      total=project();
      if(total)refitStatic?.();
    }
    if(mesh.frame)lastFrame.copy(mesh.frame).invert();
    last.set(world);quiet=free;
    return total;
  };
  return Object.assign(resolve,{tree,from,last});
}

// Test both outfits in the same world coordinates. Subtracting each
// pelvis separately would discard precisely the motion we want to catch.
export function sweepPair(a,b){
  const split=a.world.length,n=split+b.world.length;
  const world=new Float32Array(n),previous=world.slice();
  const rep=new Uint32Array(n/3),inside=new Uint8Array(n/3);
  rep.set(a.graph.rep);
  for(let i=0;i<b.graph.rep.length;i++)rep[split/3+i]=split/3+b.graph.rep[i];
  inside.set(a.inside);inside.set(b.inside,split/3);
  const project=constraints(a.sweep.tree,b.sweep.tree,previous,world,rep,inside);
  const first=world.subarray(0,split),second=world.subarray(split);
  return function resolve(){
    if(a.sweep.prior==null||a.sweep.prior!==b.sweep.prior)return 0;
    previous.set(a.sweep.from);previous.set(b.sweep.from,split);
    first.set(a.world);second.set(b.world);
    const hits=project();
    if(hits){a.world.set(first);b.world.set(second);}
    return hits;
  };
}
