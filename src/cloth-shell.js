// src/cloth-shell.js
// Exterior triangle shells in skinned metres. Use the face normals and
// all nine edge pairs as separating axes. An edge can pierce a fold even
// when neither endpoint is within the point/face search radius.
const scale=28,margin=.00016;
const refits=[0,5,8,14,18,26,48,5,9];
const hash=(i,j,k)=>(i+41*j+1681*k)&65535;

// Raw shared vertices always make the original pair test a no-op. Keep a
// sparse incidence table, omitting dense fans so stamping work stays bounded.
function faceIncidence(tri,vertices){
  const row=new Uint32Array(vertices+1);
  for(let k=0;k<tri.length;k++)row[tri[k]/3+1]++;
  for(let i=1;i<row.length;i++)row[i]=row[i-1]+(row[i]<=64?row[i]:0);
  const faces=new Uint32Array(row[vertices]),next=row.slice(0,-1);
  for(let k=0;k<tri.length;k+=3)for(let j=0;j<3;j++){
    const v=tri[k+j]/3;
    if(row[v]<row[v+1])faces[next[v]++]=k/3;
  }
  // Each cell holds reverse face order. Merge raw-adjacent neighbours
  // into the same 32-face blocks ahead of time, preserving UV seams.
  const count=tri.length/3,seen=new Uint32Array(Math.ceil(count/32));
  const offsets=new Uint32Array(count+1),entries=[];
  function mark(i){
    const word=i>>>5;
    if(!seen[word])entries.push(word,0);
    seen[word]|=1<<i;
  }
  for(let i=0;i<count;i++){
    mark(i);
    for(let k=i*3;k<i*3+3;k++){
      const v=tri[k]/3;
      for(let n=row[v];n<row[v+1];n++)mark(faces[n]);
    }
    for(let k=offsets[i];k<entries.length;k+=2){
      const block=entries[k];entries[k+1]=seen[block];seen[block]=0;
    }
    // Cap the permanent table at eight words per face even on contrived
    // high-valence topology. The raw vertex check still runs in test().
    if(entries.length-offsets[i]>16){
      entries.length=offsets[i];entries.push(i>>>5,1<<i);
    }
    offsets[i+1]=entries.length;
  }
  return {offsets,entries:Uint32Array.from(entries),seen};
}

