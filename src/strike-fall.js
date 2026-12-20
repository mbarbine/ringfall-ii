import {strikeFallContactAge} from "./fall-surface.js";
// src/strike-fall.js
// Deterministic local strike response; no damage, random draw or render clock.
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const num=(x,d=0)=>Number.isFinite(x)?x:d;
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
export function strikeFall(f,p,move,zone,cost,tick,contact=null){
  const facing=num(p.angle),dx=num(p.x)-num(f.x),dz=num(p.z)-num(f.z);
  const angle=Math.hypot(dx,dz)>.05?Math.atan2(dx,dz):num(f.angle,facing+Math.PI);
  const path=contact && Math.hypot(contact.pathX,contact.pathZ)>.08
    ? Math.atan2(contact.pathX,contact.pathZ):angle;
  const forward=Math.cos(path-facing),lateral=Math.sin(path-facing);
  const leg=zone==='leg',sweep=leg&&/sweep|reap/.test(move.id),strength=clamp(num(move.knockdownStrength));
  const side=leg?(/^inside_(shin|reap)_kick$/.test(move.id)?1:-1):lateral<0?-1:1;
  const oldLeg=p.legHit,wear=oldLeg?.side===side?clamp(num(oldLeg.load)*clamp(1-(tick-num(oldLeg.t,tick))/225)):0;
  const fatigue=1-clamp(num(p.stamina,100)/86),speed=clamp(num(p.speed)/5);
  const reserve=clamp(num(p.poise,100),0,100);
  const loss=clamp(num(cost)*(contact?.balanceScale??1),0,100)*(leg?(sweep?.94:.67):zone==='body'?.88:1);
  const poise=Math.max(0,reserve-loss);
  const risk=clamp((100-poise)/100*.72+wear*.24+fatigue*.12+speed*.09+strength*.14+
    (contact?contact.unstable*.13+contact.hurt*.07+contact.wear*.08+contact.recent*.06:0));
  let kind=poise<36?'reel':poise<65?'stagger':'check';
  if(leg){
    if((sweep&&strength>=.45&&poise<=13&&risk>=.75)||(poise<=3&&wear>=.65&&strength>=.32)||(poise<=2&&wear>=.85&&strength>=.24))kind='fall';
    else if(poise<=17&&risk>=.73)kind='knees';
    else if(poise<=39&&risk>=.54)kind='knee';
  }else if(poise<=2&&(strength>=.24||num(p.hp,100)<35))kind='fall';
  if(contact){
    if(contact.exceptional && contact.fresh && poise<=62)kind='fall';
    else if(kind==='fall' && (contact.fresh || contact.quality<.60))kind=leg?"knees":"reel";
  }
  if(move.category==='finisher')kind='fall';
  // A cut removes support rather than applying the same backward body launch.
  // Side strikes keep their lane; rear strikes travel forward in victim space.
  let direction=forward>.55?'forward':forward<-.55?'backward':'side';
  if(leg&&direction==='backward')direction=sweep?'side':'forward';
  let axis=direction==='forward'?facing:direction==='backward'?facing+Math.PI:
    facing+(Math.abs(lateral)>.15?Math.sign(lateral):side)*Math.PI/2;
  if(contact && Math.cos(path-axis)>.46)axis+=clamp(wrap(path-axis),-.32,.32);
  const mode=kind==='knee'||kind==='knees'?'reel':kind;
  const duration={check:8,stagger:14,reel:21,fall:25}[mode];
  return {poise,fall:kind==='fall',mode,duration,kind,zone,side,angle,facing,axis:wrap(axis),groundFacing:wrap(axis+Math.PI),direction,risk};
}
export function supportCollapse(plan,age,duration){
  if(!plan||plan.kind==='fall'||!Number.isFinite(age)||!(duration>0)||age<=0||age>=duration)return null;
  const knee=plan.kind==='knee'||plan.kind==='knees',both=plan.kind==='knees';
  const u=age/duration,w=smooth(u/(knee?.49:.32))*(1-smooth((u-.49)/.51));
  const strength={check:.25,stagger:.52,reel:.75,knee:.9,knees:1}[plan.kind]??0;
  const pitch=(plan.direction==='backward'?-.16:plan.direction==='forward'?.24:.07)*strength*w;
  const roll=plan.direction==='side'?-Math.sin(plan.axis-plan.facing)*.26*strength*w:knee?plan.side*.10*w:0;
  return {w,knee,both,pitch,roll,drop:(both?.54:knee?.39:plan.zone==='leg'?.13:.06)*strength*w};
}
export function supportBoot(plan,age,duration,side,facing){
  const pose=supportCollapse(plan,age,duration);
  if(!pose?.knee)return null;
  const struck=side===plan.side,back=pose.both||struck;
  const z=(back?-.34:.18)*pose.w,x=side*.055*pose.w;
  const c=Math.cos(facing),s=Math.sin(facing);
  return {x:x*c+z*s,y:0,z:z*c-x*s,roll:back?-.18*pose.w:0,yaw:side*.08*pose.w,protect:pose.w,brace:pose.w};
}
// Down coordinates continue to mark the boots. The world head axis is fixed
// at contact; a forward fall catches on hands before rolling onto the back.
// The final orientation matches the established cover/mat/crawl convention.
export function directionalFall(plan,age,settleBy=36){
  settleBy=clamp(num(settleBy,36),24,36);
  if(!plan||plan.kind!=='fall'||!Number.isFinite(age)||age<0||age>=settleBy)return null;
  const u=smooth(age/strikeFallContactAge),initial=wrap(plan.facing-plan.groundFacing);
  if(plan.direction==='backward')return {u,hip:1-.868*u,z:-.998*u,pitch:-Math.PI/2*u,yaw:initial*(1-u),twist:0,prone:0,brace:0};
  const yaw=initial+wrap(Math.PI-initial)*smooth(age/14);
  const turnAt=Math.min(plan.direction==='side'?16:strikeFallContactAge,settleBy-6);
  const turn=smooth((age-turnAt)/(settleBy-turnAt));
  const prone=u*(1-turn),brace=smooth((age-6)/13)*(1-turn);
  return {u,hip:1-.868*u+.055*Math.sin(Math.PI*turn),z:-.998*u,pitch:Math.PI/2*u,yaw,twist:Math.PI*turn,prone,brace};
}
// A queued get-up is not a pose transition. Keep the recorded fall lane
// until the directional sampler finishes; matBody blends the actual rise.
export function directionalFallForPose(f,rules){
  if(rules<39||f.mode!=="down"||f.landed||f.matPlay)return null;
  const plan=f.downStrikeFall;
  return plan&&plan.direction!=="backward"?directionalFall(plan,f.age):null;
}
