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

// The four sides share one event scan per draw. Keep the entire set of
// live contacts newest first so simultaneous and corner loads still work.
// Never cache across draws, even when a replay seeks within the same tick.
const unloaded=()=>null;
export function sampleRebounds(m){
  let active;
  for(let i=m.events.length-1;i>=0;i--){
    const c=m.events[i].contact;
    if(c?.kind!=="rebound")continue;
    const age=m.tick-c.t;
    if(age>=0 && age<14)(active??=[]).push(c);
  }
  if(!active)return unloaded;
  return (edge,plane)=>{
    for(const c of active)if(Math.abs(c[edge]-plane)<.6)return c;
    return null;
  };
}

// Each span owns its latest recorded rebound, even during simultaneous loads.
export function ropeReboundContact(m,edge,plane){
  return sampleRebounds(m)(edge,plane);
}
