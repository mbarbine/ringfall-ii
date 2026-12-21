import test from 'node:test';
import assert from 'node:assert/strict';
import {observedMove} from './browser/observed-move.mjs';
const move='aerial_kick',instance=11;
const started={slot:0,move,status:'started',tick:30,actionInstance:instance};
const frame=(t,x,kick=0,options={})=>({poseTick:t,players:[{slot:0,move,instance,bones:{
 pelvis:[x,0,0],head:[x,1,0],chest:[x,.7,0],leftHand:[x,0,1],rightHand:[x,0,-1],
 leftFoot:[x,-1,kick],rightFoot:[x,-1,0]},...options}]});
const run=(frames,receipts=[started])=>observedMove({frames,receipts},{slot:0,move,afterTick:30});
test('only the exact new command and advancing presentation frames can qualify',()=>{
 assert.equal(run([frame(30,0),frame(31,3)],[{...started,tick:29}]),null);
 assert.equal(run([frame(30,0),frame(30,3),frame(31,4,1,{instance:42})]).frames,1);
 assert.equal(run([frame(30,0),frame(31,4,1,{bones:{}})]).frames,1);
 assert.equal(run([frame(30,0),frame(31,4)],[{...started,slot:1}]),null);
});
test('a motionless rig cannot pass on a game-state receipt or world translation',()=>{
 const empty=run([]);
 assert.equal(empty.frames,0);
 const slide=run([frame(30,0),frame(31,2),frame(32,3)]);
 assert.equal(slide.travel,3);assert.equal(slide.articulation,0);
 const kick=run([frame(30,0),frame(31,1,.25),frame(32,2,.5)]);
 assert.ok(kick.articulation>.25);assert.equal(kick.firstPoseTick,30);
 const rotated=frame(31,1);
 for(const v of Object.values(rotated.players[0].bones)) {
  const [x,y,z]=v; v[0]=3+z; v[1]=y; v[2]=-(x-1);
 }
 assert.equal(run([frame(30,0),rotated]).articulation,0);
});
