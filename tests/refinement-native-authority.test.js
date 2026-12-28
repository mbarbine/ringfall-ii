// tests/refinement-native-authority.test.js — Controlled authority integrity at reciprocal evaluation boundaries.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createProxyPlan, nativeExecutor, runProxyShard } from '../tools/refinement-proxy-export.mjs';

const plan=createProxyPlan({revision:'a'.repeat(40),rules:39,tableVersion:'cpu-diff-v1',slot:0,rosterIds:['chad','dale'],venueIds:['dome']});
const pair=plan.pairs[0];
const finish=m=>{m.result={winner:0,tick:m.tick,method:'fixture'};};
function fixture(){
  const authority={
    createMatch(options){return {version:options.rules,options,tick:0,limit:2,result:null,players:options.ids.map((id,slot)=>({id,slot,x:slot,z:0,hp:100,stamina:50,mode:'ready'}))};},
    bot(){return {act:'punch'};},
    step(m){m.tick++;if(m.tick===2)finish(m);},
  };
  const telemetry={createMatchTelemetry:()=>({}),observeMatch(){},finishMatchRecord(_o,m,controls){const p=m.options;return {schema:'frwf2.match-telemetry',v:1,rules:m.version,seed:p.seed,venue:p.venue,difficulty:p.difficulty,mode:p.mode,format:p.format,cpuPolicy:p.cpuPolicy,difficultyTable:p.difficultyTable,lengthTicks:m.result.tick,result:{winner:m.result.winner},fighters:m.players.map(f=>({id:f.id,slot:f.slot,control:controls[f.slot],stats:{attempts:{jab:1}}}))};}};
  return {authority,telemetry};
}
function reject(mutate,pattern){
  const {authority,telemetry}=fixture();mutate(authority,telemetry);
  const execute=nativeExecutor(authority,telemetry);
  assert.throws(()=>execute(plan,pair,0),pattern);
  const shard=runProxyShard(plan,{start:0,count:1,execute});
  assert.equal(shard.status,'failed');assert.equal(shard.rows.length,0);assert.equal(shard.promotionAuthorized,false);
}
function initial(a,change){const create=a.createMatch;a.createMatch=options=>{const m=create(options);change(m);return m;};}

test('valid native fixture retains reciprocal row identity and terminal telemetry',()=>{
  const {authority,telemetry}=fixture();const shard=runProxyShard(plan,{start:0,count:1,execute:nativeExecutor(authority,telemetry)});
  assert.equal(shard.status,'passed');assert.deepEqual(shard.rows.map(r=>r.record.lengthTicks),[2,2]);
  assert.deepEqual(shard.rows.map((r,i)=>r.record.fighters[i].control),['proxy','proxy']);
});
test('prefinished match cannot masquerade as executed bout',()=>reject(a=>initial(a,m=>{m.result={winner:0,tick:1,method:'fixture'};}),/silently changed fixture/));
test('requested rules and actual player slot ordering must match',()=>{
  reject(a=>initial(a,m=>{m.options={...m.options,rules:38};}),/silently changed fixture/);
  reject(a=>initial(a,m=>{m.players[0].slot=1;}),/silently changed fixture/);
});
test('native step cannot skip a tick or complete without advancing',()=>{
  reject(a=>{a.step=m=>{m.tick+=2;finish(m);};},/did not advance exactly once/);
  reject(a=>{a.step=m=>{m.result={winner:0,tick:1,method:'fixture'};};},/did not advance exactly once/);
});
test('transient nonfinite state fails even if a subsequent tick would recover',()=>{
  reject(a=>{a.step=m=>{m.tick++;m.players[0].hp=m.tick===1?NaN:100;if(m.tick===2)finish(m);};},/Nonfinite native state/);
  reject(a=>initial(a,m=>{m.players[0].x=Infinity;}),/Nonfinite native state/);
});
test('terminal result must match the final tick and include a legal outcome and method',()=>{
  for(const patch of [{tick:1},{winner:2},{method:''}])reject(a=>{a.step=m=>{m.tick++;if(m.tick===2){finish(m);Object.assign(m.result,patch);}};},/Invalid native terminal result/);
});
test('telemetry must describe the actual terminal result and duration',()=>{
  for(const patch of [{lengthTicks:1},{result:{winner:1}}])reject((_a,t)=>{const finish=t.finishMatchRecord;t.finishMatchRecord=(...args)=>({...finish(...args),...patch});},/Native telemetry terminal mismatch/);
});
test('fighter identity cannot drift during a native bout',()=>reject(a=>{a.step=m=>{m.tick++;if(m.tick===1)m.players[0].id='other';else{m.players[0].id=m.options.ids[0];finish(m);}};},/Native fighter identity changed/));
test('authority cannot change the requested roster through the supplied options array',()=>{
  reject(a=>{const create=a.createMatch;a.createMatch=options=>{options.ids[0]='other';return create(options);};},/silently changed fixture/);
});
test('transient fixture identity drift cannot pass through restored terminal metadata',()=>{
  for(const [change,restore] of [[m=>m.version=38,m=>m.version=39],[m=>m.options.seed++,m=>m.options.seed--],[m=>m.options.cpuPolicy='other',m=>m.options.cpuPolicy='brain-v1'],[m=>m.options.ids[0]='other',m=>m.options.ids[0]=m.players[0].id]]){
    reject(a=>{a.step=m=>{m.tick++;if(m.tick===1)change(m);else{restore(m);finish(m);}};},/Native fixture identity changed/);
  }
});
test('authority cannot change the regulation limit during a measured bout',()=>{
  reject(a=>{a.step=m=>{m.tick++;m.limit=m.tick===1?3:2;if(m.tick===2)finish(m);};},/Native fixture identity changed/);
});

