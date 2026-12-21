// tools/ride-sequence.js
import {createMatch,enableOpenRulesExhibition,stepOpenRulesExhibition,canCover} from '../src/simulation.js';
import {localCombatCommand} from '../src/local-combat-context.js';
import {rushRoute} from '../src/breakneck.js';
import {legalLocalSenton} from '../src/mat-exchange.js';
import {venues} from '../src/league.js';
import {surfaceImpactPolicy} from '../src/surface-impact.js';
import {gripPolicy} from '../src/grip-policy.js';

const volley={28:'punch',41:'kick',54:'smack',67:'slam',88:'headbutt',113:'dodge'};
const hold={28:'grapple',71:'grapple',83:'slam',106:'dodge'};
export const rideScenes=[
 ['Five strikes',{commands:volley}],
 ['Covered strikes',{commands:volley,guard:true,slot:1}],
 ['Pressure and release',{commands:hold}],
 ['Guarded hold',{commands:hold,guard:true,slot:1}],
 ['Escape on pressure',{commands:{28:'grapple',46:'slam'},defend:{46:'dodge'}}],
 ['Reversal after block',{commands:{28:'punch',41:'kick'},defend:{34:{guard:true},41:{guard:true,act:'grapple'}}}],
 ['Interrupt elbow',{commands:{28:'slam'},defend:{33:'dodge'}}],
 ['Escape too late',{commands:{28:'slam',52:'dodge'},defend:{34:'dodge'}}],
 ['Cancel headbutt',{commands:{28:'headbutt',39:'dodge'}}],
 ['Pounce combo',{commands:{3:'kick',5:'punch',7:'kick',68:'dodge'},ids:['chelsea','wrecking_ball']}],
 ['Recovery link',{commands:{28:'punch',37:'kick',50:'slam',71:'headbutt',108:'dodge'}}],
 ['Pounce blocked',{commands:{3:'kick',5:'punch',7:'kick',68:'dodge'},ids:['chelsea','wrecking_ball'],slot:1,guard:true}]
];

export function rideSequence({slot=0,ids=['atlas','nova'],guard,commands={},defend={},observe,limit=240}={}){
 const m=enableOpenRulesExhibition(createMatch({mode:'singles',venue:'dome',seed:629,ids,gripPolicy,
   spacing:'footwork-v3',directRoutes:'ring-v2',impactPolicy:surfaceImpactPolicy}));
 const a=m.players[slot],b=m.players[1-slot];
 Object.assign(a,{x:0,z:-1.35,angle:0,stamina:100});
 Object.assign(b,{mode:'down',age:30,duration:300,landed:true,x:0,z:.55,angle:0,stamina:90,hp:100});
 const events=[],pressure=[];
 let done,prior=0;
 for(let t=1;t<=limit;t++){
  const adapt=(f,p,input)=>{
   const edge=typeof input==='string'?{act:input}:input;
   return edge?.act?localCombatCommand(m,f,p,{...edge,pressId:t},venues.dome,rushRoute,canCover,legalLocalSenton):edge??{};
  };
  const cmd=t===1?{act:'punch',guard:true}:commands[t];
  const reply=defend[t]??(guard&&t>26?{guard:true}:{});
  stepOpenRulesExhibition(m,{[slot]:adapt(a,b,cmd),[1-slot]:adapt(b,a,reply)});
  for(const e of m.events)if(e.t===t)events.push({tick:t,type:e.type,move:e.move??null,slot:e.slot,
    outcome:e.outcome??null,zone:e.zone??null,surface:e.surfaceImpact?.material??null,loss:e.loss??0});
  const load=a.matPlay?.freeHold?.pressure??0;
  if(load>prior)pressure.push({tick:t,load,reserve:b.stamina});
  prior=load;
  observe?.(m,b,a);
  if(t>=26&&a.mode==='ready'&&b.mode==='ready'){done=t;break}
 }
 return {ids,slot,events,pressure,done,ownerLoss:+(100-a.hp).toFixed(3),targetLoss:+(100-b.hp).toFixed(3),owner:a.inputReceipts??[],target:b.inputReceipts??[]};
}
