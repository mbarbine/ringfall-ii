// tests/exterior-cinema.test.js
// Exercise current cue selection with the existing venue topology.
import test from 'node:test';
import assert from 'node:assert/strict';
import {exchangeCinema} from '../src/exchange-cinema.js';
const standing=(slot,outside=false)=>({slot,x:slot?0.6:-0.6,z:0,mode:'ready',hp:100,outside});
const venue=(ring)=>({ring});
const match=(events=[])=>({version:39,tick:105,phase:'live',events});
const hit=(move,zone='body',outcome='hit')=>({t:100,type:'strike',move,zone,outcome});
for(const [name,ring,outside] of [['yard',false,false],['backstage',false,false],['underground',false,false],['dome ringside',true,true],['turkey_dome ringside',true,true]]){
  test(`${name}: retain a stable elevated location view in standing and grounded exchanges`,()=>{
    for(const phone of [false,true]){
      const live=[standing(0,outside),standing(1,outside)];
      for(const mode of ['ready','attack','down','mat','grounded']){
        const players=[live[0],{...live[1],mode}];
        const m=match(),before=structuredClone({m,players});
        const normal=exchangeCinema(m,players,phone);
        const cue=exchangeCinema(m,players,phone,venue(ring));
        const scale=phone?.55:1;
        assert.equal(cue.kind,normal.kind);
        assert.ok(Math.abs(cue.eyeY-normal.eyeY-.62*scale)<1e-12);
        assert.ok(Math.abs(cue.focusY-normal.focusY+.08*scale)<1e-12);
        assert.ok(cue.dolly<=-.10*scale);
        assert.equal(cue.stable,true);
        assert.equal(cue.trackX,normal.trackX);assert.equal(cue.trackZ,normal.trackZ);
        assert.deepEqual({m,players},before);
      }
    }
  });
}
test('standing, kick, guard, dodge and existing cinematic cues keep their original identity outside',()=>{
  const a=standing(0),b=standing(1);
  const scenes=[
    {players:[a,b],events:[hit('uppercut')],kind:'uppercut'},
    {players:[a,b],events:[hit('low_kick','leg')],kind:'sweep'},
    {players:[a,b],events:[hit('roundhouse','head','miss')],kind:'miss'},
    {players:[a,{...b,hp:10}],events:[hit('jab')],kind:'near-ko'},
    {players:[{...a,mode:'attack',combo:{until:200}},b],events:[],kind:'combination'},
    {players:[{...a,mode:'attack',flight:{},angle:Math.PI/2,age:10,duration:20},b],events:[],kind:'running'},
    {players:[{...a,mode:'grip'},{...b,mode:'held'}],events:[],kind:'grapple'},
    {players:[{...a,mode:'throw'},{...b,mode:'thrown'}],events:[],kind:'slam'},
    {players:[a,b],events:[{t:100,type:'reversal'}],kind:'reversal'},
    {players:[{...a,mode:'perched'},b],events:[],kind:'perch'}
  ];
  for(const {players,events,kind} of scenes){
    const m=match(events);
    const original=exchangeCinema(m,players,false);
    const c=exchangeCinema(m,players,false,venue(false));
    assert.equal(c.kind,kind);assert.equal(c.kind,original.kind);
    assert.ok(c.dolly<=-.10);assert.ok(c.stable);
    assert.ok(Object.values(c).filter(v=>typeof v==='number').every(Number.isFinite));
    assert.equal(c.trackX,original.trackX);assert.equal(c.trackZ,original.trackZ);
  }
});
test('no changes to in-ring or unknown-venue framing, archives, pins, locks, mixed floors, or four-player composition',()=>{
  const p=[standing(0),standing(1)],m=match([hit('uppercut')]);
  for(const phone of [false,true]){
    assert.deepEqual(exchangeCinema(m,p,phone,venue(true)),exchangeCinema(m,p,phone));
    assert.deepEqual(exchangeCinema(m,p,phone,{}),exchangeCinema(m,p,phone));
    assert.equal(exchangeCinema({...m,version:38},p,phone,venue(false)),null);
    assert.equal(exchangeCinema({...m,pin:{}},p,phone,venue(false)),null);
    assert.equal(exchangeCinema({...m,lock:{}},p,phone,venue(false)),null);
    assert.equal(exchangeCinema({...m,result:{}},p,phone,venue(false)),null);
    assert.equal(exchangeCinema(m,[p[0],{...p[1],outside:true}],phone,venue(true)),null);
    assert.equal(exchangeCinema(m,[...p,standing(2),standing(3)],phone,venue(false)),null);
  }
});
test('repeated samples and seeks preserve deterministic camera offsets without growing the base adjustment',()=>{
  const live=[standing(0),standing(1)],events=[hit('uppercut')];
  const sample=tick=>exchangeCinema({...match(events),tick},live,false,venue(false));
  const expected=Array.from({length:40},(_,i)=>sample(99+i));
  for(let i=39;i>=0;i--){assert.deepEqual(sample(99+i),expected[i]);assert.ok(expected[i].dolly<=-.1);}
  for(let i=1;i<expected.length;i++){
    assert.ok(Math.abs(expected[i].eyeY-expected[i-1].eyeY)<=.06);
    assert.ok(Math.abs(expected[i].focusY-expected[i-1].focusY)<=.08);
  }
});
