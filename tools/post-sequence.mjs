// tools/post-sequence.mjs
import assert from 'node:assert/strict';
import {createMatch,step,canCover} from '../src/simulation.js';
import {venues} from '../src/league.js';
import {rushRoute} from '../src/breakneck.js';
import {localCombatAdvice,localCombatCommand} from '../src/local-combat-context.js';
import {legalLocalSenton as senton} from '../src/mat-exchange.js';
import {contextualChoice} from '../src/context-command.js';

export function setupPost(slot=0,venue='dome'){
 const m=createMatch({mode:'singles',ids:['chad','dale'],venue,seed:17,spacing:'footwork-v3',directRoutes:'ring-v2'});
 const a=m.players[slot],b=m.players[1-slot],v=venues[venue],side=slot?-1:1;
 Object.assign(a,{x:side*(v.x-.35),z:v.z-.35});
 Object.assign(b,{x:side*2.2,z:1.4});
 const tick=(input={},defense={})=>step(m,{[slot]:input,[1-slot]:defense});
 function press(act,aim={}){
  const edge={x:0,z:0,...aim,act};
  const cmd=localCombatCommand(m,a,b,edge,v,rushRoute,canCover,senton);
  const advice=localCombatAdvice(m,a,b,edge,v,canCover,senton,{},rushRoute);
  const label=advice?.[act==='grapple'?'grab':act]??contextualChoice(m,a,b,cmd).word;
  tick(cmd);
  return label;
 }
 return {m,a,b,tick,press};
}

export function postSequence({slot=0,venue='dome',act='fly',down=false,twist=false,evade=false,sample}={}){
 const {m,a,b,tick,press}=setupPost(slot,venue);
 const frames=[],ticks=[];
 const snap=()=>{if(sample&&ticks.at(-1)!==m.tick){frames.push(sample(m));ticks.push(m.tick)}};
 press('corner');
 assert.equal(a.mode,'perched');
 for(let i=0;i<30;i++){if(i%6===0)snap();tick()}
 if(down)Object.assign(b,{mode:'down',landed:true,age:30,duration:180});
 const hp=b.hp;
 const label=press(act,twist?{x:slot?-1:1,z:1}:{});
 const id=a.action;
 assert.equal(a.mode,'attack');
 assert.equal(m.events.filter(e=>e.type==='takeoff').length,1);
 if(['fly','smack','kung'].includes(act))assert.equal(a.inputFeedback.act,act);
 const start=m.tick;
 let contact;
 while(m.tick-start<150&&!contact){
  if((m.tick-start)%3===0)snap();
  tick({},evade?{x:slot?1:-1,z:1,run:true}:{});
  contact=m.events.find(e=>['dive-hit','dive-miss'].includes(e.type));
 }
 assert.ok(contact);
 assert.equal(contact.move,id);
 assert.equal(contact.contact.outcome,evade?'evaded':'hit');
 assert.equal(contact.slot,slot);
 assert.equal(contact.target,1-slot);
 assert.equal(b.hp<hp,!evade);
 snap();
 for(let i=1;i<=180;i++){tick();if([3,6,12,18,24,36,48,72,120,180].includes(i))snap()}
 assert.equal(a.mode,'ready');
 assert.equal(m.events.filter(e=>['dive-hit','dive-miss'].includes(e.type)).length,1);
 return {id,label,frames,ticks,action:id,input:{act},context:'Input fixture',family:'Top rope',
  impact:[{outcome:contact.contact.outcome,t:contact.t}]};
}
