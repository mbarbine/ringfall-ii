import test from 'node:test';
import assert from 'node:assert/strict';
import {BoxGeometry,Object3D,Vector3} from 'three';
import {inspectCarryGoal,inspectCarryTargets} from '../../tools/dockyard/support-goals.mjs';

function fixture(){
  const cube=new BoxGeometry(2,2,2),positions=cube.getAttribute('position');
  const points=Array.from({length:positions.count},(_,i)=>new Vector3().fromBufferAttribute(positions,i));
  const skin={indices:Array.from(cube.index.array),vertex:j=>points[j]};
  cube.dispose();
  const arm={first:.6,second:.6,limits:{min:.055,max:2.7},tip:new Object3D(),upper:new Object3D()};
  arm.upper.position.x=1.5;
  arm.tip.position.x=.75;
  const goal=(x,side=1)=>({name:'carry',side,goal:[x,0,0],goalErrorM:Math.abs(x-.75)});
  return {arm,skin,goal};
}

test('classify the original wrist target independently of the actual wrist and reach',()=>{
  const {arm,skin,goal}=fixture();
  const patch=goal(.75);
  const inside=inspectCarryGoal(skin,arm,patch,.005);
  assert.equal(inside.errorM,0);
  assert.equal(inside.depthM,.25);assert.equal(inside.depthOver,true);
  assert.deepEqual(inside.nearest,[1,0,0]);
  assert.equal(inside.reachOver,false);
  assert.equal(inspectCarryGoal(skin,arm,patch,.25).depthOver,false);
  patch.goal[0]=10;assert.equal(inside.goal[0],.75);
  const outside=inspectCarryGoal(skin,arm,goal(1.25),.005);
  assert.equal(outside.distanceM,.25);
  assert.equal(outside.depthM,0);assert.equal(outside.depthOver,false);
  assert.equal(outside.reachOver,true);
  assert.ok(outside.reachM>outside.spanM);
  const far=inspectCarryGoal(skin,arm,goal(3),.005);
  assert.equal(far.reachOver,true);
  assert.ok(far.reachM<far.spanM);
});

test('a seam or boundary stays inconclusive even when the target exactly matches the wrist',()=>{
  const {arm,skin,goal}=fixture();
  const edge=inspectCarryGoal(skin,arm,goal(1),0);
  assert.equal(edge.state,'boundary');
  assert.equal(edge.depthM,null);assert.equal(edge.depthOver,null);
  assert.throws(()=>inspectCarryGoal(skin,arm,{...goal(1),goalErrorM:0},1),/disagree/);
  for(const patch of [{name:'collar'},{side:0},{goal:[1,0,NaN]},{goalErrorM:null}])
    assert.throws(()=>inspectCarryGoal(skin,arm,{...goal(1),...patch},1),/original carry/);
  assert.throws(()=>inspectCarryGoal(skin,arm,goal(1),NaN),/original carry/);
  skin.indices.splice(0,6);
  arm.tip.position.set(0,0,0);
  const seam=inspectCarryGoal(skin,arm,{...goal(0),goalErrorM:0},0);
  assert.equal(seam.state,'uncertain');
  assert.equal(seam.depthM,null);assert.equal(seam.depthOver,null);
  arm.limits=null;
  assert.throws(()=>inspectCarryGoal(skin,arm,{...goal(0),goalErrorM:0},0),/elbow limits/);
});

test('each loaded frame refits the receiver and checks both sides of the chosen holder',()=>{
  for(const seat of [0,1]){
    const {arm,skin,goal}=fixture(),calls=[];
    const actor={contacts:[-1,1].map(side=>({side,arm}))};
    const base={probes:[],actors:[]};
    base.actors[seat]=actor;
    base.probes[1-seat]={skin,update(){calls.push('refit');}};
    const frames=[null,...[1,2].map(tick=>{
      const players=[];players[seat]={grip:[goal(.75),goal(tick===1?1:3,-1)]};
      return {tick,players};
    })];
    const track={frames,metrics:{grip:{peakGoalM:.004}}};
    const run=()=>inspectCarryTargets(base,track,seat,{first:1,last:2},(_,frame)=>calls.push(frame.tick));
    const r=run();
    assert.deepEqual(calls,[1,'refit',2,'refit']);
    assert.equal(r.allowanceM,.005);
    assert.deepEqual(r.rows.map(x=>[x.tick,x.side]),[[1,-1],[1,1],[2,-1],[2,1]]);
    assert.equal(r.inside,2);assert.equal(r.uncertain,1);assert.equal(r.depthOver,2);
    assert.equal(r.reachOver,1);assert.equal(r.peakDepthM,.25);
    frames[2].players[seat].grip[1].side=1;
    assert.throws(run,/Missing carry side/);
    frames[2].players[seat].grip.pop();
    assert.throws(run,/two carry goals/);
    frames.pop();
    assert.throws(run,/Missing loaded frame/);
  }
});
