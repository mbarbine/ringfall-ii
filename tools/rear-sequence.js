// tools/rear-sequence.js
import {createMatch,step,canCover} from '../src/simulation.js';
import {gripPolicy} from '../src/grip-policy.js';
import {callChoices} from '../src/call-pad.js';
import {moves,venues} from '../src/league.js';
import {localCombatCommand} from '../src/local-combat-context.js';
import {rushRoute} from '../src/breakneck.js';
import {legalLocalSenton} from '../src/mat-exchange.js';
import {surfaceImpactPolicy} from '../src/surface-impact.js';
import {movementV2Defaults} from '../src/kinetic-movement.js';

export const rearMoves=['german_suplex','full_nelson_slam','olympic_slam'];
export const scenery={table:[0,2.5],steps:[0,2.5],rail:[1,2.5],chair:[2,2.75],bin:[0,2.05],pallet:[1,2.5],speakerLeft:[2,2.5]};
export const commands=['throw','kung','slam'];
export function rearSequence(id,opts={}){
 const {slot=0,ids=['chad','dale'],at=30,policy=gripPolicy,venue='dome',seed=17,
   observe,guards={},inputs={},object,angle=Math.PI/2,edge=0,limit=470,exhaust=true,seatCall}=opts;
 const m=createMatch({mode:'singles',venue,spacing:'footwork-v3',directRoutes:'ring-v2',gripPolicy:policy,
   ids,seed,strikeContact:opts.strikeContact,movementTuning:movementV2Defaults,impactPolicy:surfaceImpactPolicy,strikeFalls:true});
 const a=m.players[slot],b=m.players[1-slot],v=venues[venue];
 let x=edge*Math.sin(angle),z=edge*Math.cos(angle),axis=angle;
 if(object){
  const o=object==='table'?m.table:m.objects.find(o=>o.kind===object);
  const [quarter,d]=opts.approach??scenery[object];
  axis=quarter*Math.PI/2;
  x=o.x-d*Math.sin(axis);z=o.z-d*Math.cos(axis);
 }
 for(const [p,off] of [[a,-.5],[b,.5]])Object.assign(p,{angle:p===a?axis:axis+Math.PI,
   x:x+off*Math.sin(axis),z:z+off*Math.cos(axis),outside:!!object&&v.ring});
 const events=[],presses=[];
 let done,advertised,peak=0,seam,hit,readyAt,launch,opening;
 const schedule=opts.sequence??{1:'grapple',25:'dodge',[at]:commands[rearMoves.indexOf(id)],...inputs};
 for(let t=1;t<=limit;t++){
  let cmd=schedule[t];
  if(t===at&&seatCall!=null){
   const option=callChoices(m,a,b,{},false)[seatCall];
   if(!option)throw Error('Missing rear call at tick '+t);
   cmd=option.command;advertised=option.name;
  }
  const raw=typeof cmd==='string'?{act:cmd}:cmd;
  const adapt=(f,p,edge)=>edge?.act?localCombatCommand(m,f,p,{...edge,pressId:t},v,rushRoute,canCover,legalLocalSenton):edge??{};
  const input=adapt(a,b,raw),defense=adapt(b,a,guards[t]);
  if(input.act||defense.act)presses.push({t,input,defense});
  const bx=b.x,bz=b.z;
  step(m,{[slot]:input,[1-slot]:defense});
  if(t===1&&exhaust)a.stamina=0;
  if(t===25)opening=a.rear;
  if(a.mode==='throw'&&!launch)launch={t,act:a.action,reserve:a.stamina,instance:a.actionInstance};
  const travel=Math.round(1000*Math.hypot(b.x-bx,b.z-bz));
  if(launch&&!hit)peak=Math.max(peak,travel);
  for(const e of m.events)if(e.t===t){
   events.push({t,type:e.type,id:e.move??e.moveId??a.action,result:e.outcome??null,
    link:e.inside??null,prop:e.prop??null,loss:e.loss??0,surface:e.surfaceImpact?.material??null});
   if(e.type==='throw'||e.type==='signature'){
    hit=t;seam=travel;
   }
  }
  observe?.(m,b,a);
  if(t>25&&a.mode==='ready'&&b.mode==='ready')done??=t;
  if(done&&t-done>=4)break;
 }
 return {id,ids,slot,object,opening,advertised,launch,hit,done,peak,seam,presses,events,
  falls:b.falls,damage:+(100-b.hp).toFixed(3),receipts:a.inputReceipts??[],defense:b.inputReceipts??[]};
}
export const labelFor=id=>moves[id].displayName;
export const scenes=[
 ['German suplex',0,{}],
 ['Full Nelson',1,{slot:1,ids:['chelsea','wrecking_ball']}],
 ['Olympic slam',2,{ids:['chelsea','wrecking_ball']}],
 ['Rear switch • early Nelson',1,{seatCall:1}],
 ['Back to the ropes',0,{edge:4.2}],
 ['Table',0,{object:'table'}],
 ['Breakaway after block',0,{sequence:{1:'grapple',25:'dodge',45:'punch',49:'kick',51:'throw'},guards:{57:{guard:true},59:{act:'grapple'}}}],
 ['Blocked • throw queued',0,{sequence:{1:'grapple',25:'dodge',45:'punch',49:'throw'},guards:{57:{guard:true}}}],
 ['Three hits → German',0,{sequence:{1:'grapple',25:'dodge',45:'punch',47:'kick',49:'punch',51:'throw'}}],
 ['Reversal on release',0,{guards:{44:{act:'grapple',guard:true},48:{act:'smack'}}}],
 ...Object.keys(scenery).slice(1).map(object=>[object,0,{object}]),
 ['Displaced bin • floor landing',0,{object:'bin',slot:1,approach:[0,2.5]}],
 ['Forward Nelson • ropes',1,{edge:-4.2,inputs:{30:{act:'throw',x:-1,z:0}}}],
 ['Side Olympic • short side',2,{angle:0,edge:2.9,inputs:{30:{act:'throw',x:-1,z:0}}}],
 ['Corner whip',0,{inputs:{30:'corner'}}],
 ['Fresh Nelson after block',1,{sequence:{1:'grapple',25:'dodge',45:'punch',49:'throw',58:'kung'},guards:{57:{guard:true}}}]
];
