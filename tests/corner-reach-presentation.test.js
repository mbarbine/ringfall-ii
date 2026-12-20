// tests/corner-reach-presentation.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {startActionInstance,completeTransition} from '../src/action-state.js';
import {sampleAction,publicFrame,packFrame,readFrame} from '../src/broadcast.js';
test('perch ownership survives dated action history, interpolation and compact room packets',()=>{
 const previous={slot:0,rules:39,mode:'ready',action:null,actionInstance:4,actionStartedAt:95,age:5,actionTransitions:[]};
 const f={...previous,clock:101,mode:'attack',action:'grapple_miss',target:1,age:0,duration:30};
 startActionInstance(f);
 f.perchReach={slot:1,perchInstance:9,reachInstance:5};
 completeTransition(f);
 assert.deepEqual(f.actionTransitions.at(-1).perchReach,f.perchReach);
 assert.equal(sampleAction(previous,f,100,100.5,102).perchReach,undefined);
 assert.deepEqual(sampleAction(previous,f,100,101,102).perchReach,f.perchReach);
 const m={version:39,options:{},tick:101,phase:'live',serial:0,events:[],players:[f,{slot:1,rules:39,mode:'perched',actionInstance:9}],table:{broken:false}};
 const prior=publicFrame({...m,tick:100,players:[previous,m.players[1]]},0);
 const packet=JSON.parse(JSON.stringify(packFrame(m,0,undefined,undefined,100,0)));
 assert.deepEqual(publicFrame(m,1).players[0].perchReach,f.perchReach);
 assert.deepEqual(readFrame(prior,packet).players[0].perchReach,f.perchReach);
 const next={...f,clock:102,mode:'ready',action:null,age:0,perchReach:undefined};
 startActionInstance(next);
 assert.equal(sampleAction(f,next,101,102,103).perchReach,undefined);
});
test('the recorded landed corner transition reaches the interpolated receiver',()=>{
 const previous={mode:'perched',actionInstance:9,actionStartedAt:80,age:38,actionTransitions:[]};
 const next={...previous,rules:39,clock:118,mode:'down',age:0,duration:129,landed:true};
 startActionInstance(next);
 next.cornerLanding={x:5.5,z:4,dx:-1.12,dz:-.94,angle:0,turn:1};
 completeTransition(next);
 const rendered=sampleAction(previous,next,117,118,119);
 assert.equal(rendered.landed,true);assert.deepEqual(rendered.cornerLanding,next.cornerLanding);
});
