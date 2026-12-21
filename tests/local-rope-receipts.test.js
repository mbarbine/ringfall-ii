// tests/local-rope-receipts.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {releaseRopeFollowup,clearRopeFollowup} from '../src/local-rope-followup.js';
import {noteLocalReservation} from '../src/local-reservation-receipt.js';
function fixture(){
 const m={version:39,phase:'live',tick:100,options:{mode:'singles'}};
 const f={slot:0,mode:'ring-in',age:20,duration:28,actionInstance:4,outside:true};
 const p={slot:1,mode:'ready',outside:false};
 const history=[{pressId:1,act:'kick',at:123,status:'dispatched'},{pressId:2,act:'punch',at:124,status:'dispatched'}];
 const events=[];
 const note=(cmd,status,reason)=>{events.push([cmd.pressId,status,reason]);noteLocalReservation(history,cmd,status,reason);};
 const send=(cmd={})=>releaseRopeFollowup(m,f,p,cmd,note);
 const edge={pressId:1,act:'kick',x:1,z:0};
 assert.equal(send(edge).act,null);
 return {m,f,p,history,events,note,send,edge};
}
test('reservation stays queued until the same physical edge dispatches',()=>{
 const {f,history,events,send,edge}=fixture();
 assert.equal(history[0].status,'queued');
 Object.assign(f,{mode:'ready',age:0,actionInstance:5,outside:false});
 assert.deepEqual(send(),edge);
 assert.equal(history[0].status,'dispatched');assert.equal(history[0].at,123);
 assert.equal(send().act,undefined);assert.equal(events.length,2);
});
for(const [name,mutate,status,reason] of [
 ['guard',x=>x.send({guard:true}),'canceled','defense'],
 ['neutral',x=>x.send({neutral:true}),'canceled','ownership'],
 ['pause',x=>clearRopeFollowup(x.m,x.note),'canceled','input-reset'],
 ['new input',x=>x.send({act:'punch',pressId:2}),'canceled','replaced'],
 ['target moves',x=>{x.p.outside=true;x.send();},'canceled','target-changed'],
 ['timeout',x=>{x.m.tick=110;x.send();},'expired','crossing-expired'],
 ['interrupted crossing',x=>{x.f.mode='stun';x.send();},'canceled','interrupted'],
 ['match result',x=>{x.m.result={winner:1};x.send();},'canceled','unavailable'],
])test(name+' closes the original local reservation once',()=>{
 const x=fixture();mutate(x);
 assert.equal(x.history[0].status,status);assert.equal(x.history[0].reason,reason);
 assert.equal(x.history[0].authority,undefined);assert.equal(x.history[0].at,123);
 assert.equal(x.events.filter(e=>e[0]===1).length,2);
 clearRopeFollowup(x.m,x.note);assert.equal(x.events.filter(e=>e[0]===1).length,2);
});
test('local callbacks cannot overwrite terminal authority or revive canceled inputs',()=>{
 const history=[{pressId:1,status:'dispatched',authority:{status:'started'}},{pressId:2,status:'canceled'}];
 noteLocalReservation(history,{pressId:1},'queued','rope');
 noteLocalReservation(history,{pressId:2},'dispatched');
 assert.equal(history[0].status,'dispatched');assert.equal(history[1].status,'canceled');
});
