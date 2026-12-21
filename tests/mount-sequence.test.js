// tests/mount-sequence.test.js
import test from 'node:test';
import {roster} from '../src/league.js';
import {mountSequence,scenarios} from '../tools/mount-sequence.mjs';
for(const [index,{id}] of roster.entries())for(const slot of [0,1]){
 const ids=['chad','dale'];
 ids[slot]=id;
 const venue=(index+slot)%2?'dome':'turkey_dome';
 for(const kind of Object.keys(scenarios))
  test([id,slot,venue,kind].join(' '),()=>mountSequence(kind,{slot,ids,venue}));
}
