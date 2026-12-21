// tools/clinch-sequence.js
import {createMatch,step,canCover} from '../src/simulation.js';
import {gripPolicy} from '../src/grip-policy.js';
import {localCombatCommand} from '../src/local-combat-context.js';
import {venues} from '../src/league.js';
import {rushRoute} from '../src/breakneck.js';
import {legalLocalSenton} from '../src/mat-exchange.js';

export const calls={
 tie_headbutt:'headbutt',collar_slap:'smack',clinching_knee:'kung',
 short_hook:'punch',tie_knee:'kick',gate_palm:'forward punch',lotus_knee:'forward kick',
 volta_hook:'side punch',meia_knee:'side kick',frame_cross:'back punch',anchor_knee:'back kick',
 yard_upper:'forward punch',piston_knee:'forward kick'
};
export const rosterFor=id=>['yard_upper','piston_knee'].includes(id)?['wrecking_ball','chelsea']:['chelsea','wrecking_ball'];
export function clinchSequence(id,opts={}){
 const {ids=rosterFor(id),slot=0,block=false,reply='',at=25,sequence=[calls[id]],observe,finish='slam',delay=1,spacing=0,policy=gripPolicy,defenderReserve}=opts;
 const m=createMatch({mode:'singles',venue:'dome',spacing:'footwork-v3',directRoutes:'ring-v2',gripPolicy:policy,ids,seed:17});
 const a=m.players[slot],b=m.players[1-slot];
 Object.assign(a,{x:-.5,z:0,angle:Math.PI/2});
 Object.assign(b,{x:.5,z:0,angle:-Math.PI/2});
 const adapt=(f,p,edge)=>edge.act?localCombatCommand(m,f,p,edge,venues.dome,rushRoute,canCover,legalLocalSenton):edge;
 const events=[],beats=[],presses=[];
 let done,next=at,replyAt,counter=null,free,reserve;
 for(let t=1;t<=480;t++){
  let edge=t===1?{act:'grapple'}:{};
  if(t===next){
   const [act,dir]= (sequence[beats.length]??finish).split(' ').reverse();
   edge={act,x:dir==='forward'?1:dir==='back'?-1:0,z:dir==='side'?-1:0};
   next=null;
  }
  const defense=t===replyAt?{act:'grapple',guard:reply==='reverse'}:block&&t>=at&&(!replyAt||t<replyAt)?{guard:true}:{};
  if(edge.act)presses.push({t,...edge});
  step(m,{[slot]:adapt(a,b,edge),[1-slot]:adapt(b,a,defense)});
  if(t===1){
   a.stamina=0;
   if(defenderReserve!=null)b.stamina=defenderReserve;
  }
  if(a.inside?.t===t){
   const {id:move,side,chain,readyAt}=a.inside;
   beats.push({move,t,side,chain,reserve:a.stamina});
   next=readyAt+spacing;
  }
  for(const e of m.events)if(e.t===t&& (e.inside||['lift','throw','reversal','release'].includes(e.type))){
   events.push({t,type:e.type,move:e.move??e.moveId??a.action??null,outcome:e.outcome??null,zone:e.zone??null,loss:e.loss??0,link:e.inside??null,mark:!!e.mark});
   if(e.outcome==='block'){
    next=reply?null:a.inside.readyAt;
    if(reply)replyAt=t+delay;
   }
  }
  if(t===replyAt)counter={a:a.mode,b:b.mode,rear:!!b.rear};
  if(t>=at&&a.mode!=='grip'&&!free){free=t;reserve=a.stamina}
  observe?.(m,b,a);
  if(t>at&&a.mode==='ready'&&b.mode==='ready')done??=t;
  if(done&&t-done>=3)break;
 }
 return {id,ids,slot,block,presses,beats,events,free,reserve,done,counter,loss:100-b.hp};
}
