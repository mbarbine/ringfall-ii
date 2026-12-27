// tests/proxy-evidence.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeProxyTier } from '../src/proxy-evidence.js';
import { absorbRecord, createTelemetryAggregate, mergeAggregate, TELEMETRY_SCHEMA } from '../src/match-telemetry.js';
import { proposeTable } from '../src/telemetry-analysis.js';
import { DIFFICULTY_TABLES } from '../src/cpu-difficulty-table.js';
test('first known cohort establishes its tier; zero observations cannot relabel it',()=>{
  assert.equal(mergeProxyTier(0,null,40,'normal'),'normal');
  assert.equal(mergeProxyTier(40,'normal',0,'hard'),'normal');
  assert.equal(mergeProxyTier(40,'normal',0,null),'normal');
});
test('same-tier evidence can be combined; mixed/unknown evidence remains unattributable',()=>{
  for(const tier of ['rookie','normal','hard']) assert.equal(mergeProxyTier(40,tier,40,tier),tier);
  assert.equal(mergeProxyTier(40,'normal',40,'hard'),null);
  assert.equal(mergeProxyTier(40,null,40,'hard'),null);
  assert.equal(mergeProxyTier(40,'normal',40,null),null);
  assert.equal(mergeProxyTier(80,null,40,'normal'),null);
  assert.equal(mergeProxyTier(0,null,40,'unexpected'),null);
});
test('mixed cohort cannot be recovered by changing merge order or adding more observations',()=>{
  const cohorts=[[40,'normal'],[50,'hard'],[60,'normal']];
  for(const order of [cohorts,[...cohorts].reverse(),[cohorts[1],cohorts[0],cohorts[2]]]){
    let count=0,tier=null;for(const [n,kind] of order){tier=mergeProxyTier(count,tier,n,kind);count+=n;}
    assert.equal(tier,null);
  }
});


const table=DIFFICULTY_TABLES['cpu-diff-v1'];
function record(difficulty) {
  return {schema:TELEMETRY_SCHEMA,difficulty,lengthTicks:600,result:{winner:1},fighters:[
    {slot:0,control:'proxy',archetype:'brawler',stats:{attempts:{jab:1},env:0,taunts:0,signatures:0,dives:0}},
    {slot:1,control:'cpu',archetype:'powerhouse',stats:{attempts:{jab:1},env:0,taunts:0,signatures:0,dives:0}},
  ]};
}
function cohort(tier, count=40) {const agg=createTelemetryAggregate();for(let i=0;i<count;i++)absorbRecord(agg,record(tier));return agg;}
test('actual proposal path retains valid single-tier evidence but refuses mixed cohorts',()=>{
  const normal=cohort('normal'); assert.equal(normal.proxyTier,'normal');
  const proposal=proposeTable(table,normal,'cpu-diff-v2'); assert.ok(proposal);
  assert.deepEqual(proposal.tiers.hard,table.tiers.hard);
  const hard=cohort('hard'); const merged=mergeAggregate(normal,hard);
  assert.equal(merged.proxy.matches,80);assert.equal(merged.proxyTier,undefined);
  assert.equal(proposeTable(table,merged,'cpu-diff-v2'),null);
  mergeAggregate(merged,cohort('normal'));assert.equal(proposeTable(table,merged,'cpu-diff-v2'),null);
});
test('historical unknown proxy tier and empty cohorts cannot manufacture attribution',()=>{
  const agg=cohort('normal');delete agg.proxyTier;
  const known=cohort('hard');mergeAggregate(agg,known);
  assert.equal(agg.proxyTier,undefined);assert.equal(proposeTable(table,agg,'cpu-diff-v2'),null);
  const same=cohort('normal');mergeAggregate(same,{...createTelemetryAggregate(),proxyTier:'hard'});
  assert.equal(same.proxyTier,'normal');absorbRecord(same,record('hard'));assert.equal(same.proxyTier,undefined);
  assert.equal(proposeTable(table,same,'cpu-diff-v2'),null);
});
