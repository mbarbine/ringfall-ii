// src/arena-context-calls.js
// Offer native traversal and dive commands; the simulation retains every outcome.
import {venues,moves} from './league.js';
import {contextualChoice} from './context-command.js';
import {crossing,crossingPlan,inStride} from './running.js';
import {perchedDive} from './direct-routes.js';
import {apronWindow,DT} from './simulation.js';
import {gripTicks} from './chain.js';
import {engaged} from './grip-policy.js';
import {heldPiece} from './environment.js';
import {matOption} from './mat-exchange.js';
import {previewContextTarget} from './context-target.js';
import {readyStamina,neutralReadyTravel} from './context-readiness.js';
import {ownsPerchReach} from './perch-reach.js';
import {contactEnd} from './exchange.js';
import {tableOnFloor,cutsTable} from './table.js';

const call=(name,act,x=0,z=0,guard=false,run=false)=>({name,command:{act,x,z,guard,run}});
const diveActions=['punch','kick','jump','grapple'];
const flipActions=['punch','kick','grapple'];
const flipNames={aerial_elbow:'Flip elbow',aerial_kick:'Flip kick',frog_splash:'Flip splash'};
const flipMoves={punch:'aerial_elbow',kick:'aerial_kick',grapple:'frog_splash'};
const diveTargets=new Set(['ready','attack','stun','taunt','dodge','jump','down','perched']);
const active=(m,f,p)=>m.version>=39&&m.phase==='live'&&!m.result&&!m.pin&&!m.lock&&
 !m.standCount&&!m.intermission&&f&&p&&f!==p&&!f.eliminated&&!p.eliminated&&
 [f.x,f.z,p.x,p.z].every(Number.isFinite);
const onPost=(f,v)=>!f.outside&&Math.abs(f.x)>v.x-.65&&Math.abs(f.z)>v.z-.65;
const ownsAction=f=>f.wire||f.surge||f.commit||f.inside||f.haul||f.rack||f.matPlay||
 f.groundPress||f.afterThrow;
const ropeLine=f=>f.ropeLine&&['x','z','nx','nz'].every(k=>Number.isFinite(f.ropeLine[k]));
const ropeTransition=f=>['over-rope','climb-in','spilling'].includes(f.mode);
const pullName='Pull off ropes';
const perchReachEnd=Math.floor(contactEnd(moves.grapple_miss)*60)+1;
const validInstance=n=>Number.isSafeInteger(n)&&n>=0;

function perchPull(m,f){
 const option=call(pullName,'grapple'),target=previewContextTarget(m,f,option.command);
 const redirect=f.guardContact,redirectAge=m.tick+1-(redirect?.t??-Infinity);
 if(!target||target.mode!=='perched'||target.eliminated||target.outside||f.outside||
    f.flight||heldPiece(m,f.slot)||!validInstance(f.actionInstance)||!validInstance(target.actionInstance)||
    ![target.age,target.duration].every(Number.isFinite)||target.age<0||target.age+1>=target.duration||
    !(readyStamina(m,f)>=10)||redirect?.redirect&&redirectAge>0&&redirectAge<=8)return null;
 // The explicit shortcut releases Guard and steering. Neutral braking can
 // only shorten this travel bound; a timed redirect is left to its own row.
 if(!(Math.hypot(f.x-target.x,f.z-target.z)+neutralReadyTravel(f)<=1.4)||
    tableOnFloor(m,f)&&cutsTable(m.table,f,target))return null;
 return option;
}

function incomingPerchReach(m,f){
 if(f.age+1>=f.duration)return null;
 return m.players.find(p=>!p.hit&&Number.isFinite(p.age)&&p.age>=0&&p.age<perchReachEnd&&
  ownsPerchReach(p.perchReach,p,f)&&!(tableOnFloor(m,p)&&cutsTable(m.table,p,f)));
}

// Ready movement occurs before command admission. Bound that single step
// conservatively so an inward climb cannot drift out of the corner band.
function stablePost(m,f,v,command){
 const moving=Math.hypot(command.x,command.z)>0;
 const walk=(m.options.movementTuning?.walkSpeed??(m.options.mode==='training'?2.8:3.08))*
  (.78+(f.stats?.speed??100)*.003);
 const margin=(Math.hypot(f.vx??0,f.vz??0)+(moving?walk:0))*DT;
 return Math.abs(f.x)>v.x-.65+margin&&Math.abs(f.z)>v.z-.65+margin;
}

