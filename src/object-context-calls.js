// src/object-context-calls.js
import {chainOptions} from "./climb.js";
import {equipped,seatAvailable} from "./held-combat.js";
// Describe existing object commands without changing ownership, cost or contact.
import {equipment,heldPiece,loosePiece,landingAt,fixedBetween} from './environment.js';
import {envSwingMove,heldThrust} from './environment-moves.js';
import {objectProfiles} from './object-combat.js';
import {bodyOnTable,tableOnFloor,cutsTable} from './table.js';
import {landings,landingPath,selectLanding,releaseTick} from './carry.js';
import {fighters,moves,venues} from './league.js';
import {previewContextTarget} from './context-target.js';
import {readyStamina,neutralReadyTravel,readyTravel} from './context-readiness.js';
import {recoverBalance} from './impact.js';

const distance=(a,b)=>b?Math.hypot(a.x-b.x,a.z-b.z):Infinity;
const shortName=kind=>({chair:'Chair',bin:'Bin'})[kind]??equipment[kind]?.name??'Gear';
const surfaceName=kind=>kind==='table'?'Table':equipment[kind]?.name??'floor';
const option=(name,act,guard=false,extra={})=>({name,command:{act,x:0,z:0,guard,run:false},...extra});
const affordable=(m,call,f,cost)=>{
  const available=readyStamina(m,f,call.command.guard);
  return {...call,enabled:available>=cost,...(available<cost?
    {reason:'Needs '+cost+' stamina'+(call.command.guard?' plus Guard reserve':'')}:{})};
};

// Native Gear gives a downed wrestler priority even when a lift is unaffordable.
// A pickup caption must not promise that the same edge will select the prop.
export function objectLiftPriority(m,f,p){
  return p?.mode==='down'&&distance(f,p)<1.55&&f.outside===p.outside&&
    !(!p.landed&&p.age<13&&bodyOnTable(m,p))&&
    !(tableOnFloor(m,f)&&cutsTable(m.table,f,p))&&!fixedBetween(m,f,p);
}

function movingLiftOverlap(m,f,p){
  if(p?.mode!=='down'||f.outside!==p.outside)return false;
  const gap=distance(f,p),toward=((f.vx??0)*(p.x-f.x)+(f.vz??0)*(p.z-f.z))/(gap||1);
  if(toward<=0||gap>=1.55+toward/60)return false;
  // Neutral pickup still decelerates before admission. Wait out this narrow
  // boundary rather than promise either a pickup or a carry before it settles.
  return objectLiftPriority(m,{...f,x:p.x+(f.x-p.x)*1.54/gap,
    z:p.z+(f.z-p.z)*1.54/gap},p);
}

function downedRecoveryTarget(m,f,p){
  if(p?.mode!=='down'||m.players.findIndex(actor=>actor.slot===p.slot)>=
     m.players.findIndex(actor=>actor.slot===f.slot))return p;
  // Earlier seats recover before this fighter's command admission. Preview
  // that native displacement without writing the live reaction or position.
  const next={...p};
  recoverBalance(next,m.tick+1,m.version);
  return next;
}

function liftBoundary(m,f,p,travel){
  if(!travel||p?.mode!=='down'||f.outside!==p.outside)return false;
  const gap=distance(f,p);
  if(Math.abs(gap-1.55)>travel)return false;
  return objectLiftPriority(m,{...f,x:p.x+(f.x-p.x)*1.54/(gap||1),
    z:p.z+(f.z-p.z)*1.54/(gap||1)},p);
}

// The ready step can move both seats before Gear or Slam selects a carry.
// Withhold the shortcut at an unstable boundary where Gear could pick up a prop.
export function canOfferGroundLift(m,f,p,aim={}){
  if(f.mode!=='ready'||!objectLiftPriority(m,f,p)||p.wake||p.hp<=0||
     p.eliminated||p.age+1>=p.duration||m.tick<(p.matSafeUntil??0)||
     heldPiece(m,f.slot)||readyStamina(m,f,false,aim)<12)return false;
  const target=downedRecoveryTarget(m,f,p);
  return objectLiftPriority(m,f,target)&&!liftBoundary(m,f,target,readyTravel(m,f,aim));
}

function movingPickupOverlap(m,f,piece,travel=neutralReadyTravel(f)){
  // Reserve reach and the same closest object through the ready-step
  // movement bound; a nearby second prop must not inherit this label.
  if(!travel)return false;
  const gap=distance(f,piece);
  if(gap+travel>=1.25)return true;
  const other=loosePiece({...m,objects:m.objects.filter(o=>o!==piece)},f,Infinity);
  return !!other&&distance(f,other)-gap<=2*travel;
}

