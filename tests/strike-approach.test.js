// tests/strike-approach.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {moveAt} from '../src/league.js';
import {strikeApproach} from '../src/strike-approach.js';
import {guardMotion} from '../src/guard-motion.js';
import {impactSettle} from '../src/impact-settle.js';
import {guardCases,setupGuardTake} from '../tools/guard-take.mjs';

const style={tempo:1,lead:-1};
for(const seat of [0,1]){
  test('guard does not chase a short or off-axis hook in seat '+seat,()=>{
    const {m,a,b,impact,respond}=setupGuardTake(guardCases[0],{seat});
    while(m.tick<impact-1)respond();
    const move=moveAt(a.action,m.version);
    const at=(x,z=0)=>({...b,x:a.x+x,z:a.z+z});
    assert.equal(strikeApproach(move,a,at(.85)),1);
    let prior=1;
    for(let i=85;i<=180;i++){
      const w=strikeApproach(move,a,at(i/100));
      assert.ok(w<=prior&&prior-w<.17);
      prior=w;
    }
    assert.equal(prior,0);
    for(const target of [at(1.65),at(.65,.81)]){
      const g=guardMotion(m,target,a,style);
      assert.equal(g.lane,'guard');
      assert.equal(g.load,0);
      assert.equal(g.recoil,0);
    }
    assert.equal(guardMotion(m,at(.85),a,style).lane,'shell');
  });
  test('a depleted block rocks the receiver only during its own stun in seat '+seat,()=>{
    const {m,b,impact,respond}=setupGuardTake(guardCases[0],{seat});
    while(m.tick<impact){b.stamina=5;respond();}
    assert.equal(b.mode,'stun');
    assert.equal(m.events.at(-1).outcome,'block');
    assert.ok(b.guardContact.brokenGuard);
    const pose=(age,f=b)=>impactSettle(f,m.events,impact+age);
    assert.equal(pose(0).chestX,0);
    assert.ok(pose(3).chestX<0);
    assert.ok(pose(5).headX<0);
    assert.equal(pose(16).chestX,0);
    assert.equal(pose(4,{...b,actionStartedAt:impact+1}).chestX,0);
  });
}