// The guarded bank exposes existing whip commands after the tie has settled.
// A paid entry retains its zero-reserve release; no second charge is invented.
export function arenaGripCalls(m,f,p,guard=false){
 const v=venues[m.options?.venue];
 if(!guard||!active(m,f,p)||!v?.ring||f.mode!=='grip'||p.mode!=='held'||
    f.target!==p.slot||p.target!==f.slot||f.rear||f.outside||p.outside||
    f.inside||f.commit||f.haul||f.turnStart||f.wire||f.surge||heldPiece(m,f.slot))return null;
 const linked=engaged(m,f,p),next=m.tick+1;
 if(next<(f.gripReadyAt??0)||f.claspAt!=null&&next-f.claspAt<gripTicks(m)||
    f.duration&&(linked?f.age+1>f.duration:f.age+1>=f.duration)||!linked&&f.stamina<8)return null;
 return [call('Irish whip','grapple',0,0,false,true),
  call(m.options.mode==='royale'?'Over ropes':'Corner whip','corner')];
}

function diveInReach(f,p,id){
 const grounded=p.mode==='down'&&(id==='aerial_elbow'||id==='frog_splash');
 const x=p.x-(grounded?1.2*Math.sin(p.angle):0);
 const z=p.z-(grounded?1.2*Math.cos(p.angle):0);
 const range=Math.hypot(x-f.x,z-f.z),reach=moves[id].maximumRange;
 // Ringside dives must cross before contact; the existing flight uses a
 // strict range boundary for that transfer to the receiving floor.
 return Number.isFinite(range)&&(p.outside?range<reach:range<=reach);
}

// null leaves other contexts in charge; [] clears an owned transition's row.
export function arenaContextCalls(m,f,p,guard=false){
 const v=venues[m.options?.venue];
 if(!active(m,f,p)||!v?.ring)return null;
 if(f.mode==='apron')return ropeLine(f)&&apronWindow(Math.floor(f.age)+1)?
  [call('Pull back in','action')]:[];
 if(ropeTransition(f))return [];
 if(crossing(f)||f.airFrom)return [];
 if(f.mode==='perched'){
  if(f.outside||f.age+1>=f.duration)return [];
  return (guard?flipActions:diveActions).map(act=>{
   const option=call('',act,0,0,guard),target=previewContextTarget(m,f,option.command);
   if(!target||!diveTargets.has(target.mode))return null;
   const dive=perchedDive(m.version,f,target,option.command);
   // Guard+Kick becomes the same splash against a downed target. Keep the
   // dedicated Grab version instead of advertising two identical choices.
   if(guard&&dive.id!==flipMoves[act])return null;
   if(f.stamina<moves[dive.id].staminaCost||!diveInReach(f,target,dive.id))return null;
   return {...option,name:guard?flipNames[dive.id]:dive.label};
  });
 }
 if(f.mode!=='ready'||ownsAction(f)||f.launch||inStride(f)||p.wire)return null;
 const choices=[];
 if(onPost(f,v)){
  for(const climb of [call('Climb corner','action'),
   call('Climb corner','action',-Math.sign(f.x),-Math.sign(f.z))]){
   const target=previewContextTarget(m,f,climb.command);
   if(target&&!target.wire&&stablePost(m,f,v,climb.command)&&
      contextualChoice(m,f,target,climb.command).word==='Climb'){
    choices.push(climb);break;
   }
  }
 }
 const xSide=Math.abs(f.x)-v.x>Math.abs(f.z)-v.z;
 const direction=f.outside?-1:1;
 const traverse=call(f.outside?'Return to ring':'Exit ring','action',
  xSide?direction*Math.sign(f.x):0,xSide?0:direction*Math.sign(f.z));
 const expected=f.outside?'Return':'Exit';
 const target=previewContextTarget(m,f,traverse.command);
 if(target&&!target.wire&&!crossing(target)&&crossingPlan(f,v,traverse.command)&&
    contextualChoice(m,f,target,traverse.command).word===expected)choices.push(traverse);
 const pull=perchPull(m,f);
 if(pull)choices.push(pull);
 return choices.length?choices:null;
}