function carryContext(m,f){
  const p=m.players[f.target];
  if(p?.mode!=='carried'||p.target!==f.slot||p.eliminated||p.outside!==f.outside)return {calls:[]};
  const drain=(1/60)*(3.6+(fighters[p.id].physics.massKg/fighters[f.id].physics.massKg)*2.1);
  if(Math.floor(f.age)+1>=350||!f.gripCarry&&f.stamina<=drain)
    return {calls:[],cue:'Carry ending · Recover your stance'};
  let reserve=f.stamina;
  // Ordinary carries pay maintenance before the release at tick 38. Match
  // those subtractions exactly, including the final tick; paid ties are exempt.
  if(!f.gripCarry)for(let tick=Math.floor(f.age)+1;tick<=Math.max(releaseTick,Math.floor(f.age)+1);tick++)
    reserve=Math.max(0,reserve-drain);
  return {p,releaseReady:!!f.gripCarry||reserve>0};
}

function carryAim(m,f,rack=f.rack){
  const path=landingPath({...f,rack}),v=venues[m.options.venue];
  const x=f.x+Math.sin(f.angle)*1.74,z=f.z+Math.cos(f.angle)*1.74;
  const spill=v.ring&&path.spill&&!f.outside&&
    (Math.abs(f.x)>v.x-.65&&Math.abs(x)>v.x+.5||Math.abs(f.z)>v.z-.65&&Math.abs(z)>v.z+.5);
  // Only native spill lanes cross the apron. A path beyond the rope plane
  // alone must not promise contact with an object on the other surface.
  return surfaceName(landingAt(m,spill?x:path.x,spill?z:path.z,spill?true:f.outside,path.angle));
}

