// tools/tests/combat-quality-inventory.test.mjs
// Shared mat implementations count once while actual registry divergence stays blocking.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {moves} from '../../src/league.js';
import {actions} from '../../src/mat-exchange.js';
import {currentCatalog,readArchive} from '../combat-motion-review.mjs';
import {assertQualityInventory} from '../quality-inventory.mjs';

const catalog=currentCatalog();
const ids=readArchive(readFileSync(new URL('../../docs/evidence/FRWF2-Roster-Atlas.html',import.meta.url),'utf8')).map(row=>row.id);

test('the four existing league actions implemented by mat combat count exactly once',()=>{
  const shared=Object.keys(actions).filter(id=>Object.hasOwn(moves,id)).sort();
  assert.deepEqual(shared,['ground','ground_head_bop','ground_punch','leg_drag']);
  assert.equal(Object.keys(moves).length+Object.keys(actions).length,543);
  assert.equal(catalog.size,539);
  assert.equal(assertQualityInventory(ids),539);
  for(const id of shared){
    assert.equal(ids.filter(value=>value===id).length,1);
    assert.equal(catalog.get(id).registry,'league');
  }
});

test('missing, added, replaced and duplicate register IDs remain blocking',()=>{
  assert.throws(()=>assertQualityInventory(ids.slice(1)),/differs from the actual registry/);
  assert.throws(()=>assertQualityInventory([...ids,'unrecorded_action']),/differs from the actual registry/);
  assert.throws(()=>assertQualityInventory(['unrecorded_action',...ids.slice(1)]),/differs from the actual registry/);
  assert.throws(()=>assertQualityInventory([...ids.slice(1),ids[1]]),/Duplicate/);
  assert.throws(()=>assertQualityInventory([...Object.keys(moves),...Object.keys(actions)]),/Duplicate/);
});

test('matching a changed registry does not silently redefine the frozen inventory',()=>{
  const added=new Map(catalog);added.set('unrecorded_action',{id:'unrecorded_action'});
  const missing=new Map(catalog);missing.delete('ground');
  assert.throws(()=>assertQualityInventory([...added.keys()],added),/539 identities/);
  assert.throws(()=>assertQualityInventory([...missing.keys()],missing),/539 identities/);
  const replaced=new Map(catalog);replaced.delete('ground');replaced.set('unrecorded_action',{id:'unrecorded_action'});
  assert.throws(()=>assertQualityInventory(ids,replaced),/differs from the actual registry/);
});

test('inventory verification leaves the source order and catalog untouched',()=>{
  const before=[...ids],entries=[...catalog];
  assert.equal(assertQualityInventory(ids,catalog),539);
  assert.deepEqual(ids,before);
  assert.deepEqual([...catalog],entries);
});
