// src/predictive-combat.js
// Local advisory decisions only. The recorded command and existing move authority
// remain the sole source of action starts, damage, contact and replay outcomes.
import {rushBook} from './breakneck.js';
import {opening} from './crossfire.js';
import {rushInterception,allowRushInterception} from './interception.js';
const finite=(...v)=>v.every(Number.isFinite);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const missed=new Set(['miss','short','evade']);
const safeMotion=p=>p?.mode==='ready'&&!p.eliminated&&!p.wire&&!p.flight&&!p.airFrom&&
  !p.whip&&!p.launch&&!p.cross&&!p.spillLanding&&finite(p.x,p.z,p.vx,p.vz)&&Math.hypot(p.vx,p.vz)<=7;

// A recent visible miss is evidence, not a free counter. The scheduler may
// permit a continuation before the full clip ends, so use its earlier deadline.
export function opponentWindow(m,f,p){
  if(!p||!f||p.outside!==f.outside||p.eliminated)return null;
  const attacking=p.mode==='attack';
  const completion=attacking&&finite(p.duration,p.age)&&p.age>=0?Math.max(0,p.duration-p.age):null;
  const release=completion!=null&&finite(p.continueAt)?Math.max(0,Math.min(completion,p.continueAt-p.age-1)):null;
  const reply=Array.isArray(m.events)?opening(m,f,p):null;
  if(!reply||reply.blocked||reply.ticks<=0)return attacking?{kind:'attack',completion,release,recoveryTicks:0}:null;
  const e=m.events.findLast(e=>e.outcome&&(e.attacker===f.slot||e.defender===f.slot||e.attacker===p.slot||e.defender===p.slot));
  if(!e||e.attacker!==p.slot||e.defender!==f.slot||!missed.has(e.outcome)||e.t>m.tick||
     e.type!=='miss')return attacking?{kind:'attack',completion,release,recoveryTicks:0}:null;
  const stationary=attacking&&p.action===e.move&&finite(p.actionStartedAt,p.vx,p.vz)&&
    e.t>=p.actionStartedAt&&Math.hypot(p.vx,p.vz)<=.05&&!p.hit&&!p.confirmed&&!p.guard&&
    !p.flight&&!p.airFrom&&!p.wire&&!p.stepIn?.drive&&!p.launch&&!p.rack&&!p.matPlay&&!p.commit;
  return {kind:'whiff',completion,release,replyTicks:reply.ticks,recoveryTicks:stationary?release??0:0};
}

// Capture actual local opponent velocities at simulation ticks, not render
// frames. Bounded WeakMap storage: one match, one rival, at most 13 samples.
export function createOpponentMotionTracker(){
  const history=new WeakMap();
  const compatible=(s,p)=>s.slot===p.slot&&s.outside===p.outside&&s.instance===p.actionInstance;
  const sample=(m,p)=>({t:m.tick,slot:p.slot,outside:p.outside,instance:p.actionInstance,
    x:p.x,z:p.z,vx:p.vx,vz:p.vz});
  function observe(m,p){
    if(!m||!Number.isSafeInteger(m.tick))return;
    if(!safeMotion(p)){history.delete(m);return;}
    const now=sample(m,p);
    let rows=history.get(m)??[],last=rows.at(-1);
    if(last&&(!compatible(last,p)||now.t<last.t||now.t-last.t>12||
       Math.hypot(now.x-last.x,now.z-last.z)>7*Math.max(1,now.t-last.t)/60+.18))rows=[];
    if(rows.at(-1)?.t===now.t)return;
    rows.push(now);history.set(m,rows.filter(s=>now.t-s.t<=12).slice(-13));
  }
  function read(m,p){
    if(!m||!safeMotion(p)||!Number.isSafeInteger(m.tick))return null;
    const rows=history.get(m)??[],last=rows.at(-1);
    if(!last||!compatible(last,p)||m.tick<last.t||m.tick-last.t>2)return null;
    const prior=rows.find(s=>compatible(s,p)&&m.tick-s.t>=4&&m.tick-s.t<=12);
    if(!prior)return null;
    const dt=(m.tick-prior.t)/60;
    if(Math.hypot(p.x-prior.x,p.z-prior.z)>7*dt+.18)return null;
    let ax=(p.vx-prior.vx)/dt,az=(p.vz-prior.vz)/dt;
    const mag=Math.hypot(ax,az);
    if(!finite(ax,az)||mag>30)return null; // discontinuity, not reliable acceleration
    if(mag>12){ax*=12/mag;az*=12/mag;}
    return {ax,az,samples:m.tick-prior.t};
  }
  return {observe,read};
}

