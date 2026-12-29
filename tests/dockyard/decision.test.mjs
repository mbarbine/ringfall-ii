import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {openExchange,simulate} from '../../tools/dockyard/episode.js';
import {scenario,beginTrial,contrast,runTrial,defenseSweep,describeTrial,compareExchange,fittedDifference,markers} from '../../tools/dockyard/decision.js';

const digest=ep=>createHash('sha256').update(JSON.stringify(ep)).digest('hex');
const legacy=[
  '485bbdbadc1d109f1d29181cbf9a09f613fcb6ed4075f554c70b5f54251433d1',
  '6a9973a1ba273b33bf0ba393a2aaafdbaf5e6ddb69c84d4cc2dd8ed8dbbb8739',
  '91a01dcaa2085682b23c5d43914ac9ce2f1a6be61680e1c8edfaa7302c11dbab',
  'e7d37f17cfc5b2dfe3e1c969bda2954e0b2d3516438cb7caccef785dfdafb9e2',
  'd0f1a8d08e198e17a060fd7ceeeb3774ea4ba2c75f88f4bd4a23de3627763d70',
  '06392a7dfafe222a4ee3f85a3b8950f3af23ad6c737d1b3ac2f2474077d2fee1',
  'c8dca26bb9913d2faa46e49792766d9c9305f24aafa531f925d401795ac55a52',
  '32efae3e68f378ab18300d0b56055bfc0f25f45721859bfb41692cda365b92ad'
];

test('the original eight Dockyard exchanges retain every command, state and marker from 347f26a',()=>{
  let i=0;
  for(const seat of [0,1])for(const approach of [false,true])for(const reversal of [false,true])
    assert.equal(digest(simulate({seat,approach,reversal})),legacy[i++]);
  for(const bad of [-1,200,NaN,.1])assert.throws(()=>openExchange({wait:bad}));
});

test('practice cards cover each initiator and distance once per block without consuming match RNG',()=>{
  for(const seed of [17,0,169,0xffffffff])for(let i=0;i<24;i+=4){
    const cards=Array.from({length:4},(_,j)=>scenario(i+j,seed));
    assert.equal(new Set(cards.map(c=>[c.seat,c.approach].join())).size,4);
    assert.equal(new Set(cards.map(c=>c.wait)).size,4);
    cards.forEach((c,j)=>assert.deepEqual(c,scenario(i+j,seed)));
  }
  assert.throws(()=>scenario(-1));
  assert.throws(()=>scenario(0,NaN));
});

test('all response ages agree with grip advice and the independent step replay, including the simultaneous hold',()=>{
  for(let i=0;i<4;i++){
    const card=scenario(i),base=simulate(card),sweep=defenseSweep(base);
    assert.equal(sweep.trials[0].outcome,card.seat?'unresolved':'throw');
    assert.deepEqual(sweep.openings,Array.from({length:17},(_,j)=>j+4+card.seat));
    for(const t of sweep.trials){
      assert.equal(t.advised,t.outcome==='reversal');
      if(!t.age)continue;
      const ep=runTrial(card,t.age);
      const r=describeTrial(ep,base,sweep);
      assert.equal(r.creditedTo,ep.reversal?1-card.seat:card.seat);
      assert.equal(r.outcome,t.outcome);
      assert.equal(r.deltaTicks===0,ep.reversal);
      if(ep.reversal)assert.equal(r.receipt.reason,'reversal');
    }
  }
});

test('interventions share the exact prefix, change one defensive action and preserve both recoveries',()=>{
  const card=scenario(0);
  for(const age of [null,1,9,27]){
    const a=runTrial(card,age),{other:b,fork}=contrast(card,a);
    assert.equal(fork.change,age===null?'insert':age===9?'omit':'retime');
    assert.equal(fork.firstChangedInput,fork.commonThrough+1);
    for(const ep of [a,b])assert.equal(ep.frames.length,ep.both+19);
    const prior=b.frames[2].match;
    prior.players[0].hp--;
    assert.throws(()=>compareExchange(a,b),/prefix/);
    prior.players[0].hp++;
    b.frames[3].commands[card.seat].act='kick';
    assert.throws(()=>compareExchange(a,b),/Attack/);
  }
  for(const bad of [0,29,1.5,-1])assert.throws(()=>runTrial(card,bad));
});

