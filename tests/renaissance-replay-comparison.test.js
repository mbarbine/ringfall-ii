import {test} from 'node:test';
import assert from 'node:assert/strict';
import {geometricAngle,nearAxis,compareDirection,withDirections} from '../tools/renaissance/replay-angle.mjs';
import {directions,compareBranches} from '../tools/renaissance/replay-comparison.mjs';
import {integrate} from '../tools/renaissance/replay-integrator.mjs';
import {playScripts,planPlay,forecast} from '../tools/renaissance/standing-play-plan.mjs';

test('preserve signed quadrants on the axes and the original nonfinite conventions',()=>{
  for(const fun of [geometricAngle,nearAxis])for(const y of [Infinity,1,0,-0,-1,-Infinity,NaN])
    for(const x of [Infinity,1,0,-0,-1,-Infinity,NaN])
      if(!x||!y||!Number.isFinite(x)||!Number.isFinite(y))assert.ok(Object.is(fun(y,x),Math.atan2(y,x)));
});

test('the low part of pi/2 matters for near-horizontal hits in either direction',()=>{
  for(const sign of [-1,1])for(const fun of [geometricAngle,nearAxis]){
    assert.equal(fun(sign*.7300000000000001,-2.265596578422604e-17),sign*Math.PI/2);
    assert.equal(fun(sign*.99,-6.735557395310449e-18),sign*Math.PI/2);
    assert.equal(fun(sign,-1e-16),sign*(Math.PI/2+Number.EPSILON));
    assert.notEqual(fun(sign,-1e-12),fun(sign,1e-12));
  }
});

test('the full angle path is continuous at each reduction boundary',()=>{
  let prior=-Math.PI;
  for(let i=-2048;i<=2048;i++){
    const theta=i*Math.PI/2048,y=Math.sin(theta),x=Math.cos(theta),a=geometricAngle(y,x);
    assert.ok(Math.abs(theta-a)<1e-15);
    assert.ok(a>=prior);
    if(i!==-2048)assert.ok(Math.abs(a-prior-Math.PI/2048)<2e-15);
    prior=a;
  }
  for(const base of [Math.SQRT2-1,1,1+Math.SQRT2])for(const s of [-1,1])
    for(const offset of [-1e-12,-1e-16,0,1e-16,1e-12]){
      const x=s*(base+offset);
      assert.ok(Math.abs(geometricAngle(1,x)-Math.atan2(1,x))<1e-15);
    }
});

test('the private selector is synchronous, scoped and never rewrites historical sources',()=>{
  const fn=Math.atan2;
  assert.throws(()=>withDirections('angle',()=>withDirections('native',()=>{})),/Invalid/);
  assert.throws(()=>withDirections('unknown',()=>{}),/Invalid/);
  assert.equal(compareDirection(1,-2e-17),fn(1,-2e-17));
  assert.equal(Math.atan2,fn);
  const code='const a=Math.atan2(y,x);';
  for(const path of ['../src/simulation.js','src/legacy/rules38/src/simulation.js','src/archive/authority.js',
    'src/../src/action.js','tools/evidence.mjs','node_modules/lib/index.js'])assert.equal(directions(code,path),null);
  assert.equal(directions(code,'src/simulation.js'),'const a=__reviewDirection(y,x);');
  assert.throws(()=>directions('__reviewDirection = Math.atan2(0,1)','src/angle.js'));
});

test('unmodified full states, decision clocks and recorded inputs stay independent',async()=>{
  const p=planPlay('smoke',0),c=p.cases.find(c=>c.host==='harness');
  const record=forecast(playScripts('smoke',0)[c.trial],c.beat,false);
  const before=JSON.stringify(record);
  const native=await integrate(record,'native');
  assert.deepEqual(native.states,record.states);assert.deepEqual(native.decisions,record.decisions);
  assert.equal(JSON.stringify(record),before);
  await assert.rejects(integrate({...record,options:{...record.options,rules:38}},'native'));
  await assert.rejects(integrate({...record,tape:[{count:1025,value:{packet:{}}}]},'native'));
  const values=Object.fromEntries(['native','axis','angle'].map(m=>[m,{node:native,browser:structuredClone(native)}]));
  values.axis.browser.states[0]='1'.repeat(64);
  values.angle.browser.decisions[1]='2'.repeat(64);
  const compared=compareBranches(record,values);
  assert.equal(compared.axis.firstCrossEngine,1);
  assert.equal(compared.axis.browserChanged,1);
  assert.equal(compared.axis.nodeChanged,null);
  assert.equal(compared.angle.browserDecision,2);
  assert.equal(compared.angle.decisionCrossEngine,2);
  assert.equal(compared.angle.browserDecisionChanged,2);
  assert.equal(compared.angle.firstCrossEngine,null);
  native.states.shift();
  assert.throws(()=>compareBranches(record,values),/incomplete/);
});
