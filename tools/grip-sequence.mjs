// tools/grip-sequence.mjs
import assert from 'node:assert/strict';
import {createMatch,step,canCover} from '../src/simulation.js';
import {gripPolicy} from '../src/grip-policy.js';
import {localCombatCommand} from '../src/local-combat-context.js';
import {venues} from '../src/league.js';
import {rushRoute} from '../src/breakneck.js';
import {legalLocalSenton} from '../src/mat-exchange.js';

export const grips={
 Slam:{2:'slam'},Throw:{2:'throw'},'Grab again':{2:'grapple'},
 'Last tick Slam':{108:'slam'},'Punch → knee → Slam':{2:'punch',4:'kick',6:'slam'},
 'Switch → Slam':{2:'dodge',4:'slam'},'Lift → Slam':{2:'prop',28:'slam'},
 'Drag → Slam':{2:'drag',30:'slam'},'Guard + Action':{2:{act:'action',guard:true}},
 'Rear hold':{2:'dodge',4:{act:'action',guard:true}},Corner:{2:'corner'},
 'Reversed Slam':{2:'slam'}
};
export function gripSequence(name,{slot=0,ids=['chad','dale'],sample,seq=grips[name],
 stamina=0,entry=100,legacy=false,until=235,defend,observe,seed=17}={}){
 const m=createMatch({mode:'singles',venue:'dome',spacing:'footwork-v3',seed,ids,
  directRoutes:'ring-v2',...(!legacy&&{gripPolicy})});
 const a=m.players[slot],b=m.players[1-slot],hp=b.hp,frames=[],ticks=[];
 a.x=0;b.x=1;a.z=b.z=0;a.stamina=entry;
 for(let i=0;i<=until;i++){
  const cmd=seq[i]??(i===0?'grapple':null);
  const edge={x:0,z:0,...(typeof cmd==='string'?{act:cmd}:cmd)};
  const defense=defend?.(i)??(name==='Reversed Slam'&&i===9?{act:'grapple',guard:true}:{});
  step(m,{[slot]:localCombatCommand(m,a,b,edge,venues.dome,rushRoute,canCover,legalLocalSenton),[1-slot]:defense});
  if(!i&&entry>=10){
   assert.equal(a.mode,'grip');assert.equal(b.mode,'held');
   a.stamina=stamina;
  }
  observe?.(i,m,a,b);
  if(sample&&(i%3===0||m.events.at(-1)?.t===m.tick)){
   frames.push(sample(m));ticks.push(m.tick);
  }
 }
 if(!sample)return {m,a,b,hp};
 const outcome=({'Rear hold':'squeeze',Corner:'buckles','Reversed Slam':'reversal'})[name]??'throw';
 const events=m.events.filter(e=>['punch','kick',outcome].includes(e.type));
 assert.equal(events.at(-1)?.type,outcome,name);
 if(outcome==='throw'){
  assert.equal(events.at(-1).outcome,'hit');
  assert.ok(b.hp<hp);
 }
 return {id:'grapple',name,family:'Grapple',context:'Input fixture',frames,ticks,input:{act:'Grab → '+name},
  impact:events.map(e=>({t:e.t,outcome:[e.move??e.type,e.outcome].filter(Boolean).join(' ')}))};
}
