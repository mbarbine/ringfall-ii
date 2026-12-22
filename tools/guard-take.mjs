// tools/guard-take.mjs
// Only the opening formation is staged. The two controllers and normal
// combat scheduler must earn each action, contact and return.
import {createMatch,step,canCover} from "../src/simulation.js";
import {localCombatCommand} from "../src/local-combat-context.js";
import {kineticPolicy} from "../src/kinetic-recovery.js";
import {floorStrikePolicy} from "../src/strike-context.js";
import {guardPolicy,guardStatus} from "../src/guard-response.js";
import {venues,moveAt} from "../src/league.js";
import {rushRoute} from "../src/breakneck.js";
import {legalLocalSenton} from "../src/mat-exchange.js";

export const guardCases=[
  ["left_hook","cover","punch",-1],["right_hook","parry","punch",1],
  ["left_hook","duck","punch",-1],["uppercut","slip","punch",0,-1],
  ["low_kick","check","kick"],["front_kick","cover","kick",0,0,true],
  ["crane_high_kick","cover","kick",0,-1],["shovel_hook","cover","punch",-1,1],
  ["crescent_axe_kick","cover","kick",0,-1,true],["high_punch","parry","punch",0,-1,true],
  ["jab","slip","punch"],["left_hook","redirect","punch",-1],
  ["right_hook","duck","punch",1],["uppercut","cover","punch",0,-1],
  ["low_kick","cover","kick"],["crane_high_kick","duck","kick",0,-1],
];

export function setupGuardTake(row,{seat=0,ids=["chad","dale"],seed=17,policy=guardPolicy,
    options={},range=1,rotation=Math.PI/2,origin={x:0,z:0},before=16}={}){
  const [,kind,act,x=0,z=0,guard=false]=row;
  const m=createMatch({ids:seat?[...ids].reverse():ids,mode:"singles",venue:"dome",seed,
    kineticPolicy,spacing:"footwork-v3",directRoutes:"ring-v2",strikeFalls:true,
    strikeContact:floorStrikePolicy,guardPolicy:policy,...options});
  const a=m.players[seat],b=m.players[1-seat];
  Object.assign(a,{...origin,angle:rotation});
  Object.assign(b,{x:a.x+Math.sin(rotation)*range,z:a.z+Math.cos(rotation)*range,angle:rotation-Math.PI});
  const route=(f,p,edge)=>localCombatCommand(m,f,p,edge,venues.dome,rushRoute,canCover,legalLocalSenton);
  const advance=(defense,attack={})=>step(m,{[seat]:route(a,b,attack),[1-seat]:route(b,a,defense)});
  const cover={guard:kind==="cover"};
  for(let i=0;i<before;i++)advance(cover);
  advance(cover,{act,x,z,guard,pressId:1});
  const impact=m.tick+Math.ceil(moveAt(a.action,m.version).anticipationDuration*60)-a.age;
  const pulse=kind==="check" || kind==="duck"?{guard:true,x:Math.sin(rotation),z:Math.cos(rotation)}:
    kind==="slip" || kind==="redirect"?{guard:true,x:-Math.cos(rotation),z:Math.sin(rotation)}:{guard:true};
  const respond=(left=kind==="redirect"?8:5)=>advance(impact-m.tick===left?pulse:cover);
  return {m,a,b,advance,respond,impact,status:()=>guardStatus(m,b)};
}
