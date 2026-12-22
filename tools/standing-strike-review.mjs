// tools/standing-strike-review.mjs
// Start every take through local input. Move IDs below are expectations only.
import {pathToFileURL} from 'node:url';
import {Vector3} from 'three';
import {createMatch,step,canCover} from '../src/simulation.js';
import {localCombatCommand} from '../src/local-combat-context.js';
import {kineticPolicy} from '../src/kinetic-recovery.js';
import {floorStrikePolicy} from '../src/strike-context.js';
import {venues,moveAt} from '../src/league.js';
import {rushRoute} from '../src/breakneck.js';
import {legalLocalSenton} from '../src/mat-exchange.js';
import {poseCard} from '../src/ensemble.js';
import {preload,fittedActor} from './grip-continuity.mjs';

// Expected move, button, X, Z, guard modifier, starting distance in metres.
export const routes=[
  ['jab','punch'],['left_hook','punch',-1],['right_hook','punch',1],
  ['uppercut','punch',0,-1],['shovel_hook','punch',-1,1],['heavy','punch',1,1],
  ['low_punch','punch',0,1,true],['high_punch','punch',0,-1,true],
  ['chop','punch',1,0,true],['slap','punch',-1,0,true],
  ['low_kick','kick'],['front_kick','kick',0,0,true],
  ['vine_sweep_kick','kick',0,1],['crane_high_kick','kick',0,-1],
  ['wheel_kick','kick',-1,-1,true],['heel_drop_kick','kick',1,-1,true],
  ['inside_reap_kick','kick',-1,1,true],['inside_shin_kick','kick',1,1,true],
  ['low_shin_kick','kick',0,1,true],['crescent_axe_kick','kick',0,-1,true],
  ['rio_roundhouse','kick',0,-1,false,1.32],
];

export async function strikeTake(route,{seat=0,defense='hit',pair=['chad','dale'],light=false}={}){
  const [id,act,x=0,z=0,guard=false,range=1]=route;
  const ids=seat?[...pair].reverse():pair;
  await preload(ids);
  const m=createMatch({mode:'singles',venue:'dome',ids,seed:17,spacing:'footwork-v3',directRoutes:'ring-v2',
    kineticPolicy,strikeFalls:true,strikeContact:floorStrikePolicy});
  const a=m.players[seat],b=m.players[1-seat];
  Object.assign(a,{x:0,z:0,angle:Math.PI/2});
  Object.assign(b,{x:defense==='short'?2.8:range,z:0,angle:-Math.PI/2});
  const actors=ids.map(fittedActor);
  for(const rig of actors)rig.lightRig=light;
  const rig=actors[seat],frames=[],position=new Vector3();
  const command={act,x,z,guard,pressId:1};
  const point=bone=>bone.getWorldPosition(position).toArray().map(v=>Math.round(v*1000));
  const pose=actor=>['head','chest','pelvis','leftUpperArm','leftForearm','leftHand','rightUpperArm','rightForearm',
    'rightHand','leftThigh','leftShin','leftFoot','rightThigh','rightShin','rightFoot'].map(k=>point(actor.bones[k]));
  let action,wind,side,ready,started;
  try{
    for(let i=-14;i<72;i++){
      const input=localCombatCommand(m,a,b,i===0?command:{},venues.dome,rushRoute,canCover,legalLocalSenton);
      step(m,{[seat]:input,[1-seat]:{guard:defense==='block'}});
      if(i< -3)continue;
      poseCard(actors,m);
      if(i===0){
        action=a.action;
        started=m.tick;
        wind=Math.ceil(moveAt(action,m.version).anticipationDuration*60);
        side=rig.strikeSide;
      }
      if(i>0 && a.mode==='ready')ready??=i;
      const frame={i,body:pose(rig),rival:pose(actors[1-seat])};
      frames.push(frame);
      if(ready && i>=ready+3)break;
    }
    const events=m.events.filter(e=>e.outcome && (e.attacker??e.slot)===seat);
    return {id,action,seat,defense,wind,side,ready,started,command,hp:b.hp,events,frames};
  }finally{for(const rig of actors)rig.release()}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const takes=[];
  for(const route of routes)for(const defense of ['hit','block','short']){
    takes.push(await strikeTake(route,{defense}));
  }
  process.stdout.write(JSON.stringify(takes)+'\n');
}
