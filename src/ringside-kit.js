// src/ringside-kit.js
// Optional on new local singles only. Fixed stage objects retain their
// identities. A loose section has its own dimensions, grip and lifecycle.
export const ringsidePolicy="ringside-v1";
export const ringside=m=>m?.version===39 && m.options?.mode==="singles" &&
  m.options.ringside===ringsidePolicy;

function part(family,name,height,width,depth,mass,grip,speed,release,x,z){
  const rx=width/2,rz=depth/2;
  return Object.freeze({family,name,height,rx,rz,portable:true,uses:2,
    bonus:Math.round(4+mass*.4),x,z,
    profile:Object.freeze({mass,grip,speed,release,radius:Math.min(.36,rx+.045)})});
}

export const sections=Object.freeze({
  ladder:part("ladder","Folding ladder",1.22,.50,.18,8,.86,7.1,12,-5.2,3.6),
  case:part("case","Road case",.63,.64,.43,9,.57,6.9,13,5.5,3.5),
  door:part("door","Cabinet door",1.02,.57,.11,6,.72,7.8,10,-5.4,-2.3),
  railPanel:part("rail","Rail section",.91,.70,.13,8,.76,7.3,12,5.4,-2.25),
  stepTread:part("steps","Step unit",.56,.66,.50,10,.50,6.6,14,-2,5.35),
  monitor:part("speaker","Stage monitor",.69,.55,.42,7,.63,7.5,11,2,5.35),
  slats:part("pallet","Pallet section",.91,.65,.16,5,.71,8.1,10,0,3.32)
});

export const gearFamily=kind=>Object.hasOwn(sections,kind)?sections[kind].family:kind;

export function stageSections(m){
  if(!ringside(m)||!["yard","underground"].includes(m.options.venue))return;
  for(const [kind,{x,z,uses}] of Object.entries(sections))
    m.objects.push({kind,x,z,uses,outside:false,owner:null,brokenAt:null});
}
