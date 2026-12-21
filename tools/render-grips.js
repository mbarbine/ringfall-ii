// tools/render-grips.js
import {createMatch,step,canCover} from '../src/simulation.js';
import {gripPolicy} from '../src/grip-policy.js';
import {localCombatCommand} from '../src/local-combat-context.js';
import {venues,moves} from '../src/league.js';
import {rushRoute} from '../src/breakneck.js';
import {legalLocalSenton} from '../src/mat-exchange.js';
import {throwTicks} from '../src/movebook.js';
import {lowThrow} from '../src/chain.js';
import {insideTiming} from '../src/inside.js';

export const catalog=Object.values(moves).filter(m=>['grapple','finisher','clinch'].includes(m.category)).map(m=>m.id);
export async function show(arena,id,phase=.5,capture,{ids=['chad','dale'],slot=0,ticks,route}={}){
 const m=createMatch({mode:'singles',venue:'dome',spacing:'footwork-v3',seed:17,ids,directRoutes:'ring-v2',gripPolicy});
 const a=m.players[slot],b=m.players[1-slot];
 for(const actor of arena.actors)actor.transition.tick=-99;
 arena.snap=true;arena.poseTick=null;arena.lastShot=null;
 const edge=act=>step(m,{[slot]:localCombatCommand(m,a,b,{x:0,z:0,...(typeof act==='string'?{act}:act)},venues.dome,rushRoute,canCover,legalLocalSenton),[1-slot]:{}});
 a.x=0;b.x=1;a.z=b.z=0;
 if(id.startsWith('input-')||id==='whip'||id==='corner_smash'){
  const act=id==='whip'?{act:'grapple',run:true}:id==='corner_smash'?'corner':id.slice(6);
  for(let i=0;i<=phase;i++){
   edge(i===0?'grapple':i===2?act:i===4&&route?route:i===28&&!route&&act==='prop'?'slam':i===90&&id==='corner_smash'?'punch':null);
   if(i===0)a.stamina=0;
   if(ticks && i===0)for(const actor of arena.actors)actor.lightRig=arena.quality==="performance";
   if(capture && (!ticks || ticks.has(m.tick))){
    if(ticks)arena.snap=true;
    arena.draw(m,1/60);
    await capture(i,m,a,b);
   }else if(i!==phase)arena.poseOnDeck(m);
  }
 }else{
  const inside=insideTiming[id];
  const duration=inside?.release??(lowThrow(id)?(id==='arm_drag'?56:59):Math.max(moves[id].category==='finisher'?55:1,throwTicks(id)));
  if(!Number.isFinite(duration))throw Error(id);
  Object.assign(a,{x:-.46,angle:Math.PI/2,mode:inside?'grip':'throw',target:1,duration,action:id,actionStartedAt:0,actionInstance:1,dragSide:1});
  Object.assign(b,{x:inside?.46:.08,angle:-Math.PI/2,mode:inside?'held':'thrown',target:0,duration,action:inside?null:id,dragSide:1});
  if(inside){a.inside={id,t:0,side:1};m.tick=a.age=b.age=inside.contact}
  else while(m.tick<Math.round((duration-1)*phase))step(m,{0:{},1:{}});
 }
 if(!capture)arena.draw(m,1/60);
 return {id,tick:m.tick,mode:a.mode,receiver:b.mode,move:a.inside?.id??a.action,events:m.events.map(e=>e.move??e.type),image:arena.canvas.toDataURL('image/jpeg',.88)};
}
