// tools/portable-contact-scenes.mjs
// Native input after an explicit starting formation; no contact state is injected.
import {createMatch,step} from '../src/simulation.js';
import {moves} from '../src/league.js';
import {portableStrikePolicy} from '../src/environment-moves.js';

export function portableContactScene({kind='chair',seat=0,outcome='hit',verb='sweep',spacing=1.5,venue='dome',kineticPolicy='timing-v3',ids=['chad','dale']}={}){
 const m=createMatch({mode:'singles',ids,venue,seed:17,kineticPolicy,
  portableStrikes:verb==='thrust'?portableStrikePolicy:undefined});
 const a=m.players[seat],b=m.players[1-seat],piece=m.objects.find(o=>o.kind===kind),sign=seat?-1:1;
 Object.assign(a,{x:piece.x,z:piece.z-.5*sign,outside:piece.outside,angle:seat?Math.PI:0,stamina:100});
 Object.assign(b,{x:piece.x,z:piece.z+(outcome==='interrupt'?.45:spacing-.5)*sign,outside:piece.outside,angle:seat?0:Math.PI,stamina:100});
 const frames=[],press=[0,0];
 const play=(attack={},defense={guard:outcome==='guard'})=>{
  const input={[seat]:attack,[1-seat]:defense};
  for(const f of m.players)if(input[f.slot].act)input[f.slot]={...input[f.slot],pressId:++press[f.slot]};
  step(m,input);frames.push({m:structuredClone(m)});
 };
 play({act:'prop'});
 while(a.mode!=='ready'&&m.tick<80)play();
 if(a.mode!=='ready'||m.objects.find(o=>o.kind===kind)?.owner!==seat)throw Error('Native pickup did not finish');
 const command=verb==='thrust'?{act:'headbutt'}:verb==='hurl'?{act:'kick',...(outcome==='miss'?{x:1,z:0}:{})}:{act:'punch',guard:verb==='overhead'};
 play(command,outcome==='interrupt'?{act:'headbutt'}:{guard:outcome==='guard'});
 const started=m.tick,expected=started+Math.ceil(moves[a.action].anticipationDuration*60);
 for(let i=0;i<180&&a.mode!=='ready';i++)play({},outcome==='miss'&&verb!=='hurl'&&i===expected-started-6?{act:'dodge'}:{guard:outcome==='guard'});
 const contact=m.events.find(e=>(e.moveId??e.move)==='env_'+kind+'_'+verb&&e.outcome);
 const impact=contact?.t??expected;
 for(const frame of frames)frame.label=frame.m.tick===impact-4?'approach':frame.m.tick===impact?'contact':frame.m.tick===impact+6?'recovery':null;
 const recovery=m.tick;
 play({act:'dodge'});
 const nextMode=a.mode,next=structuredClone(m);
 for(let i=0;i<180&&m.objects.some(o=>o.flight);i++)play();
 return {ids,frames,kind,seat,outcome,verb,started,impact,recovery,nextMode,next,contact:contact??null,final:structuredClone(m)};
}

// Reach the opposite recorded sweep direction by consuming the real first use.
// Keep the released/broken object state so presentation tests take that branch.
export function portableBinFinalUseScene({ids=['chad','dale'],seat=0,outcome='hit',kineticPolicy='timing-v3'}={}){
 const m=createMatch({mode:'singles',ids,venue:'dome',seed:17,kineticPolicy});
 const a=m.players[seat],b=m.players[1-seat],piece=m.objects.find(o=>o.kind==='bin'),sign=seat?-1:1;
 Object.assign(a,{x:piece.x,z:piece.z-.5*sign,outside:piece.outside,angle:seat?Math.PI:0,stamina:100});
 Object.assign(b,{x:piece.x,z:piece.z+sign,outside:piece.outside,angle:seat?0:Math.PI,stamina:100});
 const frames=[],attacks=[];let press=0;
 const play=act=>{
  step(m,{[seat]:act?{act,pressId:++press}:{},[1-seat]:{guard:outcome==='guard'}});
  frames.push({m:structuredClone(m)});
 };
 play('prop');
 while(a.mode!=='ready'&&m.tick<80)play();
 if(a.mode!=='ready'||m.objects.find(o=>o.kind==='bin').owner!==seat)throw Error('Native bin pickup did not finish');
 for(let index=0;index<2;index++){
  play('punch');
  const started=m.tick,side=a.objectMove?.side,usesBefore=m.objects.find(o=>o.kind==='bin').uses;
  if(a.mode!=='attack'||a.action!=='env_bin_sweep')throw Error('Native bin sweep did not start');
  while(a.mode!=='ready'&&m.tick<started+180)play();
  if(a.mode!=='ready')throw Error('Native bin sweep did not recover');
  const contacts=m.events.filter(e=>e.t>=started&&e.move==='env_bin_sweep'&&e.outcome);
  if(contacts.length!==1||contacts[0].outcome!==(outcome==='guard'?'block':'hit'))throw Error('Native bin sweep did not resolve once');
  const obj=m.objects.find(o=>o.kind==='bin');
  attacks.push({index:index+1,started,recovery:m.tick,side,usesBefore,usesAfter:obj.uses,brokenAt:obj.brokenAt,owner:obj.owner,contact:structuredClone(contacts[0])});
 }
 const recovery=m.tick;play('dodge');
 return {ids,seat,outcome,frames,attacks,recovery,nextMode:a.mode,next:structuredClone(m),final:structuredClone(m)};
}
