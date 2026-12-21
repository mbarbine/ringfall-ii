// tools/continuity-sequence.js
import {exchangeSequence} from './exchange-sequence.js';
import {createMatch,step,canCover} from '../src/simulation.js';
import {gripPolicy} from '../src/grip-policy.js';
import {localCombatCommand} from '../src/local-combat-context.js';
import {venues} from '../src/league.js';
import {rushRoute} from '../src/breakneck.js';
import {legalLocalSenton} from '../src/mat-exchange.js';
import {surfaceImpactPolicy} from '../src/surface-impact.js';
import {movementV2Defaults} from '../src/kinetic-movement.js';

export const targets=['table','pallet','chair','bin','steps','rail','speakerLeft'];
export const returns=['tide_side_toss','return_sweep_kick','check_hook','eagle_suplex','arm_drag','crater_spinebuster'];

// Only the starting formation and the exhausted reserve after the grip are fixtures.
// Let normal input, trajectory, object selection and recovery decide the result.
export function continuitySequence(id,opts={}){
 if(!targets.includes(id))return exchangeSequence(id,opts);
 const {ids=['chad','dale'],slot=0,observe}=opts;
 const venue='dome',start=id==='rail'?1.7:id==='chair'?1.8:2.25;
 const m=createMatch({mode:'singles',venue,spacing:'footwork-v3',directRoutes:'ring-v2',gripPolicy,ids,seed:17,movementTuning:movementV2Defaults,impactPolicy:surfaceImpactPolicy,strikeFalls:true});
 const a=m.players[slot],b=m.players[1-slot],v=venues[venue],o=id==='table'?m.table:m.objects.find(o=>o.kind===id);
 const angle=(id==='rail'||id==='pallet'?(id==='rail'?Math.PI/2:-Math.PI/2):id==='steps'||id==='chair'?0:Math.PI);
 for(const [p,off] of [[a,start],[b,start-1]])Object.assign(p,{angle:p===a?angle:angle+Math.PI,outside:v.ring,x:o.x-Math.sin(angle)*off,z:o.z-Math.cos(angle)*off});

 const events=[];
 let done;
 for(let t=1;t<=480;t++){
  const edge=t===1?{act:'grapple',x:0,z:0}:t===3?{act:'slam',x:0,z:1}:{};
  const cmd=edge.act?localCombatCommand(m,a,b,edge,v,rushRoute,canCover,legalLocalSenton):edge;
  step(m,{[slot]:cmd,[1-slot]:{}});
  if(t===1)a.stamina=0;
  for(const e of m.events)if(e.t===m.tick&&['lift','break','throw'].includes(e.type))
   events.push({t,type:e.type,id:e.moveId??e.move??a.action,prop:e.prop??null,result:e.outcome??null,loss:e.loss??0});
  observe?.(m,b,a);
  if(t>6&&a.mode==='ready'&&b.mode==='ready')done??=t;
  if(done&&t-done>=8)break;
 }
 return {id,ids,slot,events,done};
}
