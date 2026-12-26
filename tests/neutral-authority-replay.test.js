// tests/neutral-authority-replay.test.js
// Compare native matches from spawn, without injecting poses or authority state.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,step,cleanInput} from '../src/simulation.js';

const neutral={x:0,z:0,guard:false,run:false,act:null,neutral:true};
const venues=['dome','turkey_dome','yard','backstage','underground'];
const mixed={neutral:true,x:1,z:-1,guard:true,run:true,paced:true,act:'kick',pressId:900,surge:true,aimKick:true};
for(const venue of venues)for(const mode of ['singles','royale','tag'])for(let seat=0;seat<(mode==='singles'?2:4);seat++)test(`${venue} ${mode} seat ${seat}: neutral wire and canonical replay remain identical`,()=>{
 const options={rules:39,venue,mode,seed:424,ids:['chad','dale','mondo','sonny'],intentPolicy:'observed-v1',closeStart:true};
 const a=createMatch(options),b=createMatch(options);
 assert.equal(a.version,39);assert.equal(a.options.venue,venue);assert.equal(a.options.mode,mode);
 assert.deepEqual(b,a);
 for(let t=0;t<80;t++){
  const raw=Object.fromEntries(a.players.map(p=>[p.slot,{}]));
  let command={};
  if(t===1||t===22||t===46)command=neutral;
  else if(t===3)command={act:'punch',pressId:1};
  else if(t===4)command={act:'kick',pressId:2};
  else if(t===24)command={act:'punch',pressId:3};
  else if(t===48)command={act:'kick',pressId:4};
  else if(t>=6&&t<14)command={x:-1,z:0,run:true};
  raw[seat]=command;
  const wire=JSON.parse(JSON.stringify(raw));
  if(command===neutral){
   wire[seat]=cleanInput(JSON.parse(JSON.stringify(mixed)),39);
   assert.equal(wire[seat].act,'kick','the room wire contract must remain unchanged');
   assert.equal(wire[seat].pressId,900);
  }
  step(a,raw);step(b,wire);
  assert.equal(a.tick,t+1);assert.deepEqual(b,a,`authority differs at tick ${t+1}`);
 }
 assert.ok(!b.players[seat].inputReceipts?.some(r=>r.pressId===900),'neutral must not claim the stale press');
});
