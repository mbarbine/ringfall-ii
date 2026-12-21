// tools/corner-sequence.mjs
import assert from 'node:assert/strict';
import {createMatch,step,canSlip,canCheckRush} from '../src/simulation.js';

// Only the initial spacing is arranged. Every transition uses a controller input.
export function cornerSequence({slot=0,act='fly',outcome='hit',venue='dome',x=1,z=1,sample,finish,late=false}={}){
 const m=createMatch({mode:'singles',ids:['chad','dale'],venue,seed:17,spacing:'footwork-v3',directRoutes:'ring-v2'});
 const a=m.players[slot],b=m.players[1-slot];
 a.x=0;b.x=x;a.z=b.z=0;
 const tick=(attack={},defense={})=>step(m,{[slot]:attack,[1-slot]:defense});
 if(late)for(let i=0;i<1800;i++)tick();
 const origin=m.tick;
 tick({act:'drag'});
 assert.equal(a.mode,'grip');
 while(m.tick-origin<25)tick();
 tick({act:'corner',x,z});
 assert.equal(b.mode,'whipped');
 while(m.tick-origin<180&&b.mode==='whipped')tick();
 assert.equal(b.mode,'cornered');
 const hp=b.hp,own=a.hp,hits=a.hits;
 tick({act});
 assert.equal(a.action,'corner_smash');
 assert.equal(a.inputFeedback.act,act);
 const duration=a.duration,start=m.tick,frames=[],ticks=[];
 const capture=()=>{if(sample){frames.push(sample(m));ticks.push(m.tick)}};
 capture();
 let pressed=false;
 while(a.mode==='rush'&&m.tick<start+duration+2){
  if(!pressed&&outcome==='miss'&&a.duration-a.age===25){
   assert.ok(canCheckRush(a));
   tick({act:'dodge'});pressed=true;
   assert.ok(a.rush.check);
  }else if(!pressed&&outcome==='evade'&&a.duration-a.age===13){
   assert.ok(canSlip(a));
   tick({},{act:'dodge'});pressed=true;
   assert.equal(b.mode,'sidestep');
  }else tick();
  if(a.rush?.check&&a.mode==='rush')assert.ok(!canSlip(a)&&!canCheckRush(a));
  if(a.mode!=='rush'||a.age%5===0)capture();
 }
 assert.equal(a.mode,'stun');
 const events=m.events.filter(e=>e.move==='corner_smash');
 assert.equal(events.length,1);
 const [e]=events;
 assert.deepEqual([e.outcome,e.attacker,e.defender,e.t],[outcome,slot,1-slot,m.tick]);
 assert.equal(e.loss,Math.round((hp-b.hp)*100)/100);
 assert.equal(e.loss>0,outcome==='hit');
 assert.equal(a.hits-hits,Number(outcome==='hit'));
 assert.equal(own-a.hp,outcome==='evade'?4:0);
 assert.equal(b.mode==='down',outcome==='hit');
 const contacts=m.events.filter(e=>e.contact?.kind==='splash');
 assert.equal(contacts.length,1);
 const c=contacts[0].contact;
 assert.deepEqual([c.t,c.surface,c.outcome],[e.t,outcome==='miss'?'mat':'pad',outcome==='evade'?'slip':outcome]);
 if(finish)return finish({m,a,b,tick});
 const after=b.hp;
 for(let i=1;i<=160;i++){
  tick();
  if([4,12,24,48].includes(i))capture();
 }
 assert.equal(a.mode,'ready');
 assert.equal(b.hp,after);
 return {action:'corner_smash',mode:'rush',duration,frames,ticks,input:{act},context:'Input fixture',
  impact:[{t:e.t,kind:e.type,outcome,loss:e.loss}]};
}
