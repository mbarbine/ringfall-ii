// tests/replay-feedback-capture-admission.test.js — Exercise capture publication at retention boundaries.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../src/replay-feedback.js',import.meta.url),'utf8');
const start=source.indexOf('  async function collect(s,expanded){');
const end=source.indexOf('\n  async function open(',start);
assert(start>=0,'Capture function missing');
const collectSource=source.slice(start,end<0?undefined:end);
function fixture({duringDraw,duringSnapshot,online=false}={}){
  const plan=[{tick:20,angle:'Side'},{tick:21,angle:'High'}];
  const s={meta:{online,actors:['a','b'],expires:100},plan,views:[]};
  const replacement={views:[]};
  let now=99,draws=0,snapshots=0,restores=0,displays=0;
  const messages=[],buttons=new Map();
  const context={session:s,angles:['Side','High'],measure:()=>{},
    $:key=>{if(!buttons.has(key))buttons.set(key,{});return buttons.get(key);},
    requestAnimationFrame:fn=>queueMicrotask(fn),say:message=>messages.push(message),
    admit(value){if(context.session!==value)return false;if(now>=value.meta.expires){value.views.length=0;context.session=null;return false;}return true;},
    draw(tick,angle){draws++;duringDraw?.(controls);return {tick,angle};},
    snapshot(arena,view,measure,maxActors){snapshots++;duringSnapshot?.(controls);return {...view,image:'fixture',measure,maxActors};},
    restore(){restores++;},display(){displays++;}};
  const controls={expire:()=>{now=100;},replace:()=>{s.views.length=0;context.session=replacement;}};
  const collect=runInNewContext(collectSource+'\ncollect',context);
  return {s,replacement,context,messages,run:expanded=>collect(s,expanded),stats:()=>({draws,snapshots,restores,displays})};
}
test('expiry during synchronous arena draw prevents private pixel capture',async()=>{
  const f=fixture({duringDraw:c=>c.expire()});await f.run(true);
  assert.equal(f.stats().snapshots,0);assert.equal(f.s.views.length,0);
  assert.equal(f.messages.length,1);assert.equal(f.stats().displays,0);
});
test('expiry during screenshot encoding prevents publication and additional capture status',async()=>{
  const f=fixture({duringSnapshot:c=>c.expire()});await f.run(true);
  assert.equal(f.stats().snapshots,1);assert.equal(f.s.views.length,0);
  assert.equal(f.messages.length,1);assert.equal(f.stats().displays,0);
});
test('replacement during draw prevents obsolete pixel capture and status',async()=>{
  const f=fixture({duringDraw:c=>c.replace()});await f.run(true);
  assert.equal(f.stats().snapshots,0);assert.equal(f.s.views.length,0);
  assert.equal(f.messages.length,1);assert.equal(f.context.session,f.replacement);assert.equal(f.stats().restores,0);
});
test('replacement during encoding cannot repopulate a retired report',async()=>{
  const f=fixture({duringSnapshot:c=>c.replace()});await f.run(true);
  assert.equal(f.stats().snapshots,1);assert.equal(f.s.views.length,0);
  assert.equal(f.messages.length,1);assert.equal(f.context.session,f.replacement);assert.equal(f.stats().restores,0);
});
test('valid expanded local and online captures preserve angle, count and projection admission',async()=>{
  for(const online of [false,true]){
    const f=fixture({online});await f.run(true);
    assert.deepEqual(f.stats(),{draws:2,snapshots:2,restores:1,displays:1});
    assert.deepEqual(f.s.views.map(x=>x.tick),[20,21]);assert.equal(f.s.views[0].maxActors,2);
    assert.equal(f.s.views[0].measure===null,online);assert.equal(f.messages.length,3);
  }
});
test('single-frame mode captures exactly one view',async()=>{
  const f=fixture();await f.run(false);assert.equal(f.s.views.length,1);
  assert.deepEqual(f.stats(),{draws:1,snapshots:1,restores:1,displays:1});
});