export function shellContacts(mesh,geometry){
  const {world:p,inside,graph:{rep},rest}=mesh;
  const ix=geometry.index.array,faces=[];
  for(let k=0;k<ix.length;k+=3){
    const a=ix[k],b=ix[k+1],c=ix[k+2];
    if(inside[a]||inside[b]||inside[c])continue;
    faces.push(a*3,b*3,c*3);
  }
  const tri=Uint32Array.from(faces),count=tri.length/3;
  const {offsets,entries,seen}=faceIncidence(tri,p.length/3);
  const bounds=new Float32Array(count*6),stamp=new Uint32Array(seen.length);
  let generation=0;
  const head=new Int32Array(65536);
  let next=new Int32Array(count*3),block=next.slice(),bits=next.slice();
  const edges=new Float64Array(21);
  // The GPU skins float attributes after inverse projection. Reserve a
  // submicron tolerance for that round trip between distinct nearby faces.
  // A UV split on the same sewn edge must still be allowed to touch.
  const rounding=5e-7;
  let a,b,c,d,e,f,nx,ny,nz,depth,local,stitched,classified;
  const dot=(i,x,y,z)=>p[i]*x+p[i+1]*y+p[i+2]*z;
  function axis(i,j){
    const x=edges[i+1]*edges[j+2]-edges[i+2]*edges[j+1];
    const y=edges[i+2]*edges[j]-edges[i]*edges[j+2];
    const z=edges[i]*edges[j+1]-edges[i+1]*edges[j];
    const sq=x*x+y*y+z*z;
    if(sq<1e-22)return true;
    const A=dot(a,x,y,z),B=dot(b,x,y,z),C=dot(c,x,y,z);
    const D=dot(d,x,y,z),E=dot(e,x,y,z),F=dot(f,x,y,z);
    const minus=Math.max(A,B,C)-Math.min(D,E,F),plus=Math.max(D,E,F)-Math.min(A,B,C);
    const gap=Math.min(minus,plus);
    if(gap<0){
      const gapSquared=gap*gap;
      // The largest legal clearance is margin. A larger separation cannot
      // depend on rest-space proximity or a sewn-edge identity.
      if(gapSquared>=margin*margin*sq)return false;
      classify();
      if(stitched||gapSquared>=(local?rounding*rounding:margin*margin)*sq)return false;
    }
    if(gap<=0||gap*gap<depth*depth*sq){
      const inv=1/Math.sqrt(sq);
      if(gap*inv<depth){
        const factor=minus<plus?-inv:inv;
        nx=x*factor;ny=y*factor;nz=z*factor;depth=gap*inv;
      }
    }
    return true;
  }
  function vector(i,j,k){
    edges[k]=p[j]-p[i];edges[k+1]=p[j+1]-p[i+1];edges[k+2]=p[j+2]-p[i+2];
  }
  const near=(i,j)=>(rest[i]-rest[j])**2+(rest[i+1]-rest[j+1])**2+(rest[i+2]-rest[j+2])**2<.000144;
  // UV duplicates retain their own fitted offsets. Use their actual
  // positions for narrow phase, including at the shared shoulder seam.
  const {list,row}=mesh.graph;
  function diffuse(i,t){
    if(!row)return;
    const j=rep[i/3];
    for(let k=row[j];k<row[j+1];k++)push(list[k],t);
  }
  // Reject an unstable solve before a tightly folded panel drags the
  // neighbouring faces along with it. Limit travel relative to the fitted
  // drape for this sample, independently of the number of contacts.
  const initial=p.slice(),seed=p.slice(),best=p.slice();
  // Track every write since the last full insertion. This includes the
  // neighbours reached by diffuse(), even when their own face never hit.
  const moved=new Uint8Array(p.length);
  let movedCount=0;
  let budget;
  let escaped=false;
  function push(i,t){
    if(!moved[i]){moved[i]=1;movedCount++;}
    p[i]+=nx*t;p[i+1]+=ny*t;p[i+2]+=nz*t;
    if((p[i]-seed[i])**2+(p[i+1]-seed[i+1])**2+(p[i+2]-seed[i+2])**2>budget)escaped=true;
  }
  function shares(i){
    const j=rep[i/3];
    return j===rep[d/3]||j===rep[e/3]||j===rep[f/3];
  }
  function classify(){
    if(classified)return;
    // Thin adjacent details have no spare shell thickness. Only untangle
    // them after penetration, otherwise a stitched hem would inflate.
    local=near(a,d)||near(a,e)||near(a,f)||near(b,d)||near(b,e)||near(b,f)||near(c,d)||near(c,e)||near(c,f);
    stitched=local&&(shares(a)||shares(b)||shares(c));
    classified=true;
  }
  function test(k,l,iteration){
    a=tri[k];b=tri[k+1];c=tri[k+2];d=tri[l];e=tri[l+1];f=tri[l+2];
    if(a===d||a===e||a===f||b===d||b===e||b===f||c===d||c===e||c===f)return false;
    classified=false;
    vector(a,b,0);vector(b,c,3);vector(c,a,6);
    vector(d,e,9);vector(e,f,12);vector(f,d,15);
    depth=Infinity;
    if(!axis(0,3)||!axis(9,12))return false;
    for(let i=0;i<9;i+=3)for(let j=9;j<18;j+=3)if(!axis(i,j))return false;
    if(!Number.isFinite(depth))return false;
    classify();
    if(stitched&&depth<1e-10)return false;
    // Parallel coplanar panels need the in-plane edge normals as well.
    if(depth<1e-8){
      const x=nx,y=ny,z=nz;
      edges[18]=x;edges[19]=y;edges[20]=z;
      for(let i=0;i<18;i+=3)if(!axis(i,18))return false;
    }
    const padding=local?(depth<rounding?.000004:.00019):margin;
    const move=Math.min(.004,(depth+padding)*.501);
    if(move<1e-6)return false;
    if(iteration<0)return true; // read-only convergence check
    if(iteration>=2){
      for(const j of [a,b,c])diffuse(j,move*.33);
      for(const j of [d,e,f])diffuse(j,-move*.33);
    }
    push(a,move);push(b,move);push(c,move);
    push(d,-move);push(e,-move);push(f,-move);
    return true;
  }
  // Traverse the full grid once. Revisit the small contact neighbourhood
  // until clear, rebuilding every ten passes for deep folds that change cells.
  const changed=new Int32Array(p.length);
  let used=0;
  function pass(iteration){
    const verify=iteration<0;
    if(!iteration){
      head.fill(-1);changed.fill(-1);used=0;
      moved.fill(0);movedCount=0;
    }
    let contacts=0;
    for(let i=0;i<count;i++){
      const k=3*i,A=tri[k],B=tri[k+1],C=tri[k+2],t=k*2;
      if(verify){
        if(!moved[A]&&!moved[B]&&!moved[C])continue;
      }else if(iteration&&Math.max(changed[A],changed[B],changed[C])<iteration-1)continue;
      const x=bounds[t]=Math.min(p[A],p[B],p[C])-margin;
      const y=bounds[t+1]=Math.min(p[A+1],p[B+1],p[C+1])-margin;
      const z=bounds[t+2]=Math.min(p[A+2],p[B+2],p[C+2])-margin;
      const X=bounds[t+3]=Math.max(p[A],p[B],p[C]);
      const Y=bounds[t+4]=Math.max(p[A+1],p[B+1],p[C+1]);
      const Z=bounds[t+5]=Math.max(p[A+2],p[B+2],p[C+2]);
      const bx=Math.floor(X*scale),by=Math.floor(Y*scale),bz=Math.floor(Z*scale);
      generation=(generation+1)>>>0;
      if(!generation){stamp.fill(0);generation=1;}
      for(let v=offsets[i];v<offsets[i+1];v+=2){
        const word=entries[v];stamp[word]=generation;seen[word]=entries[v+1];
      }
      for(let r=Math.floor(z*scale);r<=bz;r++)for(let s=Math.floor(y*scale);s<=by;s++)
        for(let u=Math.floor(x*scale);u<=bx;u++){
          const bin=hash(u,s,r);
          for(let n=head[bin];n!==-1;n=next[n]){
            const word=block[n],base=word<<5;
            let active=bits[n];
            if(stamp[word]===generation){
              active&=~seen[word];
              if(!active)continue;
              seen[word]|=active;
            }else{stamp[word]=generation;seen[word]=active;}
            // The previous grid inserted one link per face in ascending
            // order. Visit the highest set bit first to recover that order.
            while(active){
              const bit=31-Math.clz32(active);
              active^=1<<bit;
              const j=base+bit,q=6*j;
              if(verify&&j>i){
                // A later untouched face is already in the grid. In the full
                // scan it would be the query, with the *earlier* lower corner
                // stored as Float32. Use only that side of the bounds here.
                // Stale entries for a later moved face may cause extra probes,
                // never a correction. It will also be reinserted in its turn.
                if(bounds[q+3]<bounds[t]||bounds[q+4]<bounds[t+1]||bounds[q+5]<bounds[t+2])continue;
                if(test(j*3,k,-1))return pass(0);
                continue;
              }
              // Most candidates share a cell but miss on different axes.
              // Reduce all six strict comparisons to one branch, preserving
              // the stored Float32 bounds and inclusive touching faces.
              if((X<bounds[q])|(x>bounds[q+3])|(Y<bounds[q+1])|(y>bounds[q+4])|
                 (Z<bounds[q+2])|(z>bounds[q+5]))continue;
              if(test(k,j*3,iteration)){
                if(verify)return pass(0);
                changed[a]=changed[b]=changed[c]=changed[d]=changed[e]=changed[f]=iteration;
                if(escaped)return contacts+1;
                contacts++;
              }
            }
          }
          if(iteration>0)continue;
          const first=head[bin],word=i>>>5;
          if(first!==-1&&block[first]===word){bits[first]|=1<<i;continue;}
          if(used===next.length){
            const links=new Int32Array(used*2),ids=links.slice(),flags=links.slice();
            links.set(next);ids.set(block);flags.set(bits);next=links;block=ids;bits=flags;
          }
          next[used]=first;head[bin]=used;block[used]=word;bits[used++]=1<<i;
        }
    }
    return contacts;
  }
  return function resolve(passes=3,refit){
    let count=0,least=Infinity;
    initial.set(p);
    // A crease can need a smoother starting shape. Roll back the first
    // attempt entirely before trying that shape. Never propagate a failed
    // correction into the skin or into the next display sample.
    const retries=refit?refits.length-1:0;
    for(let attempt=0;attempt<=retries;attempt++){
      // Deeper fits re-establish limb support before the last few
      // relaxation passes. Bound each attempt relative to that clean fit.
      if(attempt)refit(refits[attempt],attempt>=4,attempt===4||attempt>6,attempt>6);
      budget=attempt<3?.03**2:.05**2;
      seed.set(p);
      escaped=false;
      for(let i=0;i<passes;i++){
        // Clean-clean pairs have the same positions and cell membership
        // as the last full scan. Reinsert all faces with any moved corner
        // into that grid, testing both orders against the original cells.
        // A possible correction always reruns the full pass in its original
        // order. Dense edits go directly to that pass.
        const hits=pass(i%10)||(i%10!==0?pass(movedCount*32<tri.length/3?-1:0):0);
        if(!hits)return count;
        // Compare full-grid passes only. A nearly untangled panel is
        // preferable to rolling every section back to a folded seed.
        if(refit&&!escaped&&i%10===0&&hits<least){
          least=hits;
          best.set(p);
        }
        count+=hits;
        if(escaped||(attempt===0&&refit&&count>192))break;
      }
      if(!escaped&&attempt===retries)break;
      p.set(attempt===retries?seed:initial);
    }
    if(least<Infinity)p.set(best);
    return count;
  };
}