test('wall clock speed cannot alter the tape, repeat a command or consume a stalled tab',()=>{
  for(const speed of [.5,1]){
    const card=scenario(3),game=beginTrial(card,speed);
    assert.throws(()=>game.finish());
    const seen=[],record=r=>seen.push(r.match.tick);
    let at=0;
    game.resume(at);
    assert.equal(game.press(at,record),false);
    game.advance(160,record);
    assert.equal(game.running,false);
    assert.equal(game.interrupted,true);
    assert.equal(game.row.match.tick,0);
    game.resume(at=300);
    for(let t=0;!game.done&&t<500;t++){
      if(game.cue.age===9){
        assert.ok(game.cue.open&&game.press(at,record));
        assert.equal(game.press(at,record),false);
        game.pause();at+=800;game.advance(at,record);game.resume(at);
      }
      game.advance(at+=1000/(60*speed),record);
    }
    const ep=game.finish();
    assert.equal(game.attempted,ep.beat);
    assert.deepEqual(seen,ep.frames.slice(1).map(r=>r.match.tick));
    assert.equal(digest(ep),digest(simulate({...card,reversal:true})));
    assert.throws(()=>game.resume(at));
  }
});

test('a late display cannot accept an unseen grip or score an interrupted decision',()=>{
  const card=scenario(0),base=simulate(card);
  const tie=base.marks.find(m=>m.label==='Tie-up').tick;
  const run=beginTrial(card),record=()=>{};
  run.resume(0);
  for(let t=1;t<tie;t++)run.advance(t*1000/60,record);
  assert.equal(run.cue.age,null);
  assert.equal(run.press(tie*1000/60,record),false);
  assert.equal(run.cue.age,1);
  run.pause();
  assert.ok(run.interrupted);
  run.resume(8000);
  assert.equal(run.press(8000,record),true);
  const fresh=beginTrial(card);
  fresh.resume(0);
  for(let t=1;t<=tie+8;t++)fresh.advance(t*1000/60,record);
  assert.equal(fresh.press((tie+8)*1000/60,record),true);
  fresh.advance(9000,record);
  assert.ok(!fresh.interrupted&&fresh.running);
  assert.equal(fresh.timing.slowFrames,1);
  assert.equal(fresh.row.match.tick,tie+11);
  assert.equal(fresh.row.match.events.at(-1).type,'reversal');
});

test('moving a command can leave the same winner and must preserve a null response',()=>{
  const card=scenario(0),take=runTrial(card,6);
  assert.throws(()=>contrast(card,take,6),/contrasting/);
  for(const later of [5,7,20,21]){
    const {other,fork,alternative}=contrast(card,take,later);
    assert.ok(other.reversal&&take.reversal);
    assert.equal(alternative.receipt.reason,'reversal');
    assert.equal(fork.change,'retime');
    assert.equal(fork.commonThrough,Math.min(alternative.press,take.beat)-1);
  }
  assert.throws(()=>contrast(card,take,0),/intervention/);
  const a=runTrial(card),{other:b,fork,alternative}=contrast(card,a,28);
  assert.equal(alternative.receipt.status,'rejected');
  assert.equal(a.beat,b.beat);
  const installs=ep=>ep.frames.forEach(f=>{
    f.players=[0,1].map(()=>({bones:Object.fromEntries(markers.map(n=>[n,[0,0,0]])),orientations:{}}));
  });
  installs(a);installs(b);
  const diff=fittedDifference(a,b,fork);
  assert.deepEqual(diff.first,[null,null]);
  const start=diff.start;
  b.frames[start+4].players[1].bones.pelvis[0]=.01;
  b.frames[start+3].players[1].bones.chest[0]=.009;
  assert.deepEqual(fittedDifference(a,b,fork).first[1],
    {tick:start+4,delayTicks:4,joint:'pelvis',distanceM:.01});
  b.frames[start-1].players[0].orientations.head=[0,1,0,0];
  assert.throws(()=>fittedDifference(a,b,fork),/opening/);
});
