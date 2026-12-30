import {test} from 'node:test';
import assert from 'node:assert/strict';
import {directionBundle} from '../tools/renaissance/direction-bundle.mjs';
import {planPlay,playScripts,forecast} from '../tools/renaissance/standing-play-plan.mjs';
import {playSummary} from '../tools/renaissance/standing-play-job.mjs';
import {withPlayBrowser} from '../tools/renaissance/standing-play-run.mjs';
import {sealPlay,assessPlay,comparePlay} from '../tools/renaissance/standing-play-evidence.mjs';
import {hash} from '../tools/dockyard/workspace.mjs';

const bundle=await directionBundle();
const cards=playScripts('smoke',0);
const plan=planPlay('smoke',0);

test('fixed heading bytes are reproducible with no global arithmetic selector or archive transform',async()=>{
  const {pin,code}=bundle;
  assert.equal(pin.sha256,hash(code));
  assert.equal(pin.profile,'direction-v1');
  assert.deepEqual((await directionBundle()).pin,pin);
  assert.ok(pin.modules['src/simulation.js']);
  assert.ok(Object.keys(pin.modules).every(f=>/^src\/(?!archive\/|legacy\/)/.test(f)));
  assert.doesNotMatch(code,/withDirections|compareDirection/);
  assert.throws(()=>playSummary({arithmetic:pin},{cases:plan.cases.slice(0,1)},[
    {key:plan.cases[0].key,host:'desk',rows:[{}]}]),/desk/);
});

test('new arithmetic cannot step a restored, unowned, stale or historical match',()=>{
  const {open,send,advance}=bundle.engine;
  const card=plan.cases.find(c=>c.host==='harness');
  const {options}=forecast(cards[card.trial],card.beat);
  for(const bad of [{rules:38},{mode:'training'},{venue:'road'},{snapshot:{}},{seed:NaN},{ids:['bad']}])
    assert.throws(()=>open({...options,...bad},false),/opening/);
  const m=open(options,false);
  assert.throws(()=>advance(structuredClone(m),{}),/stale/);
  assert.throws(()=>send(m,2,{}),/seat/);
  advance(m,{});
  assert.equal(m.tick,1);
  m.tick++;
  assert.throws(()=>advance(m,{}),/stale/);
  assert.throws(()=>send(m,0,{}),/stale/);
});

test('direction-v1 takes the same digital input in both roles and requires its own paired replays',()=>{
  let changed=0;
  const scripts=playScripts('all',0);
  const cases=[...cards,scripts.find(c=>c.kind==='recipe'&&c.code==='PPK'),
    scripts.find(c=>c.kind==='exhibition'&&c.code==='PPKP')];
  for(const s of cases)for(const guard of [false,true]){
    const beat=s.inputs.length-1;
    const fixed=forecast(s,beat,guard,bundle),native=forecast(s,beat,guard);
    assert.equal(fixed.arithmetic,bundle.pin.sha256);
    assert.equal(native.arithmetic,undefined);
    assert.deepEqual(native.strokes,fixed.strokes);
    assert.deepEqual(native.tape,fixed.tape);
    assert.deepEqual(fixed,forecast(s,beat,guard,bundle));
    assert.deepEqual(native,forecast(s,beat,guard));
    if(fixed.states.some((v,i)=>v!==native.states[i]))changed++;
    assert.equal(fixed.visits[beat].outcome,guard?'block':'hit');
    assert.equal(fixed.follow.owned,true);
  }
  assert.ok(changed>0);
  assert.throws(()=>forecast({...cards[0],bookVersion:0},0,false,bundle),/separate book/);
});

test('direction privacy and all-tick parity on paired WebGL submissions from real keyboard edges',
  {skip:process.env.FRWF_STANDING_PLAY_BROWSER!=='1',timeout:240000},async t=>{
    await withPlayBrowser(async collect=>{
      await assert.rejects(collect(plan.cases[0],null),/Unmatched/);
      for(const card of plan.cases.filter(c=>c.host==='harness'&&c.move==='headbutt')){
        const s=cards[card.trial],both=[false,true].map(g=>forecast(s,card.beat,g,bundle));
        await assert.rejects(collect(card,forecast(s,card.beat,false)),/Unmatched/);
        const receipts=[];
        for(const p of both)receipts.push(JSON.parse(JSON.stringify(sealPlay(await collect(card,p)))));
        const row=comparePlay(card,receipts,both);
        t.diagnostic(JSON.stringify(row));
        assert.equal(row.status,'observed');
        assert.ok(row.rows.every(r=>r.crossEngine.status==='identical'));
        const copy=structuredClone(receipts[0]);
        delete copy.opening.arithmetic;
        assert.ok(assessPlay(card,copy,both[0]).issues.includes('arithmetic'));
        copy.opening.arithmetic=bundle.pin.sha256;
        copy.states[0]=copy.replayed[0]='a'.repeat(64);
        assert.ok(assessPlay(card,copy,both[0]).issues.includes('direction-replay'));
      }
    },bundle);
});
