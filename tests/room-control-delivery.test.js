// tests/room-control-delivery.test.js
// Exercise the application handlers with zero browser tick credit. The match
// must advance only on the server and each local capture must be consumed once.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {currentRules} from '../src/league.js';
import {roomFormats} from '../src/room-formats.js';

const source=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
function handler(name){
  const start=source.indexOf('function '+name+'(');
  assert.ok(start>=0);
  return source.slice(start,source.indexOf('\n}',start)+2);
}

function fixture(size,seat){
  const queue=[],sent=[],rejected=[];
  const player={slot:seat};
  const match={players:Array.from({length:size},(_,i)=>i===seat?player:{slot:i}),version:currentRules,tick:42};
  const input={pollGamepad(){},active:()=>true,get pendingAction(){return queue.length>0;},
    noteReservation:(...args)=>rejected.push(args)};
  const ws={readyState:1,sendInput:c=>{sent.push(c);return true;}};
  const sampleControls=(fighter,version)=>{
    assert.equal(fighter,player);
    assert.equal(version,currentRules);
    return queue.shift()??{x:0,guard:false};
  };
  const run=new Function('env',`
    const {match,seat,input,ws,sampleControls,currentRules}=env;
    const runtimeBoundary={stage:(stage,read)=>read()};
    const graphicsLost=()=>false,performance={now:()=>20};
    let pendingNeutral=false,paused=false,lastNet=0,lastInput="",updateAt=20;
    ${handler('sendRoomControls')}
    ${handler('serviceInputWork')}
    return {service:serviceInputWork,publish:sendRoomControls,
      pause(value){paused=value;},release(value){pendingNeutral=value;}};
  `)({match,seat,input,ws,sampleControls,currentRules});
  return {...run,queue,sent,rejected,match,ws};
}

for(const {size} of roomFormats)for(let seat=0;seat<size;seat++)
  test(size+' players, seat '+seat+': press delivery does not wait for a local tick or repeat on paint',()=>{
    const f=fixture(size,seat),edge={act:'kick',pressId:1,x:-1,guard:true};
    f.queue.push(edge);
    f.pause(true);f.service();
    f.pause(false);f.release(true);f.service();
    f.release(false);f.ws.readyState=0;f.service();
    assert.deepEqual(f.sent,[]);
    assert.equal(f.queue.length,1);
    f.ws.readyState=1;f.service();f.service();
    assert.deepEqual(f.sent,[edge]);
    assert.equal(f.match.tick,42);
    f.publish(21);f.publish(22);
    assert.deepEqual(f.sent,[edge,{x:0,guard:false}]);
    f.publish(272);
    assert.equal(f.sent.length,3);
  });

test('a failed dispatch is rejected once and cannot replay after a reconnect',()=>{
  const f=fixture(6,5),edge={act:'punch',pressId:11};
  f.queue.push(edge);
  const send=f.ws.sendInput;
  f.ws.sendInput=()=>false;
  f.service();
  f.ws.sendInput=send;
  f.service();f.publish(21);
  assert.deepEqual(f.rejected,[[edge,'rejected','connection']]);
  assert.deepEqual(f.sent,[{x:0,guard:false}]);
});
