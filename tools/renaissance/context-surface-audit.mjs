import {strikePlan,liftPlan} from './context-surfaces.mjs';

const point=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
const visible=p=>point(p)&&p.every(n=>Math.abs(n)<=1);
const pair=(a,check)=>Array.isArray(a)&&a.length===2&&a.every(check);
const index=n=>Number.isSafeInteger(n)&&n>=0;
const close=(a,b)=>Number.isFinite(a)&&Math.abs(a-b)<1e-8;

// Joint targets are determined independently of the nearest samples. A
// missing candidate cannot be hidden by a different, better fitting limb.
export function checkPatches(plan,measurements,tick){
  if(!plan?.length||!Array.isArray(measurements)||measurements.length!==plan.length)return null;
  let peak=0;
  for(const [i,{from,to}] of plan.entries()){
    const group=measurements[i];
    if(!Array.isArray(group)||group.length!==to.length)return null;
    let smallest=Infinity;
    for(const [j,m] of group.entries()){
      if(!m||m.tick!==tick||m.from!==from||m.to!==to[j]||
        !pair(m.vertices,n=>index(n)&&n>0)||!pair(m.indices,index)||!pair(m.worldM,point)||
        !pair(m.ndc,point)||m.gapM<0||
        !close(m.gapM,Math.hypot(...m.worldM[0].map((x,k)=>x-m.worldM[1][k]))))return null;
      if(m.ndc.every(visible))smallest=Math.min(smallest,m.gapM);
    }
    peak=Math.max(peak,smallest);
  }
  return Number.isFinite(peak)?peak:null;
}

export function landingGap(landing,tick,floor){
  if(!landing||landing.tick!==tick||![0,-.67].includes(floor)||landing.floor!==floor||
     !Array.isArray(landing.samples)||landing.samples.length!==4)return null;
  let low=Infinity;
  for(const [i,joint] of ['pelvis','chest','leftUpperArm','rightUpperArm'].entries()){
    const s=landing.samples[i];
    if(s?.joint!==joint||!index(s.index)||!index(s.vertices)||!s.vertices||!point(s.worldM)||
        !point(s.ndc)||!close(s.heightM,s.worldM[1]-floor))return null;
    if(s.heightM<-.05)return s.heightM;
    if(visible(s.ndc))low=Math.min(low,s.heightM);
  }
  return Number.isFinite(low)?low:null;
}

const mm=d=>d===null?null:Math.round(d*1000);
export function contextSurface(card,p,r){
  const {event}=p.actual;
  const held=reason=>({status:'held',reason});
  const observed=(kind,gap,more)=>({kind,status:gap!==null&&gap<=.1?'observed':'held',peakMm:mm(gap),...more});
  if(event.type==='throw'&&event.outcome==='hit'){
    const {lift}=r,load=p.shots.find(s=>s.phase==='load')?.tick;
    const start=r.frames[p.start-p.first],frame=r.frames[load-p.first];
    if(!lift||!load||lift.tick!==load||frame?.tick!==load||start?.action!==card.id||
      frame.action!==card.id||frame.instance!==lift.instance||start.instance!==lift.instance||
      frame.modes[card.seat]!=='throw'||frame.support?.length!==2)return held('load');
    const gap=checkPatches(liftPlan(card.id,lift.lead),lift.patches,load);
    const landing=landingGap(r.contact?.landing,p.at,p.actual.floor);
    const row=observed('lift',gap,{landingMm:mm(landing)});
    if(landing===null||landing<-.05||landing>.1)Object.assign(row,held('landing'));
    if(frame.support.some(n=>!Number.isFinite(n)||n<0||n>100))Object.assign(row,held('grip'));
    return row;
  }
  if(['grip-counter','carry-escape'].includes(p.reply)&&event.type==='reversal')
    return {status:'denied',kind:p.reply};
  if(!['hit','block'].includes(event.outcome))return held('separate-outcome');
  const strike=r.contact?.strike;
  if(!strike?.intent)return held('strike');
  const plan=strikePlan(card,event,strike.intent);
  if(!plan)return held('unsupported-patch');
  return observed('strike',checkPatches(plan,strike.patches,p.at));
}