export function arenaContextAdvice(m,f,p,guard=false,aim={}){
 const v=venues[m.options?.venue];
 if(!active(m,f,p)||!v?.ring)return null;
 const grip=arenaGripCalls(m,f,p,guard);
 if(grip)return {cue:grip.map(c=>c.name).join(' · ')+' · Guard + Action for a takedown'};
 if(f.mode==='apron'&&ropeLine(f)){
  const open=apronWindow(Math.floor(f.age)+1);
  return {action:open?'Pull back in':'Wait',urgent:open,cue:open?'Apron · Pull back in now':
   f.age<21?'Apron · Hold on for the pull-in opening':'Apron · Pull-in opening passed'};
 }
 if(ropeTransition(f)&&ropeLine(f))return {cue:f.mode==='over-rope'?
  'Over the top rope · Watch for the pull-in opening':f.mode==='climb-in'?
  'Climbing back in · Regaining your footing':'Falling to ringside'};
 if(crossing(f))return {cue:f.mode==='ring-in'?'Entering the ring · Clearing the ropes':
  'Leaving the ring · Clearing the ropes'};
 // Straight misses release airFrom immediately. A receipt must belong to
 // this precise stun, not a previous dive or another player's landing.
 if(f.mode==='stun'&&f.actionStartedAt===m.tick-f.age&&m.events?.some(e=>
   e.type==='dive-miss'&&e.t===f.actionStartedAt&&e.slot===f.slot&&e.outcome==='miss'))
  return {cue:'Dive missed · Recovering the landing'};
 if(f.airFrom&&f.hit&&m.events?.some(e=>e.outcome==='block'&&e.move===f.action&&
    e.attacker===f.slot&&e.defender===f.target&&e.t>=f.actionStartedAt&&e.t<=m.tick))
  return {cue:'Dive blocked · Regain your footing'};
 if(f.airFrom)return {cue:f.airFrom.miss?'Dive missed · Recovering the landing':
  f.hit?'Dive landing · Recovering your footing':'Dive committed · Landing ahead'};
 if(f.mode==='perched'){
  const offers=arenaContextCalls(m,f,p,guard)?.filter(Boolean)??[],affordable=offers.length>0;
  const target=previewContextTarget(m,f,{act:'punch',x:0,z:0,guard,run:false})??p;
  if(incomingPerchReach(m,f))return {action:'Climb down',urgent:true,
   cue:'Opponent reaching for you · '+(affordable?'Choose a dive or climb down':'Action to climb down')};
  if(target.outside&&affordable)return {action:'Climb down',urgent:true,
   cue:'Dive to ringside · '+offers.map(c=>c.name).join(' · ')+' · Action to climb down'};
  return {action:f.age+1>=f.duration?'Wait':'Climb down',cue:affordable?
   (f.age<20?'Climbing · Choose a dive or climb down · Hold Guard for flips':
    guard?'Top rope · '+offers.map(c=>c.name).join(' · ')+' · Action to climb down':
    'Top rope · Choose a dive · Hold Guard for flips · Action to climb down'):
   f.age+1>=f.duration?'Climbing down · Regaining your footing':
   !diveTargets.has(target.mode)?'Top rope · Opponent occupied · Action to climb down':
   f.stamina<Math.min(...diveActions.map(act=>moves[perchedDive(m.version,f,target,{act}).id].staminaCost))?
    'Top rope · Low stamina · Climb down to recover':'Top rope · Target out of reach · Action to climb down'};
 }
 // The mat cue already explains both Grab and Action at the apron.
 // Keep the independent Return command available in the shortcuts.
 if(f.outside&&!p.outside&&p.mode==='down'&&matOption(m,f,p)?.axis)return null;
 const calls=arenaContextCalls(m,f,p,guard);
 if(!calls)return null;
 if(calls.some(c=>c.name===pullName)){
  const neutral=!guard&&!aim.guard&&!aim.run&&Math.hypot(aim.x??0,aim.z??0)===0;
  return {...(neutral?{grab:pullName}:{}),cue:calls.some(c=>c.name==='Climb corner')?
   'Corner · Climb for aerial attacks or pull the opponent off the ropes':
   'Opponent on the ropes · Pull off ropes to challenge the climb'};
 }
 return {cue:calls.some(c=>c.name==='Climb corner')?
  'Corner · Climb for aerial attacks'+(calls.some(c=>c.name==='Exit ring')?' or exit to ringside':''):
  f.outside?'Ringside · Return through the ropes':'At the ropes · Exit to ringside'};
}
