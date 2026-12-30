import {test} from 'node:test';
import assert from 'node:assert/strict';
import {delivery,forecast,planPlay,playScripts,stickAim} from '../tools/renaissance/standing-play-plan.mjs';
import {comparePlay,sealPlay} from '../tools/renaissance/standing-play-evidence.mjs';
import {withPlayBrowser} from '../tools/renaissance/standing-play-run.mjs';
import {directionBundle} from '../tools/renaissance/direction-bundle.mjs';

const scripts=playScripts('extended',0);
test('additive control search keeps old ordinals and never assigns a desired move',()=>{
  const base=playScripts('all',0);
  assert.deepEqual(scripts.slice(0,base.length),base);
  const added=scripts.slice(base.length);
  assert.ok(added.length>0);
  for(const s of added){
    assert.ok(s.additional);
    assert.equal(s.bookVersion,undefined);
    assert.ok(s.inputs.every(c=>!('move' in c)&&!('expected' in c)));
    if(s.pointer)assert.ok(s.inputs.every(c=>c.act==='kick'&&c.stick===(s.seat?-1:1)&&c.run));
  }
  assert.throws(()=>playScripts('extended',257));
});

test('a stick is physically released before switching to the defending player',()=>{
  const rows=[{tick:1,count:1,value:{slot:0,keys:['ShiftLeft','KeyK'],stick:1}},
    {tick:2,count:7,value:{slot:1,keys:['KeyI']}}];
  const {edges}=delivery(rows);
  assert.deepEqual(edges.map(v=>[v.type,v.code,v.slot]),[['pointerdown',1,0],['keydown','ShiftLeft',0],
    ['keydown','KeyK',0],['keyup','KeyK',0],['pointerup',1,0],['keyup','ShiftLeft',0],
    ['keydown','KeyI',1],['keyup','KeyI',1]]);
  for(const x of [0,.5,2,'-1'])assert.throws(()=>stickAim(x));
  assert.throws(()=>delivery([{tick:1,count:1,value:{slot:0,keys:['KeyJ'],stick:-1}}]));
  assert.throws(()=>delivery([{tick:1,count:2,value:rows[0].value}]));
  for(const side of [-1,1]){
    const aim=stickAim(side);
    assert.ok(Math.abs(aim.x-side*.36153846153846153)<1e-15&&aim.z===0&&!aim.run);
  }
});

const extraCards=()=>planPlay('extended',0).cases.filter(c=>c.additional);
test('both roles can run into a native punch and use partial steering in a full kick rotation',()=>{
  const cards=extraCards();
  for(const seat of [0,1])for(const move of ['rebound','diving_forearm','running_uppercut','jumping_side_kick']){
    const c=cards.find(c=>c.seat===seat&&c.move===move);
    assert.ok(c,move+' seat '+seat);
    const s=scripts[c.trial];
    assert.equal(c.pointer,move==='jumping_side_kick');
    const [hit,guard]=[false,true].map(g=>forecast(s,c.beat,g));
    assert.deepEqual(hit.states.slice(0,c.tick),guard.states.slice(0,c.tick));
    assert.equal(hit.visits[c.beat].outcome,'hit');
    assert.equal(guard.visits[c.beat].outcome,'block');
    assert.ok(hit.follow.owned&&guard.follow.owned);
    assert.equal(delivery(hit.strokes).edges.some(r=>r.type==='pointerdown'),c.pointer);
    if(c.pointer)assert.equal(hit.tape.find(r=>r.tick===c.tick).value.raw[seat].x,stickAim(seat?-1:1).x);
  }
  assert.ok(cards.find(c=>c.key==='scorpion_kick-0'));
  assert.ok(!cards.some(c=>c.move==='combo'));
});

test('trusted keyboard and pointer steering use the real shared thumbstick and both fitted actors',
  {skip:process.env.FRWF_STANDING_PLAY_BROWSER!=='1',timeout:360000},async t=>{
    const bundle=await directionBundle();
    const chosen=extraCards().filter(c=>c.move==='jumping_side_kick'||c.key==='rebound-1');
    assert.equal(chosen.length,3);
    await withPlayBrowser(async collect=>{
      for(const c of chosen){
        const both=[false,true].map(g=>forecast(scripts[c.trial],c.beat,g,bundle)),receipts=[];
        for(const p of both)receipts.push(JSON.parse(JSON.stringify(sealPlay(await collect(c,p)))));
        const row=comparePlay(c,receipts,both);
        t.diagnostic(JSON.stringify(row));
        for(const result of row.rows){
          assert.equal(result.crossEngine.status,'identical');
          assert.equal(result.move,c.move);
          for(const issue of ['command-replay','decision-clock','pointer-mode','trusted-delivery','authority-replay','defense'])
            assert.ok(!result.issues.includes(issue),issue);
        }
        assert.equal(row.prefix,true);
        if(c.pointer){
          const bad=structuredClone(receipts);
          bad[0].events.find(e=>e.type==='pointerdown').trusted=false;
          assert.ok(comparePlay(c,bad,both).rows[0].issues.includes('trusted-delivery'));
        }
      }
    },bundle);
});
