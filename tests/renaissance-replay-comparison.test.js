import {test} from 'node:test';
import assert from 'node:assert/strict';
import {geometricAngle,nearAxis,compareDirection,withDirections} from '../tools/renaissance/replay-angle.mjs';
import {directions,compareBranches} from '../tools/renaissance/replay-comparison.mjs';
import {referenceAngle} from '../tools/renaissance/reference-angle.mjs';
import {integrate} from '../tools/renaissance/replay-integrator.mjs';
import {playScripts,planPlay,forecast} from '../tools/renaissance/standing-play-plan.mjs';

test('preserve signed quadrants on the axes and the original nonfinite conventions',()=>{
  for(const fun of [geometricAngle,nearAxis,referenceAngle])for(const y of [Infinity,1,0,-0,-1,-Infinity,NaN])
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

test('the detached arm64 Node 24 reference keeps the measured last bit through quadrant changes',()=>{
  // Numeric fixtures from an unmodified arm64 Node 24.24.0 process.
  // Deliberately independent of the test host's trigonometric library.
  const vectors=[
    [.08626125450246036,.25071868067607284,.3313696714115995],
    [.4242139393463731,-.05654150550253689,1.7033007185133362],
    [1,-1e-16,1.5707963267948968],
    [.7300000000000001,-2.265596578422604e-17,1.5707963267948968],
    [1,-(2**-61),1.5707963267948966],[1,-(2**-60),1.5707963267948968],
    [7,16,.4124104415973873],[11,16,.6022873461349642],
    [19,16,.870903457075653],[39,16,1.1814796049617557],
    [-3.5,-1.6,-1.9995743542409132],[1/1024,1.3,.0007512017817748051],
    [Number.MIN_VALUE,2,0]
  ];
  const original=Math.atan2;
  for(const [y,x,expected] of vectors)for(const sign of [-1,1]){
    assert.equal(referenceAngle(sign*y,x),sign*expected);
    assert.equal(withDirections('reference',()=>compareDirection(sign*y,x)),sign*expected);
  }
  assert.equal(Math.atan2,original);
  assert.equal(compareDirection(1,-1e-17),original(1,-1e-17));
  for(const t of [2**-29,7/16,11/16,19/16,39/16,2**61])
    for(const scale of [1-Number.EPSILON,1,1+Number.EPSILON])for(const x of [-1,1]){
      const y=t*scale;
      assert.ok(Math.abs(referenceAngle(y,x)-geometricAngle(y,x))<1e-15);
    }
});

test('the reference comparison distinguishes two matching engines from an unchanged source recording',()=>{
  const record={states:['2'.repeat(64)],decisions:['3'.repeat(64)]};
  const pair=r=>({node:structuredClone(r),browser:structuredClone(r)});
  const a=pair(record),b=pair(record);
  assert.throws(()=>compareBranches(record,{native:a},true),/missing reference/);
  const changed={states:['4'.repeat(64)],decisions:['5'.repeat(64)]};
  const observed=compareBranches(record,{native:a,reference:pair(changed)},true);
  assert.deepEqual(Object.keys(observed),['native','reference']);
  assert.equal(observed.reference.firstCrossEngine,null);
  assert.equal(observed.reference.decisionCrossEngine,null);
  assert.equal(observed.reference.nodeChanged,1);
  assert.equal(observed.reference.nodeDecision,1);
  b.browser.states[0]='6'.repeat(64);
  const drift=compareBranches(record,{native:a,reference:b},true);
  assert.equal(drift.reference.firstCrossEngine,1);
  assert.equal(drift.reference.nodeChanged,null);
  assert.throws(()=>compareBranches(record,{native:pair(changed),reference:b},true),/ordinary Node/);
});
