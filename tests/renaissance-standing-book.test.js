import {test} from 'node:test';
import assert from 'node:assert/strict';
import {forecast,planPlay,playScripts} from '../tools/renaissance/standing-play-plan.mjs';
import {playSummary} from '../tools/renaissance/standing-play-job.mjs';
import {openBookTrial,verifyBook} from '../tools/renaissance/standing-book.mjs';
import {openRoute,optionsFor} from '../tools/renaissance/routes-input.mjs';

const version='lead-cross-v1',args=['book',0,version];
test('a Lead Cross study cannot supply ordinary keyboard or arithmetic results',()=>{
  for(const invalid of [['book',0],['book',1,version],['book',0,'old'],['all',0,version],['smoke',0,version]])
    assert.throws(()=>playScripts(...invalid));
  const plan=planPlay(...args);
  assert.deepEqual(plan.cases.map(c=>c.key),['combo-0','combo-1']);
  const rows=plan.cases.map(c=>({...c,status:'observed',prefix:true,rows:[{},{}]}));
  const result=playSummary({book:version},plan,rows);
  assert.equal(result.observedTrials,2);
  assert.equal(result.matchedPairs,undefined);
  assert.equal(result.bothSeats,undefined);
  assert.throws(()=>playSummary({book:version,arithmetic:{}},plan,rows));
  assert.throws(()=>playSummary({book:version},plan,[{...rows[0],move:'jab'},rows[1]]));
});

test('the native book requires two distinct fresh Exhibition instances',()=>{
  const {bookVersion,...s}=playScripts(...args)[0];
  const {m,advance}=openRoute(s),other=openRoute(s).m;
  const request={options:optionsFor(s),book:bookVersion,local:true,seat:0};
  assert.throws(()=>openBookTrial({...request,local:false},m,other));
  assert.throws(()=>openBookTrial({...request,book:'none'},m,other));
  assert.throws(()=>openBookTrial(request,m,m));
  advance(m,{});
  assert.throws(()=>openBookTrial(request,m,other));
});

for(const c of planPlay(...args).cases)
  test('seat '+c.seat+' earns the parent and starts the optional fifth strike before either reaction',()=>{
    const s=playScripts(...args)[c.trial];
    const pair=[false,true].map(guard=>forecast(s,c.beat,guard));
    assert.deepEqual(pair[0].states.slice(0,c.tick),pair[1].states.slice(0,c.tick));
    for(const [i,p] of pair.entries()){
      const contact=p.visits[c.beat].contact;
      const valid=r=>verifyBook(r,c,!!i,contact,p.ticks);
      assert.equal(valid(p.books),true);
      assert.deepEqual(JSON.parse(JSON.stringify(p.books)),p.books);
      assert.ok(p.books.standard.finishes.some(e=>e.code===null&&e.move===null));
      assert.equal(p.visits[c.beat].outcome,i?'block':'hit');
      assert.equal(p.visits[3].move,'rail_cross');
      assert.ok(p.follow.owned);
      assert.equal(JSON.stringify(p.tape).includes(version),false);
      assert.equal(JSON.stringify(p.options).includes(version),false);
      assert.deepEqual(forecast(s,c.beat,!!i),p);
      for(const change of [r=>r.trial.starts.splice(4,1),r=>r.trial.starts[4].pressId=6,
        r=>r.trial.finishes=r.trial.finishes.filter(e=>e.code!=='PPKP'),
        r=>r.standard.starts[4].move='combo',r=>r.exhibition.finishes.push({code:'PPKPP'}),
        r=>r.tick++,r=>r.seat=1-r.seat]){
        const copy=structuredClone(p.books);
        change(copy);assert.equal(valid(copy),false);
      }
    }
  });
