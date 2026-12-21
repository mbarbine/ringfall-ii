// tools/mount-sequence.mjs
import assert from 'node:assert/strict';
import {createMatch,step} from '../src/simulation.js';
import {guidance} from '../src/controls.js';
import {groundedDefenseCue} from '../src/grounded-defense-cue.js';

export const scenarios={
 head:'Head → body → head',body:'Body → head → body',guard:'Blocked second strike',
 roll:'Last clear roll',late:'Late roll caught',kickoff:'Kick off at landing',
 bridge:'Bridge after a block',cancel:'Attacker cancels',overflow:'Fourth press rejected'
};
export function mountSequence(kind,{slot=0,venue='dome',ids=['chad','dale'],sample}={}){
 const m=createMatch({mode:'singles',venue,ids,seed:17,spacing:'footwork-v3',directRoutes:'ring-v2'});
 const a=m.players[slot],b=m.players[1-slot];
 Object.assign(a,{x:.28,z:-1.25});
 Object.assign(b,{x:-.9,z:0,angle:0,mode:'down',age:30,duration:300,landed:true});
 const hp=b.hp,frames=[],ticks=[];
 const tick=(cmd={},defense={})=>step(m,{[slot]:cmd,[1-slot]:defense});
 const snap=()=>{if(sample){frames.push(sample(m));ticks.push(m.tick)}};
 tick({act:'punch',guard:true});
 assert.equal(a.action,'mount');
 const start=m.tick;
 snap();
 const keys=kind==='body'?['kick','punch','kick']:['punch','kick','punch'];
 const blocked=kind==='bridge'?45:kind==='guard'?66:0;
 const escape={roll:19,late:20,kickoff:26,bridge:46}[kind];
 for(let t=1;t<=140;t++){
  const cmd={},defense={};
  if([3,5,7].includes(t))cmd.act=keys[(t-3)/2];
  if(kind==='overflow'&&t===9)cmd.act='punch';
  if(kind==='cancel'&&t===30)cmd.act='dodge';
  if(t===blocked)defense.guard=true;
  if(t===escape){
   const tip=guidance(m,b,{});
   assert.equal(tip.kick,({roll:'Roll',late:'Wait',kickoff:'Kick off',bridge:'Bridge'})[kind]);
   if(t<=20)assert.equal(groundedDefenseCue(m,b).kind,t===19?'roll':'guard');
   defense.act='kick';
  }
  tick(cmd,defense);
  if(t===escape && kind!=='late')assert.equal(b.inputFeedback.status,'started');
  if(t%4===0||[19,20,25,26,45,46,66,87].includes(t))snap();
 }
 const hits=m.events.filter(e=>e.mat&&e.attacker===slot&&e.outcome);
 const expected=({guard:3,bridge:2,head:4,body:4,overflow:4})[kind]??1;
 assert.equal(hits.length,expected);
 assert.equal(hits[0].move,'mount');
 for(const [i,e] of hits.entries()){
  const age=[25,45,66,87][i];
  assert.equal(e.t-start,age);
  assert.equal(e.defender,b.slot);
  assert.equal(e.outcome,age===blocked?'block':kind==='roll'?'evade':'hit');
  assert.equal(e.loss>0,e.outcome==='hit');
  if(i)assert.equal(e.zone,keys[i-1]==='kick'?'body':'head');
 }
 assert.ok(Math.abs(hits.reduce((sum,e)=>sum+e.loss,0)-(hp-b.hp))<.025);
 assert.equal(hits.filter(e=>e.mountFinish).length,Number(expected===4));
 const reversal=m.events.filter(e=>e.move==='bridge_escape');
 assert.equal(reversal.length,Number(kind==='bridge'));
 if(reversal.length)assert.equal(reversal[0].slot,b.slot);
 const receipts=a.inputReceipts;
 const queued=receipts.filter(r=>r.status==='queued');
 assert.equal(queued.length,3);
 for(const [i,q] of queued.entries()){
  const closed=receipts.filter(r=>r.pressId===q.pressId&&r.status!=='queued');
  assert.equal(closed.length,1);
  assert.equal(closed[0].status,i+1<expected?'started':'canceled');
  if(i+1<expected)assert.equal(closed[0].move,hits[i+1].move);
 }
 assert.equal(receipts.filter(r=>r.reason==='queue-full').length,Number(kind==='overflow'));
 assert.equal(a.mode,'ready');
 assert.ok(!a.matPlay&&!b.matPlay);
 return {name:scenarios[kind],id:'mount',family:'Mount',context:'Input fixture',frames,ticks,input:{act:'Guard + Punch'},
   impact:[...hits,...reversal].map(e=>({outcome:(e.zone??'bridge')+' '+(e.outcome??'escape'),t:e.t}))};
}