test('executor cannot mutate the canonical pair or relabel its seed',()=>{
  const {authority,telemetry}=fixture(),execute=nativeExecutor(authority,telemetry);
  const shard=runProxyShard(plan,{start:0,count:1,execute:(p,f,seat)=>{
    f.seed+=1;
    return execute(p,f,seat);
  }});
  assert.equal(shard.status,'failed');assert.equal(shard.rows.length,0);assert.equal(shard.failure.index,0);
  assert.equal(shard.promotionAuthorized,false);
});
for(const [label,mutate] of [
  ['a later reciprocal pair',p=>{p.pairs[1].seed+=1;}],
  ['the plan digest',p=>{p.planSha256='b'.repeat(64);}],
  ['the roster catalog',p=>{p.rosterIds.push('other');}],
  ['the venue catalog',p=>{p.venueIds.push('yard');}],
  ['the pair order',p=>{p.pairs.reverse();}],
])test('executor cannot change '+label,()=>{
  const {authority,telemetry}=fixture(),execute=nativeExecutor(authority,telemetry);
  const shard=runProxyShard(plan,{start:0,count:2,execute:(p,f,seat)=>{
    if(f.index===0&&seat===0)mutate(p);
    return execute(p,f,seat);
  }});
  assert.equal(shard.status,'failed');assert.equal(shard.rows.length,0);assert.equal(shard.promotionAuthorized,false);
});

test('observer cannot skip an authority tick between steps',()=>reject((a,t)=>{
  a.step=m=>{m.tick++;if(m.tick>=3)finish(m);};
  t.observeMatch=(_o,m)=>{if(m.tick===1)m.tick++;};
},/Telemetry mutated authority/));
test('observer cannot rewrite the terminal winner',()=>reject((_a,t)=>{
  t.observeMatch=(_o,m)=>{if(m.result)m.result.winner=1;};
},/Telemetry mutated authority/));
test('observer cannot introduce nonfinite terminal state',()=>reject((_a,t)=>{
  t.observeMatch=(_o,m)=>{if(m.result)m.players[0].hp=NaN;};
},/Telemetry mutated authority/));
test('finalizer cannot rewrite authority duration and return a matching record',()=>reject((_a,t)=>{
  const finalize=t.finishMatchRecord;
  t.finishMatchRecord=(o,m,controls)=>{m.tick++;m.result.tick=m.tick;return finalize(o,m,controls);};
},/Telemetry mutated authority/));
test('finalizer cannot change authority result method',()=>reject((_a,t)=>{
  const finalize=t.finishMatchRecord;
  t.finishMatchRecord=(o,m,controls)=>{m.result.method='rewritten';return finalize(o,m,controls);};
},/Telemetry mutated authority/));
test('observer cannot alter the regulation limit at the terminal boundary',()=>reject((_a,t)=>{
  t.observeMatch=(_o,m)=>{if(m.result)m.limit++;};
},/Telemetry mutated authority/));

// Command generation must not silently advance or terminate the authority.
for(const [label,mutate,restore] of [
  ['tick',m=>m.tick++,()=>{}],
  ['terminal result',m=>finish(m),m=>{m.result=null;}],
  ['fixture identity',m=>m.options.seed++,m=>m.options.seed--],
  ['fighter identity',m=>m.players[0].id='other',m=>m.players[0].id=m.options.ids[0]],
  ['nonfinite state',m=>m.players[0].hp=NaN,m=>m.players[0].hp=100],
])test('veteran command cannot mutate '+label+' before authority step',()=>reject(a=>{
  a.bot=m=>{mutate(m);return {act:'punch'};};
  a.step=m=>{restore(m);m.tick++;if(m.tick>=2)finish(m);};
},/Command generation mutated authority/));

// Observation must not change finite combat state or substitute fighter objects.
for(const [label,mutate] of [
  ['position',m=>{m.players[0].x+=1;}],
  ['health',m=>{m.players[0].hp-=1;}],
  ['stamina',m=>{m.players[1].stamina-=1;}],
  ['mode',m=>{m.players[0].mode='stunned';}],
  ['fighter reference',m=>{m.players[0]={...m.players[0]};}],
])test('observer cannot change finite '+label,()=>reject((_a,t)=>{
  t.observeMatch=(_o,m)=>{if(m.tick===1)mutate(m);};
},/Telemetry mutated authority/));
test('finalizer cannot change finite terminal health',()=>reject((_a,t)=>{
  const finalize=t.finishMatchRecord;
  t.finishMatchRecord=(o,m,controls)=>{m.players[0].hp-=1;return finalize(o,m,controls);};
},/Telemetry mutated authority/));

// The veteran command generator may read combat state but may not move or injure a fighter.
for(const [label,mutate] of [
  ['finite position',m=>{m.players[0].x+=1;}],
  ['finite health',m=>{m.players[0].hp-=1;}],
  ['finite stamina',m=>{m.players[1].stamina-=1;}],
  ['combat mode',m=>{m.players[0].mode='stunned';}],
  ['fighter reference',m=>{m.players[0]={...m.players[0]};}],
])test('veteran command cannot change '+label,()=>reject(a=>{
  a.bot=m=>{mutate(m);return {act:'punch'};};
},/Command generation mutated authority/));
