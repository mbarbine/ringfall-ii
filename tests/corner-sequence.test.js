// tests/corner-sequence.test.js
import test from 'node:test';
import {cornerSequence} from '../tools/corner-sequence.mjs';
for(const venue of ['dome','turkey_dome'])
for(const slot of [0,1])
for(const act of ['kick','punch','fly','smack','kung'])
for(const outcome of ['hit','evade','miss'])
 test([venue,slot,act,outcome].join(' '),()=>cornerSequence({venue,slot,act,outcome,x:slot?-1:1,z:venue==='dome'?1:-1}));
