import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {mkdtemp,writeFile,unlink,rmdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {tolerance,observeWear,withContactStudy} from '../tools/renaissance/strike-side.mjs';
import {firstChange,schedules,observeRecording} from '../tools/renaissance/strike-side-study.mjs';
import {instrumentWear,pairedModule} from '../tools/renaissance/replay-comparison.mjs';
import {forecast,playScripts} from '../tools/renaissance/standing-play-plan.mjs';
import {directionBundle} from '../tools/renaissance/direction-bundle.mjs';

test('the baseline, an exact-side tie and symmetric wear only differ on centered upper-body contacts',()=>{
  const measure=(policy,zone,delta)=>withContactStudy(policy,()=>{
    const side=delta>0?0:1;
    return observeWear(40,'probe',zone,side,delta,1,0,1,0,side===0 ? .75 : .25);
  });
  for(const delta of [-tolerance,0,tolerance]){
    const {value,contacts}=measure('current','body',delta);
    assert.equal(value,delta>0 ? .75 : .25);
    assert.equal(contacts[0].centered,true);
    assert.equal(measure('tie','body',delta).value,.25);
    assert.equal(measure('symmetric','body',delta).value,.5);
    assert.equal(measure('symmetric','head',delta).value,.5);
    assert.equal(measure('symmetric','leg',delta).value,value);
    assert.equal(measure('tie','leg',delta).contacts[0].centered,false);
  }
  for(const x of [2*tolerance,-2*tolerance,.01,-.1]){
    const baseline=measure('current','body',x);
    assert.equal(baseline.contacts[0].centered,false);
    for(const policy of ['symmetric','tie'])assert.equal(measure(policy,'body',x).value,baseline.value);
  }
});

test('one failed probe cannot leave a policy or a participant in the next run',()=>{
  assert.throws(()=>withContactStudy('tie',()=>withContactStudy('tie',()=>0)),/Invalid/);
  assert.throws(()=>withContactStudy('active',()=>0));
  assert.throws(()=>withContactStudy('current',()=>Promise.resolve()),/simulation pass/);
  assert.throws(()=>withContactStudy('tie',()=>observeWear(2,'move','body',0,NaN,1,0,1,0,.75)),/Invalid/);
  assert.throws(()=>observeWear(),/Missing/);
  assert.deepEqual(withContactStudy('tie',()=>42),{value:42,contacts:[]});
});

test('the in-memory observer rejects changed calculations and does not select history or production',async()=>{
  const file='src/strike-context.js',text=await readFile(file,'utf8');
  assert.match(instrumentWear(text,file),/__recordWear/);
  for(const name of ['./'+file,'src/archive/strike-context.js','src/legacy/strike-context.js','src/simulation.js'])
    assert.equal(instrumentWear(text,name),null);
  for(const edited of [text+text,text.replace('const wear=clamp','const wear =clamp'),'__recordWear'+text])
    assert.throws(()=>instrumentWear(edited,file),/binding/);
  assert.equal(await readFile(file,'utf8'),text);
});

test('compare expanded commands including their last edge and reject hidden booking or duration changes',()=>{
  const at=(tick,count,keys)=>({tick,count,value:{raw:keys,packet:{keys}}});
  const a={options:{seed:7},seat:1,local:false,ticks:3,strokes:[at(1,3,[])],tape:[at(1,2,[]),at(3,1,['J'])]};
  const b={...a,tape:[at(1,1,[]),at(2,1,[]),at(3,1,['J'])]};
  assert.equal(schedules(a,b).firstPacket,null);
  const c={...a,tape:[at(1,3,[])]};
  assert.equal(schedules(a,c).firstPacket,3);
  assert.equal(firstChange([0,1],[0]),2);
  for(const changes of [{seat:0},{ticks:2},{local:true},{options:{seed:6}},{tape:[at(1,1025,[])]},
    {strokes:[at(2,3,[])]}])assert.throws(()=>schedules(a,{...a,...changes}));
});

test('both real schedules round-trip through isolated Native and geometric baselines with their own exact packet history',async()=>{
  const script=playScripts('extended',256).find(c=>c.seed===57340&&c.seat===0&&c.kind==='neutral');
  assert.ok(script);
  const [{code,modules},direction]=await Promise.all([pairedModule(process.cwd(),'centerline-study'),directionBundle()]);
  assert.ok(Object.hasOwn(modules,'src/strike-context.js'));
  assert.ok(!Object.hasOwn(direction.pin.modules,'src/strike-context.js'));
  const dir=await mkdtemp(join(tmpdir(),'frwf-side-')),file=join(dir,'observer.mjs');
  await writeFile(file,code,{flag:'wx',mode:0o600});
  try{
    const {integrate}=await import(pathToFileURL(file).href);
    const native=forecast(script,3,false),isolated=forecast(script,3,false,direction);
    const pair={native,isolated};
    assert.equal(isolated.visits[3].move,'collar_high_cross');
    assert.equal(isolated.visits[3].contact,186);
    for(const [record,mode] of [[native,'native'],[isolated,'angle']]){
      const bytes=JSON.stringify(record);
      const current=await integrate(record,mode+'/current');
      assert.deepEqual(current.states,record.states);
      assert.deepEqual(current.decisions,record.decisions);
      assert.ok(current.contacts.some(r=>r.tick===40&&r.zone==='body'&&r.centered));
      const tie=await integrate(record,mode+'/tie');
      const symmetric=await integrate(record,mode+'/symmetric');
      assert.ok(tie.contacts.filter(r=>r.centered).every(r=>r.chosen===1));
      assert.ok(symmetric.contacts.filter(r=>r.centered).every(r=>r.chosen===null));
      assert.equal(JSON.stringify(record),bytes);
    }
    assert.throws(()=>observeRecording(pair,'native',{'native/current':{node:{states:[]}}}),/forecast changed/);
    for(const [mode,changes] of [['native/tie',{tape:[{...native.tape[0],count:1025}]}],
      ['angle/current',{tape:[{...native.tape[0],tick:3}]}],['angle/current',{options:{...native.options,rules:38}}],
      ['native/other',{}],['legacy/tie',{}]])await assert.rejects(integrate({...native,...changes},mode));
  }finally{await unlink(file);await rmdir(dir);}
});
