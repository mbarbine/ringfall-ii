// tools/headbutt-fit.mjs
// Inspect the first confirmed contact through the live Headbutt action.
// Run independently of the regular suite to keep all ordered pairs affordable.
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {preload,fittedActor} from './grip-continuity.mjs';
import {createMatch,step} from '../src/simulation.js';
import {roster} from '../src/league.js';
import {poseCard} from '../src/ensemble.js';

const position=bone=>bone.getWorldPosition(new Vector3());
const ids=roster.map(x=>x.id);
await preload(ids);
const home=ids.map(fittedActor),away=ids.map(fittedActor);
let min=Infinity,max=0,soleError=0,count=0;

function check(first,second){
  const ids=[first.id,second.id];
  const match=createMatch({mode:'singles',ids,seed:17,venue:'dome',directRoutes:'ring-v2'});
  const [a,b]=match.players;
  Object.assign(a,{x:-.55,z:0,angle:Math.PI/2});
  Object.assign(b,{x:.55,z:0,angle:-Math.PI/2});
  const actors=[first,second];
  for(let tick=-10;tick<=12;tick++){
    step(match,[tick===0?{act:'headbutt',pressId:1}:{},{}]);
    poseCard(actors,match);
    if(!a.hit)continue;
    assert.equal(a.action,'headbutt');
    assert.equal(match.events.at(-1)?.outcome,'hit',ids.join(' vs '));
    const gap=position(first.bones.head).distanceTo(position(second.bones.head));
    assert.ok(gap>.18 && gap<.255,ids+' head separation '+gap);
    for(const foot of first.contacts){
      const ankle=position(foot.leg.tip);
      const sole=ankle.y-.17*Math.sin(foot.roll)-foot.ankle.y*Math.cos(foot.roll);
      const error=Math.max(Math.abs(sole),ankle.distanceTo(foot.placed));
      assert.ok(error<.006,ids+' boot support '+error);
      soleError=Math.max(soleError,error);
    }
    min=Math.min(min,gap);
    max=Math.max(max,gap);
    count++;
    return;
  }
  assert.fail(ids+' missing headbutt hit');
}

try{
  for(const first of home){
    for(const second of away)if(first.id!==second.id)check(first,second);
    console.log({count,min,max,soleError});
  }
  assert.equal(count,ids.length*(ids.length-1));
}finally{
  for(const actor of [...home,...away])actor.release();
}
