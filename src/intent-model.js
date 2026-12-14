// src/intent-model.js
// Small Bayesian filters use committed motion only; controls are not evidence.
const clamp=x=>Math.max(0,Math.min(1,x));
const standing=new Set(["ready","attack","stun","taunt","dodge","jump"]);
const bayes=(old,ratio)=>{
  const prior=.82*(old??.25)+.18*.25;
  return prior*ratio/(1-prior+prior*ratio);
};
const rivals=(m,f)=>m.players.filter(p=>p!==f && !p.eliminated &&
  !(m.options.mode==="tag" && p.slot%2===f.slot%2));
export function observeVisible(m) {
  if(m.version<31 || m.options.intentPolicy==="classic" || m.tick%4)return;
  for(const f of m.players) {
    const prior=f.intentMemory??[];
    f.intentMemory=rivals(m,f).map(p=>{
      const old=prior.find(row=>row.slot===p.slot),dx=f.x-p.x,dz=f.z-p.z,d=Math.hypot(dx,dz)||1;
      const velocity=(p.vx*dx+p.vz*dz)/d;
      const newAttack=p.mode==="attack" && p.actionInstance!==old?.instance;
      const closeAttack=newAttack && m.tick-(old?.attackAt??-100)<38;
      return {slot:p.slot,t:m.tick,instance:p.actionInstance,
        attackAt:newAttack?m.tick:old?.attackAt??-100,
        rush:bayes(old?.rush,velocity>1.8?3.5:velocity<-.5?.3:p.mode==="attack"?1.5:.72),
        retreat:bayes(old?.retreat,velocity<-1.2?3.3:velocity>.6?.3:.7),
        shell:bayes(old?.shell,p.guard?3.1:p.mode==="attack"?.36:.8),
        pace:bayes(old?.pace,closeAttack?3.2:newAttack?1.2:.8),
        observations:Math.min(60,(old?.observations??0)+1)};
    });
  }
}
export function selectTarget(m,f,input={}) {
  const candidates=rivals(m,f).filter(p=>p.mode!=="apron" && p.mode!=="ropehang");
  const locked=["attack","grip","held","throw","thrown","carrier","carried","grounded","grounding"].includes(f.mode);
  const target=locked && candidates.find(p=>p.slot===f.target);
  if(target)return target;
  if(!candidates.length)return null;
  const mag=Math.hypot(input.x??0,input.z??0),called=mag>=.48;
  const ranked=candidates.map(p=>{
    const dx=p.x-f.x,dz=p.z-f.z,d=Math.hypot(dx,dz)||.001;
    const face=(dx*Math.sin(f.angle)+dz*Math.cos(f.angle))/d;
    const aim=called?((input.x??0)*dx+(input.z??0)*dz)/(mag*d):0;
    const prior=p.slot===f.intentTarget?1.45:1;
    // Surface and actual availability dominate the soft directional prior.
    const legal=p.outside===f.outside?1:.035;
    const reachable=standing.has(p.mode) || p.mode==="down"?1:.22;
    const weight=prior*legal*reachable*Math.exp(-.85*d+.5*face+(called?3*aim:0));
    return {p,weight};
  }).sort((a,b)=>b.weight-a.weight || a.p.x-b.p.x || a.p.z-b.p.z || a.p.id.localeCompare(b.p.id));
  const total=ranked.reduce((n,row)=>n+row.weight,0),best=ranked[0];
  f.intentTarget=best.p.slot;
  f.intentRead=f.intentMemory?.find(row=>row.slot===best.p.slot)??null;
  if(input.act)f.intentChoice={at:m.tick,target:best.p.slot,category:input.requestedAct??input.act,
    confidence:total?best.weight/total:1,reason:called?"direction":"range-and-facing",policy:1};
  return best.p;
}

// Give visible retreat/rush a reaction delay, then choose legal space or guard.
// The ordinary CPU policy keeps the other states, throws and finish decisions.
export function observedCounter(m,f,p) {
  if(m.version<31 || m.options.intentPolicy==="classic" || m.options.mode==="training" ||
    f.mode!=="ready" || !p || f.outside!==p.outside || f.stamina<10)return;
  const read=f.intentMemory?.find(row=>row.slot===p.slot);
  const required={rookie:6,normal:4,hard:3}[m.options.difficulty]??4;
  if(!read || read.observations<required || m.tick-read.t>5 || m.tick%12)return;
  const dx=p.x-f.x,dz=p.z-f.z,d=Math.hypot(dx,dz)||1;
  if(read.rush>.68 && d<2.15 && ["ready","attack"].includes(p.mode)) {
    f.counterRead={t:m.tick,target:p.slot,kind:"rush",confidence:read.rush};
    return {guard:true,x:-dz/d*.26,z:dx/d*.26};
  }
  if(read.retreat>.67 && d>1.25 && d<4.3) {
    const lead=.12,tx=dx+p.vx*lead,tz=dz+p.vz*lead,n=Math.hypot(tx,tz)||1;
    f.counterRead={t:m.tick,target:p.slot,kind:"retreat",confidence:read.retreat};
    return {x:tx/n,z:tz/n,run:d>2.6};
  }
}
