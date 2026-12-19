// tests/motion-situation.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {motionSituation} from '../src/contextual-motion-input.js';
import {simpleCombatInput,simpleCombatControlAdvice} from '../src/simple-combat-input.js';
import {rushRoute} from '../src/breakneck.js';
const m={version:39,tick:100,phase:'live',options:{mode:'singles'},objects:[]};
const f={slot:0,mode:'ready',x:0,z:0,angle:Math.PI/2,outside:false,stamina:100,hype:0,age:8,runTicks:12,vx:4,vz:0,speed:4};
const p={slot:1,mode:'ready',x:1.3,z:0,outside:false};
const v={ring:true,x:5.75,z:4.25};
const edge=Object.freeze({act:'kick',x:1,z:0,run:true,pressId:1});
const send=(a,b=p,raw=edge,match=m)=>simpleCombatInput(match,a,b,raw,v,rushRoute);
test('actual approach, not a stale sprint counter, owns the running assist',()=>{
 const good=send(f);assert.equal(good.act,'kung');assert.equal(rushRoute(m,f,p,good),'stampede_kick');
 for(const [vx,vz] of [[0,0],[.2,0],[-4,0],[0,4],[-3,3]]){
  const a={...f,vx,vz,speed:Math.hypot(vx,vz)};
  assert.equal(motionSituation(m,a,p,edge,v).runningRush,false);
  assert.equal(send(a),edge);
  assert.equal(simpleCombatControlAdvice(m,a,p,edge,v,undefined,undefined,rushRoute),null);
 }
 const cross={...edge,x:Math.SQRT1_2,z:Math.SQRT1_2};
 assert.equal(rushRoute(m,f,p,send(f,p,cross)),'scythe_sweep');
 const coast={...f,runTicks:0,rebound:30};const coastEdge={...edge,run:false,x:0};
 assert.equal(send(coast,p,coastEdge).act,'kung');
});
test('committed jump heading outranks a last-second contradictory stick direction',()=>{
 const air={...f,mode:'jump',jumpRun:true,vx:0,vz:0,speed:0};
 const raw={...edge,run:false};
 assert.equal(send(air,p,raw).act,'kung');
 for(const angle of [-Math.PI/2,0,Math.PI]){
  const a={...air,angle};assert.equal(send(a,p,raw),raw);
 }
 const direct={...raw,act:'kung'};assert.equal(send({...air,angle:-Math.PI/2},p,direct),direct);
});
test('ownership, target surface, aerial opponent and counter windows prevent unsolicited rush promotion',()=>{
 const air={...f,mode:'jump',jumpRun:true};
 for(const a of [f,air]){
  for(const owner of ['wire','surge','commit','inside','haul','rack','matPlay','groundPress','afterThrow'])
   assert.equal(send({...a,[owner]:{}}),edge,owner);
  assert.equal(send({...a,guardContact:{t:95}}),edge);
  assert.equal(send(a,p,edge,{...m,objects:[{owner:0}]}),edge);
  for(const b of [{...p,outside:true},{...p,mode:'down'},{...p,mode:'attack',flight:{}},{...p,mode:'attack',airFrom:{}},{...p,mode:'held'}])assert.equal(send(a,b),edge);
  assert.equal(send(a,p,edge,{...m,result:{winner:0}}),edge);
 }
 const perch={...f,mode:'perched'};const slam={...edge,act:'slam'};
 assert.equal(send(perch,p,slam).act,'grapple');
 assert.equal(send({...perch,wire:{}},p,slam),slam);
 const prop={...m,objects:[{owner:0}]};
 const corner={...f,x:v.x-.4,z:v.z-.4};const climb={act:'corner',pressId:5};
 assert.equal(send(corner,p,climb,prop),climb);
});
test('both seats, nine directional intents, approach/retreat and mirrored flight preserve press identity',()=>{
 const dirs=[[0,0],[1,0],[-1,0],[0,1],[0,-1],[.707,.707],[.707,-.707],[-.707,.707],[-.707,-.707]];
 let count=0;
 for(const sign of [-1,1])for(const speed of [0,.2,2,4])for(const mode of ['ready','jump'])for(const [x,z] of dirs)for(const act of ['punch','kick','grapple','slam','throw','drag','fly','headbutt','kung','smack','jump','action','corner','dodge','prop','taunt']){
  const a=Object.freeze({...f,slot:sign===1?0:1,angle:sign*Math.PI/2,vx:speed*sign,speed,mode,jumpRun:mode==='jump'});
  const b=Object.freeze({...p,slot:1-a.slot,x:sign*1.3});
  const cmd=Object.freeze({act,x:x*sign,z,run:true,pressId:++count});
  const out=send(a,b,cmd);assert.equal(out.pressId,cmd.pressId);
  assert.deepEqual(send(a,b,cmd),out);
  if(out.act!==act){assert.ok(rushRoute(m,a,b,out));if(mode==='ready')assert.ok(speed>=1.5);}
  const guard=Object.freeze({...cmd,guard:true});assert.equal(send(a,b,guard),guard);
 }
 assert.equal(count,2304);
});
