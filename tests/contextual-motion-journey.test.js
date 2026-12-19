// tests/contextual-motion-journey.test.js
// Real authority journeys supplement the synthetic selector matrix.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,step,canCover} from '../src/simulation.js';
import {venues} from '../src/league.js';
import {rushBook,rushRoute} from '../src/breakneck.js';
import {simpleCombatInput} from '../src/simple-combat-input.js';

for(const seat of [0,1])for(const airborne of [false,true])for(const diagonal of [false,true])for(const act of ['punch','kick']){
  test(`ordinary ${act} reaches a resolved ${airborne?'air':'sprint'} ${diagonal?'diagonal':'straight'} route in seat ${seat}`,()=>{
    const options={ids:['chad','mondo'],seed:123,venue:'dome',mode:'singles'},m=createMatch(options),copy=createMatch(options),sign=seat?-1:1;
    for(const game of [m,copy]){game.players[seat].x=-1.4*sign;game.players[1-seat].x=1.4*sign;}
    const a=m.players[seat],p=m.players[1-seat],tape=[];
    const advance=(raw={})=>{
      const cmd=simpleCombatInput(m,a,p,raw,venues.dome,rushRoute,canCover);
      const frame={[seat]:cmd,[1-seat]:{}};
      tape.push(structuredClone(frame));step(m,frame);return cmd;
    };
    for(let n=0;n<14;n++)advance({x:sign,run:true});
    if(airborne){advance({act:'jump',x:sign,run:true,pressId:1});for(let n=0;n<5;n++)advance();}
    const raw={act,run:!airborne,x:sign*(diagonal?Math.SQRT1_2:1),z:diagonal?Math.SQRT1_2:0,pressId:2};
    const expected=rushRoute(m,a,p,{...raw,act:act==='kick'?'kung':'smack'});
    assert.ok(expected&&rushBook[expected]);
    const cmd=advance(raw);
    assert.equal(cmd.act,act==='kick'?'kung':'smack');
    assert.equal(a.action,expected);
    assert.ok(a.inputReceipts.some(r=>r.pressId===2&&r.status==='started'&&r.move===expected));
    for(let n=0;n<rushBook[expected][3]+20;n++)advance();
    const resolved=m.events.filter(e=>e.attacker===seat&&e.move===expected&&typeof e.outcome==='string');
    assert.equal(resolved.length,1);
    assert.ok(['hit','block','miss','short','evade'].includes(resolved[0].outcome));
    for(const frame of tape)step(copy,frame);
    assert.deepEqual(copy,m);
  });
}
for(const seat of [0,1])for(const [act,id] of [['punch','aerial_elbow'],['kick','aerial_kick'],['jump','aerial'],['grapple','frog_splash'],['smack','aerial_elbow'],['headbutt','aerial_elbow'],['kung','aerial_kick'],['fly','aerial'],['slam','frog_splash'],['throw','frog_splash']]){
  test(`physical ${act} after real corner climb enters ${id} in seat ${seat}`,()=>{
    const m=createMatch({ids:['chad','mondo'],seed:123,venue:'dome',mode:'singles'}),v=venues.dome;
    const a=m.players[seat],p=m.players[1-seat],sign=seat?-1:1;
    Object.assign(a,{x:sign*(v.x-.45),z:v.z-.45,angle:Math.PI,speed:0,vx:0,vz:0});
    Object.assign(p,{x:sign*(v.x-1.5),z:v.z-1.9,angle:0,speed:0,vx:0,vz:0});
    const advance=(raw={})=>{
      const cmd=simpleCombatInput(m,a,p,raw,v,rushRoute,canCover);
      step(m,{[seat]:cmd,[1-seat]:{}});return cmd;
    };
    advance({act:'corner',pressId:1});
    assert.equal(a.mode,'perched');
    for(let n=0;n<22;n++)advance();
    assert.equal(advance({act,pressId:2}).pressId,2);
    assert.equal(a.action,id);
    assert.ok(a.airFrom);
    assert.ok(a.inputReceipts.some(r=>r.pressId===2&&r.status==='started'&&r.move===id));
    for(let n=0;n<150;n++)advance();
    assert.ok(m.events.some(e=>e.slot===seat&&['dive-hit','dive-miss'].includes(e.type)));
  });
}