export function objectContext(m,f,p,guard=false,aim={}){
  if(m.version<39||m.phase!=='live'||m.result||m.pin||m.lock||m.standCount||m.intermission||
     !f||f.eliminated||!p||p.eliminated)return null;
  if(f.mode==='carrier'){
    const carry=carryContext(m,f);
    if(!carry.p)return carry;
    const bank=landings.slice(guard?4:0,guard?8:4);
    const queued=f.rack?.id;
    const describe=lane=>{
      const command=option('',lane.act,guard).command;
      const surface=carryAim(m,f,selectLanding(f,command));
      return option(moves[lane.id].displayName,lane.act,guard,{id:'carry:'+lane.id,
        hint:'Aim: '+surface+' · Steer the carry to change the landing',
        ...(!carry.releaseReady?{enabled:false,reason:'Not enough stamina to hold until release'}:{}),
        queued:queued===lane.id});
    };
    let calls=bank.map(describe);
    if(queued&&Math.floor(f.age)+1<=releaseTick){
      calls=calls.filter(call=>call.id!=='carry:'+queued).slice(0,3);
      calls.push(option('Cancel release','dodge',false,{id:'carry:cancel',hint:'Keep carrying; cancel the queued throw'}));
    }
    const surface=carryAim(m,f);
    return {calls,cue:!carry.releaseReady?'Low stamina · Carry will end before the release'+
      (queued?' · Dodge cancels the queued throw':''):queued?moves[queued].displayName+' queued · Aim: '+surface+' · Dodge cancels release':
      'Carry · Aim: '+surface+' · Choose a release · Hold Guard for alternate throws'};
  }
  const held=heldPiece(m,f.slot);
  if(held){
    const name=shortName(held.kind),key='object:'+held.kind;
    // Only the actually portable runtime objects have a release trajectory.
    if(!equipment[held.kind]?.portable||!objectProfiles[held.kind])return {calls:[]};
    const link=chainOptions(m,f,p,held);
    if(link){
      const move=link==='punch'?envSwingMove(held.kind,guard):heldThrust(m,held);
      const label=link==='punch'?(guard?'Overhead':'Swing'):'Shove';
      if(!moves[move])return {calls:[]};
      return {cue:name+' · Chain '+label.toLowerCase()+' or throw',calls:[
        affordable(m,option(label,link,guard,{id:key+':link'}),f,moves[move].staminaCost),
        affordable(m,option('Throw','throw',false,{id:key+':finish'}),f,moves.prop_throw.staminaCost)]};
    }
    if(f.mode!=='ready')return {calls:[],cue:f.mode==='attack'&&f.objectMove?.kind===held.kind?
      name+(f.objectMove.style==='throw'?' throw committed':' strike committed')+' · Recover before the next action':null};
    const sweep=envSwingMove(held.kind,false),close=envSwingMove(held.kind,true);
    if(equipped(m)){
      const drive=p && f.outside===p.outside && heldThrust(m,held),seat=seatAvailable(m,f,p,held);
      const shove=seat?'Seat & break':'Shove';
      const calls=[
        affordable(m,option(guard?'Overhead swing':'Swing','punch',guard,{id:key+':swing'}),f,moves[guard?close:sweep].staminaCost),
        affordable(m,option('Throw','throw',false,{id:key+':throw'}),f,moves.prop_throw.staminaCost),
        ...(drive?[affordable(m,option(shove,'headbutt',false,{id:key+':drive'}),f,moves[drive].staminaCost)]:[]),
        option(guard?'Set down':'Drop','prop',guard,{id:key+':drop'})
      ];
      return {calls,punch:calls[0].name,kick:'Throw',headbutt:drive?shove:null,
        cue:name+' · '+held.uses+' left · '+(seat?'Shove from behind to seat them':drive?'Swing, throw or shove':'Swing or throw')+' · Drop to wrestle'};
    }
    const calls=[
      affordable(m,option(name+' sweep','punch',false,{id:key+':sweep',hint:moves[sweep].displayName}),f,moves[sweep].staminaCost),
      affordable(m,option(name+' overhead','punch',true,
        {id:key+':close',hint:moves[close].displayName}),f,moves[close].staminaCost),
      // The native throw admission pays prop_throw; its contact has an env ID.
      affordable(m,option('Throw '+name.toLowerCase(),'throw',false,{id:key+':throw',
        hint:'Throw toward your opponent; direction stays committed after release'}),f,moves.prop_throw.staminaCost),
      option((guard?'Set ':'Drop ')+name.toLowerCase(),'prop',guard,{id:key+(guard?':set':':drop'),
        hint:guard?'Set down the prop for a possible landing · No attack':'Release the prop · No attack or stamina cost'})
    ];
    const primaryReserve=readyStamina(m,f,guard,aim);
    const thrust=f.outside===p.outside && heldThrust(m,held);
    return {calls,...(thrust?{headbutt:primaryReserve>=moves[thrust].staminaCost?'Thrust':'Thrust · tired'}:{}),
      punch:primaryReserve>=moves[guard?close:sweep].staminaCost?calls[guard?1:0].name:name+' strike · tired',
      kick:primaryReserve>=moves.prop_throw.staminaCost?'Throw '+name.toLowerCase():'Throw · tired',
      cue:equipment[held.kind].name+' · '+held.uses+' use'+(held.uses===1?'':'s')+
      (thrust?' left · Thrust up close · Hold Guard to set it down':' left · Choose a strike or throw · Hold Guard to set it down')};
  }
  if(f.mode==='pickup'){
    const item=m.objects?.find(o=>o.pickup?.slot===f.slot);
    return {calls:[],cue:item?'Picking up '+shortName(item.kind).toLowerCase()+' · Complete the reach':null};
  }
  if(f.mode!=='ready')return null;
  const loose=loosePiece(m,f);
  if(!loose)return null;
  const pickupTarget=previewContextTarget(m,f,{act:'prop',x:0,z:0,guard:false,run:false});
  // Primary Action retains live stick direction; the explicit pickup row is
  // neutral. Their target and stamina previews must not overwrite one another.
  const primaryTarget=downedRecoveryTarget(m,f,p),primaryLift=objectLiftPriority(m,f,p);
  const primaryTravel=readyTravel(m,f,{...aim,guard});
  const primary=objectLiftPriority(m,f,primaryTarget)!==primaryLift||liftBoundary(m,f,primaryTarget,primaryTravel)?'Gear':
    primaryLift?readyStamina(m,f,guard,aim)>=12?'Lift':'Lift · tired':
    movingPickupOverlap(m,f,loose,primaryTravel)?'Gear':undefined;
  if(objectLiftPriority(m,f,pickupTarget))return {calls:null,primary,...(primary==='Gear'?
    {cue:'Settle your footing before using Gear'}:{})};
  const pickupRecovery=pickupTarget===p?primaryTarget:downedRecoveryTarget(m,f,pickupTarget);
  if(objectLiftPriority(m,f,pickupRecovery)||movingLiftOverlap(m,f,pickupTarget)||
     movingLiftOverlap(m,f,pickupRecovery)||movingPickupOverlap(m,f,loose))return {calls:null,primary:primary??'Gear',
    cue:'Settle your footing before picking up the '+shortName(loose.kind).toLowerCase()};
  const name=shortName(loose.kind);
  return {primary,calls:[option('Pick up '+name.toLowerCase(),'prop',false,{id:'pickup:'+loose.kind,
    hint:'Reach for the '+equipment[loose.kind].name.toLowerCase()})],
    cue:equipment[loose.kind].name+' in reach · '+(primary==='Gear'?
      'Release movement for Action, or choose Pick up '+name.toLowerCase():
      'Pick up to reveal its strikes, throw and placement')};
}
