// Local navigation for the walkable showground. No simulation or save state.
export const groundBounds=Object.freeze({minX:-17,maxX:17,minZ:-15,maxZ:15});
const {minX,maxX,minZ,maxZ}=groundBounds;
const width=maxX-minX+1,height=maxZ-minZ+1;
const steps=[[0,-1],[1,0],[0,1],[-1,0]];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const inside=({x,z})=>x>=minX&&x<=maxX&&z>=minZ&&z<=maxZ;
const isPoint=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z);
const index=({x,z})=>(z-minZ)*width+x-minX;
const point=i=>({x:i%width+minX,z:Math.floor(i/width)+minZ});

export function groundPlan(goal,blocked) {
  if(!isPoint(goal)||!inside(goal)||blocked(goal.x,goal.z)) return ()=>null;
  // Conservative routing clearance on top of existing movement collisions.
  const clear=(x,z)=>inside({x,z})&&!blocked(x,z)&&!blocked(x-.16,z)&&!blocked(x+.16,z)&&
    !blocked(x,z-.16)&&!blocked(x,z+.16)&&!blocked(x-.113,z-.113)&&!blocked(x+.113,z-.113)&&
    !blocked(x-.113,z+.113)&&!blocked(x+.113,z+.113);
  function segment(a,b,test=clear) {
    const samples=Math.max(1,Math.ceil(distance(a,b)/.18));
    for(let j=0;j<=samples;j++){
      const t=j/samples;
      if(!test(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t))return false;
    }
    return true;
  }
  function adjacent(p,test) {
    return [...new Set([Math.floor(p.x),Math.ceil(p.x)])].flatMap(x=>
      [...new Set([Math.floor(p.z),Math.ceil(p.z)])].map(z=>({x,z})))
      .filter(q=>inside(q)&&clear(q.x,q.z)&&segment(p,q,test))
      .sort((a,b)=>distance(p,a)-distance(p,b)||index(a)-index(b));
  }
  // Build once per selected gate. Each walking update only traces that field.
  const toward=new Int32Array(width*height).fill(-2);
  const depth=new Int16Array(width*height);
  const queue=[];
  for(const a of adjacent(goal)) {const i=index(a);toward[i]=-1;queue.push(i);}
  for(let head=0;head<queue.length;head++){
    const i=queue[head],p=point(i);
    for(const [dx,dz] of steps){
      const q={x:p.x+dx,z:p.z+dz};
      if(!inside(q))continue;
      const n=index(q);
      if(toward[n]!==-2||!segment(p,q))continue;
      toward[n]=i;depth[n]=depth[i]+1;queue.push(n);
    }
  }
  return from=>{
    if(!isPoint(from)||!inside(from)||blocked(from.x,from.z))return null;
    const margin=clear(from.x,from.z)?clear:(x,z)=>!blocked(x,z);
    if(segment(from,goal,margin))return [goal];
    const entries=adjacent(from,margin).filter(p=>toward[index(p)]!==-2);
    entries.sort((a,b)=>(depth[index(a)]+distance(from,a))-(depth[index(b)]+distance(from,b))||index(a)-index(b));
    if(!entries.length)return null;
    const raw=[];
    for(let n=index(entries[0]);n>=0;n=toward[n])raw.push(point(n));
    raw.push(goal);
    const route=[];
    for(let current=from,i=0;i<raw.length;){
      const test=i===0?margin:clear;
      let next=i;
      while(next+1<raw.length&&segment(current,raw[next+1],test))next++;
      current=raw[next];
      if(distance(route.at(-1)??from,current)>.001)route.push(current);
      i=next+1;
    }
    return route;
  };
}

export function groundRouteDistance(start,route) {
  if(!route)return null;
  let meters=0,from=start;
  for(const to of route){meters+=distance(from,to);from=to;}
  return meters;
}
