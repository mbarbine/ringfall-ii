import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chord,delivery,forecast,planPlay,playScripts} from '../tools/renaissance/standing-play-plan.mjs';
import {assessPlay,comparePlay,sealPlay} from '../tools/renaissance/standing-play-evidence.mjs';
import {playSummary} from '../tools/renaissance/standing-play-job.mjs';
import {withPlayBrowser} from '../tools/renaissance/standing-play-run.mjs';

test('keyboard plans use legal default modifiers and release all inputs before the defensive fork',()=>{
  assert.deepEqual(chord({act:'kick',x:.36,z:-.42,run:true,guard:true}),['KeyD','KeyW','ShiftLeft','KeyI','KeyK']);
  assert.throws(()=>chord({act:'jab'}),/Unmapped/);
  assert.throws(()=>chord({act:'punch',x:1.02}),/Unmapped/);
  const plan=delivery([{tick:1,count:3,value:{slot:0,keys:['KeyD']}},
    {tick:4,count:1,value:{slot:0,keys:['KeyD','KeyJ']}},
    {tick:5,count:14,value:{slot:1,keys:['KeyI']}}]);
  assert.deepEqual(plan.edges.map(r=>[r.tick,r.type,r.code,r.slot]),[
    [0,'keydown','KeyD',0],[3,'keydown','KeyJ',0],[3,'keyup','KeyJ',0],
    [4,'keyup','KeyD',0],[4,'keydown','KeyI',1],[18,'keyup','KeyI',1]]);
  assert.throws(()=>delivery([{tick:2,count:1,value:{slot:0,keys:[]}}]),/Discontinuous/);
  assert.throws(()=>delivery([{tick:1,count:3,value:{slot:0,keys:['KeyJ']}}]),/Repeated/);
});

test('digital discovery is separate from observed starts, with exact hit and Guard prefixes in both seats',()=>{
  const plan=planPlay(),scripts=playScripts('smoke',0),cards=plan.cases.filter(c=>c.host==='harness');
  assert.deepEqual(plan,planPlay());
  assert.equal(cards.length,6);
  assert.deepEqual(cards.filter(c=>c.move==='headbutt').map(c=>c.seat),[0,1]);
  assert.equal(plan.standing,253);
  assert.deepEqual(plan.missing.map(ids=>ids.length),[250,250]);
  for(const card of cards){
    const s=scripts[card.trial],clean=forecast(s,card.beat),block=forecast(s,card.beat,true);
    assert.equal(clean.visits[card.beat].move,card.move);
    assert.equal(block.visits[card.beat].move,card.move);
    assert.equal(clean.visits[card.beat].outcome,'hit');
    assert.equal(block.visits[card.beat].outcome,'block');
    assert.equal(block.guardAt,card.tick+1);
    assert.deepEqual(clean.states.slice(0,card.tick),block.states.slice(0,card.tick));
    assert.notEqual(clean.states[card.tick],block.states[card.tick]);
    assert.ok([clean,block].every(p=>p.follow?.owned&&p.follow.tick===p.visits[card.beat].ready+2));
  }
  assert.throws(()=>planPlay('all',257));
  assert.throws(()=>planPlay('direct',1));
  assert.throws(()=>playSummary({},plan,[]),/Incomplete/);
  assert.throws(()=>comparePlay(cards[0],[],[]),/Missing defense/);
});

test('ordinary and Open Rules strings preserve earlier hits, input edges and the exact decision clock',()=>{
  const cards=playScripts('all',0);
  assert.ok(cards.some(s=>s.mirrored&&s.kind==='rotation'));
  for(const s of [cards.find(c=>c.kind==='recipe'&&c.code==='PPK'),cards.find(c=>c.kind==='exhibition'&&c.code==='PPKP')]){
    const beat=s.inputs.length-1;
    const clean=forecast(s,beat),block=forecast(s,beat,true);
    const first=clean.visits[beat],other=block.visits[beat];
    assert.equal(clean.local,s.kind==='exhibition');
    assert.equal(first.move,s.expected);assert.equal(other.move,s.expected);
    assert.equal(first.outcome,'hit');assert.equal(other.outcome,'block');
    assert.deepEqual(clean.visits.slice(0,beat),block.visits.slice(0,beat));
    assert.deepEqual(clean.decisions.slice(0,first.tick),block.decisions.slice(0,first.tick));
    const expected=[...s.code].map(c=>c==='P'?'KeyJ':'KeyK').concat('KeyJ');
    for(const candidate of [clean,block]){
      const edges=delivery(candidate.strokes).edges;
      assert.deepEqual(edges.filter(e=>e.type==='keydown'&&['KeyJ','KeyK'].includes(e.code)).map(e=>e.code),expected);
    }
  }
});

test('trusted desktop and mobile events reach real WebGL submissions and two-seat standing replays',
  {skip:process.env.FRWF_STANDING_PLAY_BROWSER!=='1',timeout:360000},async t=>{
    const plan=planPlay(),scripts=playScripts('smoke',0);
    const chosen=plan.cases.filter(c=>c.host==='desk'?c.key==='training-touch'||c.key==='quick-keyboard':
      ['kick','headbutt'].includes(scripts[c.trial].inputs[0].act));
    assert.equal(chosen.length,6);
    await withPlayBrowser(async collect=>{
      for(const c of chosen){
        const plans=c.host==='desk'?[null]:[false,true].map(guard=>forecast(scripts[c.trial],c.beat,guard));
        const receipts=[];
        for(const p of plans){
          const r=sealPlay(await collect(c,p));
          const bytes=JSON.stringify(r);
          assert.ok(Buffer.byteLength(bytes)<1024*1024-512);
          receipts.push(JSON.parse(bytes));
        }
        const report=comparePlay(c,receipts,plans);
        t.diagnostic(JSON.stringify(report));
        if(c.host==='desk'){
          // Quick Match includes a real opposing AI and a scheduling race.
          // Missing a clean impact there is an observation, never a pass.
          if(c.mode==='training')assert.equal(report.status,'observed');
          assert.equal(receipts[0].errors.length,0);
          if(c.mode==='quick')assert.equal(receipts[0].booking.seed,424);
          continue;
        }
        assert.equal(report.status,'observed');
        assert.equal(report.prefix,true);
        const bad=structuredClone(receipts[1]);
        bad.states[0]='changed';
        assert.equal(comparePlay(c,[receipts[0],bad],plans).prefix,false);
        for(const mutate of [
          r=>r.events[0].trusted=false,r=>r.events.pop(),r=>r.tape[0].value.raw[0].x=1,
          r=>r.replayed[1]='altered',r=>r.decisions[0]='altered',r=>r.opening.options.seed++,
          r=>r.skin.gapM=.3,r=>r.skin.ndc[0][0]=2,r=>r.frames.pop(),
          r=>r.shots[3].tick--,r=>r.frames.at(-2).modes[0]='attack',
          r=>r.shots[1].sha256='altered',r=>r.trace.rows[0].start.instance++,
          r=>r.trace.rows[0].results[0].reaction.reacted=false,r=>r.trace.rows.at(-1).pressId=1
        ]){
          const changed=structuredClone(receipts[0]);mutate(changed);
          assert.equal(assessPlay(c,changed,plans[0]).status,'held');
        }
      }
    });
  });
