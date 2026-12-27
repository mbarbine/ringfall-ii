// tests/presentation-two-seat-cinema.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {exchangeCinema} from '../src/exchange-cinema.js';
const match={version:39,tick:105,events:[{type:'strike',outcome:'hit',move:'uppercut',t:100}]};
const fighter=(x,mode='ready')=>({x,z:0,mode,hp:100,outside:false,age:10,duration:20,angle:Math.PI/2});
test('two-seat framing reads each pose mode once in the ordinary hit path',()=>{
 let reads=0;
 const pair=[fighter(-.6),fighter(.6)].map(f=>({...f,get mode(){reads++;return 'ready';}}));
 assert.equal(exchangeCinema(match,pair).kind,'uppercut');
 assert.equal(reads,2);
});
test('two-seat framing does not allocate a filtered attack list to select dolly',()=>{
 const pair=[fighter(-.6,'attack'),fighter(.6,'attack')];
 let filters=0;
 pair.filter=function(...args){filters++;return Array.prototype.filter.apply(this,args);};
 const cue=exchangeCinema(match,pair);
 assert.equal(cue.kind,'uppercut');assert.equal(cue.dolly,0);
 assert.equal(filters,0);
});
test('first travel and attack precedence, and one-sided combo state remain intact',()=>{
 const idle={...match,events:[]};
 const one={...fighter(-.6,'attack'),flight:true};
 const two={...fighter(.6,'attack'),flight:true,angle:-Math.PI/2};
 assert.ok(exchangeCinema(idle,[one,two]).trackX>0);
 assert.ok(exchangeCinema(idle,[two,one]).trackX<0);
 assert.equal(exchangeCinema(idle,[fighter(-.6),{...two,flight:false,combo:{until:106}}]).kind,'combination');
 assert.equal(exchangeCinema(idle,[fighter(-.6,'perched'),two]).kind,'perch');
});
