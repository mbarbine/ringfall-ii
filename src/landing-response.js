// src/landing-response.js
import {impactSurface,landingContact,landingObstacle} from './material-impact.js';
import {venues} from './league.js';
import {smooth,clamp} from './support-map.js';

export const fallTicks=height=>60*Math.sqrt(2*Math.max(0,height)/9.81);
export const clearance=(height,age)=>Math.max(0,height-4.905*(age/60)**2);

// The leading shoulder takes the first load. Each paired spring transfers
// torque in both directions. Integrate the short response from contact so
// a replay seek has no dependency on the previous render or display rate.
export function recoil(age,mass,speed,material){
  let roll=0,hip=0,knee=0,height=0;
  const power=clamp(speed*Math.sqrt(100/Math.max(40,mass)),0,8);
  let a=power*.96*material.coupling,b=-.18*power,c=power*.73;
  let v=power*material.restitution;
  const damp=material.damping;
  for(let i=0;i<Math.min(108,2*age);i++){
    const dt=Math.min(1,2*age-i)/120;
    const spine=62*(roll-hip)+4.3*(a-b);
    const leg=34*(hip-knee)+2.8*(b-c);
    const brace=smooth((i-18)/31);
    a-=dt*(spine+roll*(86+brace*75)+a*damp);
    b+=dt*(.78*spine-.42*leg-hip*(63+brace*69)-damp*b);
    c+=dt*(leg-knee*(57+brace*68)-damp*c);
    roll+=dt*a;hip+=dt*b;knee+=dt*c;
    v-=dt*9.81;height+=v*dt;
    if(height<0){height=0;v=v<-.52?-v*material.restitution:0;}
  }
  const weight=1-smooth((age-33)/21);
  return {roll:clamp(roll,-.31,.31)*weight,hip:clamp(hip,-.22,.22)*weight,
    knee:clamp(knee,-.34,.34)*weight,height:Math.min(height,.13)*weight};
}

// The authored fall still owns the transition from upright to prone.
// Layer the off-axis recoil on top of its sagittal breakfall.
export function settleLanding(a,f,m){
  if(f.mode!=='down'||m.pin||f.wake||f.matPlay||f.crawl?.roll)return false;
  const drop=f.dropHeight!=null;
  const age=f.age-(drop?fallTicks(f.dropHeight):f.landed?0:24);
  if(age>=54||f.age>f.duration-16)return false;
  const hit=landingContact(m.events,f.slot,m.tick,f.age);
  if(!drop && !['throw','dive-hit'].includes(hit?.type))return false;
  const side=hit?.side||f.sell?.side||a.motion.lead;
  const v=venues[m.options.venue];
  const material=landingObstacle(m.events,hit)??impactSurface(v.floor,v.ring,f.outside);
  const speed=drop?Math.sqrt(2*9.81*f.dropHeight):3.45*hit.impulse;
  const air=age<0 && drop?Math.sin(Math.PI*f.age/fallTicks(f.dropHeight)):0;
  const r=recoil(Math.max(0,age),a.mass,speed,material);
  const lean=(r.roll+.18*air)*side;
  a.bones.chest.rotateY(lean);
  a.bones.pelvis.rotateY((r.hip-.09*air)*side);
  a.bones.head.rotateY(-.48*lean);
  for(const c of a.contacts){
    const lead=c.side===side;
    const bend=(lead?1:.36)*(.28*air+r.knee);
    c.leg.upper.rotateX(-bend);
    c.leg.lower.rotateX(bend*1.36);
    c.arm.upper.rotateZ(c.side*(lead?.38:1)*(.28*air+r.roll));
    c.arm.lower.rotateX(-.46*bend);
  }
  a.pivot.position.y+=r.height;
  return true;
}