function recentMoves(m,f,p){
  const events=(m.events??[]).filter(e=>e.attacker===f.slot&&e.defender===p.slot&&
    typeof e.move==='string'&&e.outcome&&m.tick-e.t>=0&&m.tick-e.t<=180).slice(-3).map(e=>e.move);
  return events.length?events:(f.recentStrikes??[]).slice(-3);
}

export function selectAssistedRush(m,f,p,input,venue,earlyRoute,gap,minGap,acceleration=null){
  const primary={...input,act:input.act==='kick'?'kung':'smack'};
  const id=earlyRoute(m,f,p,primary);
  if(!id)return null;
  const window=opponentWindow(m,f,p);
  const context={window};
  const allowed=allowRushInterception(f,p,id,venue,gap,minGap,context);
  // Deliberate directions, advanced commands and uncertain inputs keep their
  // native route. Only a truly centered ordinary strike may infer a lane.
  if(Math.hypot(input.x??0,input.z??0)>=.05||!Object.hasOwn(rushBook,id))return allowed?primary:null;
  const history=recentMoves(m,f,p);
  if(!history.includes(id)&&!acceleration&&window?.kind!=='whiff')return allowed?primary:null;
  const dx=p.x-f.x,dz=p.z-f.z,d=Math.hypot(dx,dz);
  if(!finite(dx,dz)||d<.001)return allowed?primary:null;
  const ux=dx/d,uz=dz/d;
  // Use an existing cross-lane route, never manufacture a new move. The
  // generated lane is recorded as the translated command, not hidden state.
  const lateral=uz*(p.vx??0)-ux*(p.vz??0),side=lateral<-.05?-1:1;
  const alternate={...primary,x:(ux+side*.8*uz)/Math.hypot(1,.8),
    z:(uz-side*.8*ux)/Math.hypot(1,.8)};
  const altId=earlyRoute(m,f,p,alternate);
  const options=[[primary,id],[alternate,altId]].filter(([,move])=>Object.hasOwn(rushBook,move));
  const evaluated=[];
  for(const [cmd,move] of options){
    if(!allowRushInterception(f,p,move,venue,gap,minGap,context))continue;
    const forecast=rushInterception(f,p,move,venue,context);
    if(!forecast){if(cmd===primary)evaluated.push({cmd,move,score:-100,unknown:true});continue;}
    const predicted=acceleration?rushInterception(f,p,move,venue,{...context,acceleration}):forecast;
    if(acceleration&&(!predicted||predicted.status==='unlikely'||gap>2.1&&predicted.contactTicks<2))continue;
    const ticks=Math.min(forecast.contactTicks,predicted?.contactTicks??forecast.contactTicks);
    if(cmd!==primary&&ticks<2)continue;
    const [,,wind,,,cost]=rushBook[move];
    const reply=window?.kind==='whiff'&&wind+2<=window.replyTicks?2:0;
    const repeat=history.reduce((n,old,i)=>n+(old===move?.toString()?(.35+i*.45):0),0);
    const score=ticks*2+reply-wind*.13-cost*.035-repeat+(cmd===primary?.25:0);
    evaluated.push({cmd,move,score,unknown:false});
  }
  evaluated.sort((a,b)=>b.score-a.score);
  return evaluated[0]?.cmd??null;
}
