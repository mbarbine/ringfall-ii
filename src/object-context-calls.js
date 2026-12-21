// src/object-context-calls.js
// Describe existing object commands without changing ownership, cost or contact.
import {equipment,heldPiece,loosePiece,landingAt} from './environment.js';
import {envSwingMove} from './environment-moves.js';
import {objectProfiles} from './object-combat.js';
import {bodyOnTable,tableOnFloor,cutsTable} from './table.js';
import {landings,landingPath,selectLanding,releaseTick} from './carry.js';
import {fighters,moves,venues,balance} from './league.js';
import {previewContextTarget} from './context-target.js';

const distance=(a,b)=>b?Math.hypot(a.x-b.x,a.z-b.z):Infinity;
const shortName=kind=>({chair:'Chair',bin:'Bin'})[kind]??equipment[kind]?.name??'Gear';
const surfaceName=kind=>kind==='table'?'Table':equipment[kind]?.name??'floor';
const option=(name,act,guard=false,extra={})=>({name,command:{act,x:0,z:0,guard,run:false},...extra});
const readyStamina=(f,guard,aim={})=>{
  // Ready movement samples Guard before the attack. Reserve that drain so a
  // named close strike cannot fall through to the old generic prop swing.
  const max=balance.stamina.baseCap+f.stats.stamina*balance.stamina.statScale;
  return Math.min(max,Math.max(0,f.stamina+(guard&&f.stamina>1?
    -balance.block.holdDrainPerSecond/60:aim.run&&Math.hypot(aim.x??0,aim.z??0)?-3/60:12/60)));
};
const affordable=(call,f,cost)=>{
  const available=readyStamina(f,call.command.guard);
  return {...call,enabled:available>=cost,...(available<cost?
    {reason:'Needs '+cost+' stamina'+(call.command.guard?' plus Guard reserve':'')}:{})};
};

// Native Gear gives a downed wrestler priority even when a lift is unaffordable.
// A pickup caption must not promise that the same edge will select the prop.
export function objectLiftPriority(m,f,p){
  return p?.mode==='down'&&distance(f,p)<1.55&&f.outside===p.outside&&
    !(!p.landed&&p.age<13&&bodyOnTable(m,p))&&
    !(tableOnFloor(m,f)&&cutsTable(m.table,f,p));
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

function carryContext(m,f){
  const p=m.players[f.target];
  if(p?.mode!=='carried'||p.target!==f.slot||p.eliminated||p.outside!==f.outside)return {calls:[]};
  const drain=(3.6+(fighters[p.id].physics.massKg/fighters[f.id].physics.massKg)*2.1)/60;
  if(Math.floor(f.age)+1>=350||!f.gripCarry&&f.stamina<=drain)
    return {calls:[],cue:'Carry ending · Recover your stance'};
  return {p};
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
        queued:queued===lane.id});
    };
    let calls=bank.map(describe);
    if(queued&&Math.floor(f.age)+1<=releaseTick){
      calls=calls.filter(call=>call.id!=='carry:'+queued).slice(0,3);
      calls.push(option('Cancel release','dodge',false,{id:'carry:cancel',hint:'Keep carrying; cancel the queued throw'}));
    }
    const surface=carryAim(m,f);
    return {calls,cue:queued?moves[queued].displayName+' queued · Aim: '+surface+' · Dodge cancels release':
      'Carry · Aim: '+surface+' · Choose a release · Hold Guard for alternate throws'};
  }
  const held=heldPiece(m,f.slot);
  if(held){
    const name=shortName(held.kind),key='object:'+held.kind;
    // Only the actually portable runtime objects have a release trajectory.
    if(!equipment[held.kind]?.portable||!objectProfiles[held.kind])return {calls:[]};
    if(f.mode!=='ready')return {calls:[],cue:f.mode==='attack'&&f.objectMove?.kind===held.kind?
      name+(f.objectMove.style==='throw'?' throw committed':' strike committed')+' · Recover before the next action':null};
    const sweep=envSwingMove(held.kind,false),close=envSwingMove(held.kind,true);
    const calls=[
      affordable(option(name+' sweep','punch',false,{id:key+':sweep',hint:moves[sweep].displayName}),f,moves[sweep].staminaCost),
      affordable(option(name+(held.kind==='chair'?' close strike':' overhead'),'punch',true,
        {id:key+':close',hint:moves[close].displayName}),f,moves[close].staminaCost),
      // The native throw admission pays prop_throw; its contact has an env ID.
      affordable(option('Throw '+name.toLowerCase(),'throw',false,{id:key+':throw',
        hint:'Throw toward your opponent; direction stays committed after release'}),f,moves.prop_throw.staminaCost),
      option((guard?'Set ':'Drop ')+name.toLowerCase(),'prop',guard,{id:key+(guard?':set':':drop'),
        hint:guard?'Place the prop for a possible landing':'Release the prop without a stamina cost'})
    ];
    const primaryReserve=readyStamina(f,guard,aim);
    return {calls,punch:primaryReserve>=moves[guard?close:sweep].staminaCost?calls[guard?1:0].name:name+' strike · tired',
      kick:primaryReserve>=moves.prop_throw.staminaCost?'Throw '+name.toLowerCase():'Throw · tired',
      cue:equipment[held.kind].name+' · '+held.uses+' use'+(held.uses===1?'':'s')+
      ' left · Choose a strike or throw · Hold Guard to set it down'};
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
  const primary=objectLiftPriority(m,f,p)?readyStamina(f,guard,aim)>=12?'Lift':'Lift · tired':
    movingLiftOverlap(m,f,p)?'Gear':undefined;
  if(objectLiftPriority(m,f,pickupTarget))return {calls:null,primary};
  if(movingLiftOverlap(m,f,pickupTarget))return {calls:null,primary,
    cue:'Settle your footing before picking up the '+shortName(loose.kind).toLowerCase()};
  const name=shortName(loose.kind);
  return {primary,calls:[option('Pick up '+name.toLowerCase(),'prop',false,{id:'pickup:'+loose.kind,
    hint:'Reach for the '+equipment[loose.kind].name.toLowerCase()})],
    cue:equipment[loose.kind].name+' in reach · Pick up to reveal its strikes, throw and placement'};
}
