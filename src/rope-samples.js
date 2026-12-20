// src/rope-samples.js
// Scope fitted joint samples to one presentation pass, not a simulation tick.
export function createRopeSampleCache(createPoint){
  const rigs=new WeakMap();
  return (actor,name)=>{
    let points=rigs.get(actor);
    if(!points){points=new Map();rigs.set(actor,points);}
    if(points.has(name))return points.get(name);
    const bone=actor.bones[name];
    const point=bone?bone.getWorldPosition(createPoint()):null;
    points.set(name,point);
    return point;
  };
}

// Each span owns its latest recorded rebound, even during simultaneous loads.
export function ropeReboundContact(m,edge,plane){
  for(let i=m.events.length-1;i>=0;i--){
    const c=m.events[i].contact;
    if(c?.kind!=='rebound')continue;
    const age=m.tick-c.t;
    if(Number.isFinite(age)&&age>=0&&age<14&&Math.abs(c[edge]-plane)<.6)return c;
  }
  return null;
}
