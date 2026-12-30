import test from 'node:test';
import assert from 'node:assert/strict';
import {crossesRail,inspectDevelopmentLull,reference} from '../tools/renaissance/lull.mjs';

test('rail line measurement covers both directions and distinguishes a clear corner',()=>{
  const rail={x:0,z:0,rx:1.15,rz:.36};
  const a={x:0,z:-.68},b={x:0,z:.68};
  assert.equal(crossesRail([a,b],rail),true);
  assert.equal(crossesRail([b,a],rail),true);
  assert.equal(crossesRail([a,b],null),false);
  assert.equal(crossesRail([a,{x:1,z:-.65}],rail),false);
  const corner=[{x:-1.5,z:0},{x:0,z:2}];
  assert.equal(crossesRail(corner,rail),false);
  assert.equal(crossesRail(corner,rail,.15),true);
});

test('the original normal backstage CPU card advances through an obstructed cover and a long contact gap',()=>{
  const result=inspectDevelopmentLull();
  const {control,reciprocal,gap,press,postEscape:post,nextContact,experiment}=result;
  assert.equal(reference.partition,'league-development-validation');
  assert.equal(control.stateSha256,'9550ed4419dbbf54e5a076a598efabea6557a416096a452c3aa53793acac17ea');
  assert.equal(control.eventsSha256,'523a327419846e11fdc39db8c941353b76a360cb4ec44d102593c439043c2ae0');
  assert.equal(reciprocal.stateSha256,'f57154bb1969f8128450dbc3a35621c0a35535ceef6413d582ae932f11d903fa');
  assert.deepEqual([control.ticks,reciprocal.ticks,control.quiet,reciprocal.quiet],[7199,3489,3148,361]);
  assert.equal(result.observedStateAndEventsVerified,true);
  assert.equal(result.tracedTicks,control.ticks);
  assert.deepEqual([gap.from.tick,gap.to.tick,gap.ticks],[3854,7002,3148]);
  assert.deepEqual([press.tick,press.duration,press.secured,press.escape,press.ready],[3879,52,3931,4042,4073]);
  assert.deepEqual(press.rootInsideRailTicks,Array.from({length:11},(_,i)=>3898+i));
  assert.deepEqual([post.from,post.to,post.ticks],[4074,7001,2928]);
  assert.equal(post.segmentCrossesRail,post.ticks);
  assert.equal(post.oppositeSides,post.ticks);
  assert.equal(post.minimumRange,1.36);
  assert.deepEqual(post.misses,{short:48,evade:2});
  assert.deepEqual(post.roles.map(r=>r.movingCommands),[1695,2109]);
  assert.deepEqual(post.roles.map(r=>r.inwardAtFaceWithZeroVz),[578,1292]);
  assert.ok(post.roles.every(r=>r.hpChange===0&&r.scheduled===post.ticks&&r.rootTravelMetres>40));
  assert.equal(nextContact.commands[0].act,'grapple');
  assert.equal(nextContact.priorSegmentCrossesRail,true);
  assert.equal(nextContact.segmentCrossesRail,true);
  assert.deepEqual(nextContact.positions.map(p=>p.mode),['grip','held']);
  assert.equal(experiment.tick,4327);
  assert.equal(experiment.unchanged.checkpointVerified,true);
  assert.equal(experiment.unchanged.first,null);
  assert.equal(experiment.unchanged.endTick,experiment.tick+experiment.horizon);
  assert.equal(experiment.forks.length,2);
  for(const {slot,detour,direct,matchedOwnership} of experiment.forks){
    assert.equal(matchedOwnership,true);
    assert.equal(detour.inputTicks,[43,37][slot]);
    assert.ok(detour.inputTicks<=experiment.maxInputs);
    assert.equal(detour.first.delay,[72,37][slot]);
    assert.equal(detour.first.seat,0);
    assert.equal(detour.first.outcome,'hit');
    assert.equal(detour.first.segmentCrossesRail,false);
    assert.ok(detour.cleared<detour.first.tick);
    assert.equal(direct.cleared,null);
    assert.equal(direct.first,null);
    assert.equal(direct.endTick,experiment.tick+experiment.horizon);
    assert.ok([detour,direct].every(r=>r.replayVerified&&r.axesOnly));
  }
});
