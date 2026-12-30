import assert from 'node:assert/strict';
import test from 'node:test';
import {joints} from '../tools/dockyard/fit.js';
import {openExchange} from '../tools/dockyard/episode.js';
import {describe,digest,eligible,fitRepresentation,HORIZON,nearest,observeInitiator,observePhase,semanticKey}
  from '../tools/renaissance/retrieval-model.mjs';
import {fitEpisode,protocol} from '../tools/renaissance/retrieval-episodes.mjs';
import {compare,scoreChoices,validateSources,verifyControl} from '../tools/renaissance/retrieval-study.mjs';

const contacts=()=>[0,1].map(()=>({soles:3,palms:0,hands:[],patches:[],heights:[0,0]}));
function toy(){
  const data=Array.from({length:64},(_,i)=>{
    const x=Float32Array.from({length:16},(_,j)=>Math.sin((j+1)*(i+1)*.53));
    return {split:'development',x,y:Float32Array.of(x[2]+.3*x[3],x[6]-.5*x[10],x[1]+x[12])};
  });
  return {data,layout:{a:8,b:8}};
}

test('separates original roster groups and all variants, including the positive controls',()=>{
  const plan=protocol(),seen=new Map();
  assert.equal(plan.length,35);
  for(const p of plan)for(const id of p.ids){
    if(seen.has(id))assert.equal(seen.get(id),p.group);
    seen.set(id,p.group);
  }
  assert.equal(seen.size,18);
  const episode=(i,ids)=>({layout:{a:3},receipt:{id:'r'+i,group:'g'+i,ids,
    split:i?'holdout':'development',eligible:2,labels:1,ticks:10,replayed:10,
    commandsSha256:digest(['command',i]),authoritySha256:digest(['game',i]),
    posesSha256:digest(['pose',i]),observationsSha256:digest(['obs',i])}});
  const a=episode(0,['a','b']),b=episode(1,['c','d']);
  validateSources([a,b]);
  assert.throws(()=>validateSources([a,episode(1,['b','c'])]),/Roster/);
  b.receipt.commandsSha256=a.receipt.commandsSha256;
  assert.throws(()=>validateSources([a,b]),/trajectory/);
});

test('current command is the only desired path source, phase is known before completion',()=>{
  const row=openExchange().advance(),c=contacts();
  Object.defineProperty(row,'phase',{get(){throw Error('future timeline');}});
  const p=row.match.players.map(f=>({...f,instance:f.actionInstance,move:f.action??null,root:[f.x,0,f.z],
    orientations:{chest:[0,0,0,1]},bones:Object.fromEntries(joints.map((j,i)=>[j,[f.x,i*.1,f.z]]))}));
  const phase=observePhase(null,row);
  assert.equal(phase,'approach');
  const seat=observeInitiator(null,row);
  assert.equal(seat,null);
  const a=describe(row,p,p,c,phase,seat);
  const b=describe({match:row.match,commands:[{},{}]},p,p,c,phase,seat);
  const layout=a.layout,offset=layout.pose+layout.jointVelocity+layout.rootVelocity;
  assert.equal(Object.keys(layout).length,9);
  assert.equal(layout.pose,96);
  assert.equal(layout.jointVelocity,96);
  assert.deepEqual(a.x.slice(0,offset),b.x.slice(0,offset));
  assert.notDeepEqual(a.x.slice(offset,offset+layout.desired),b.x.slice(offset,offset+layout.desired));
  assert.deepEqual(a.x.slice(offset+layout.desired),b.x.slice(offset+layout.desired));
  assert.throws(()=>observePhase(null,{match:row.match,events:[{type:'lift',t:2}]}),/Off-clock/);
  assert.equal(observeInitiator(null,{commands:[{},{act:'grapple'}],events:[]}),1);
  assert.equal(observeInitiator(null,{commands:[{},{act:'grapple',guard:true}],events:[]}),null);
  assert.throws(()=>semanticKey(row,null,'tie',c),/context/);
});

test('cross-roster searches share an exact pool, measure paired choices and report incomplete strata',()=>{
  const make=(group,split,x,y,key='ok')=>{
    const id=group+'/0',match=openExchange().row.match;
    for(const p of match.players)p.id=group+p.slot;
    const records=[{id,group,split,key,phase:'approach',loaded:false,holds:[],match,x}];
    const targets=new Map([[id,Float32Array.of(y,0,0)]]);
    return {records,targets,constantVelocity:targets};
  };
  const dev=[make('a','development',[0,1],1),make('b','development',[2,0],2)];
  const hold=[make('q','holdout',[0,0],2),make('r','holdout',[0,0],1,'incompatible')];
  const model={direct:x=>x,learned:x=>[x[1]],dimensions:{direct:2,learned:1}};
  const {result}=compare(model,dev,hold);
  assert.equal(result.primary.common,1);
  assert.equal(result.primary.changed,1);
  assert.equal(result.primary.directMinusLearnedM,1);
  assert.equal(result.all.noCompatible,1);
  assert.equal(result.liveCompatibleAmongVisits,0);
  assert.equal(result.macroDirectMinusLearnedM,null);
});

test('both seats, current events, contact states and live authority gate precede descriptors',()=>{
  const row=openExchange().advance(),c=contacts();
  const key=(r=row,seat=0,phase='approach',cc=c)=>semanticKey(r,seat,phase,cc);
  const base={key:key(),match:row.match,holds:[],split:'control',authoritySha256:digest(row.match)};
  const invalid={...base,get x(){throw Error('incompatible feature read');}};
  const keys=[key(row,1),key(row,0,'tie'),key({...row,events:[{type:'grip',slot:0,target:1}]})];
  for(const i of [0,1]){
    for(const setting of [{action:'wrong'},{mode:'down'},{age:99},{duration:42},{target:i},
      {outside:true},{actionInstance:12},{rear:true},{rack:true}]){
      const changed=structuredClone(row);
      Object.assign(changed.match.players[i],setting);
      keys.push(key(changed));
    }
    for(const setting of [{soles:1},{palms:1},{hands:[['waist',-1]]},{patches:[['collar',1,false]]}]){
      const cc=contacts();
      Object.assign(cc[i],setting);
      keys.push(key(row,0,'approach',cc));
    }
  }
  const pool=keys.map(k=>Object.create(invalid,{key:{value:k}}));
  const moved=structuredClone(row.match);
  moved.players[1].x+=.01;
  pool.push(Object.create(invalid,{match:{value:moved}}),Object.create(invalid,{holds:{value:['crossing']}}));
  pool.push(Object.create(invalid,{authoritySha256:{value:'stale'}}));
  assert.equal(nearest(base,eligible(base,pool,true),x=>x,new Map()),null);
  assert.deepEqual(eligible({...base,holds:['buried']},[base],true),[]);
  assert.throws(()=>eligible({...base,split:'holdout'},[{...base,split:'development'}]),/Overlapping/);
});

test('fixed supervised projection depends on development labels and has deterministic ties',()=>{
  const {data,layout}=toy(),model=fitRepresentation(data,layout);
  const again=fitRepresentation(data,layout),x=data[0].x;
  assert.equal(model.modelSha256,again.modelSha256);
  assert.deepEqual(model.learned(x),again.learned(x));
  assert.equal(model.direct(x).length,16);
  assert.equal(model.learned(x).length,12);
  const changed=fitRepresentation(data.map((r,i)=>({...r,y:data[(i+1)%data.length].y})),layout);
  assert.deepEqual(model.direct(x),changed.direct(x));
  assert.notDeepEqual(model.learned(x),changed.learned(x));
  data[12].split='holdout';
  assert.throws(()=>fitRepresentation(data,layout),/development/);
  const pool=[{id:'b',x},{id:'a',x}];
  assert.deepEqual(nearest({x},pool,model.learned,new Map()),{cost:0,id:'a'});
});

test('a future hold censors scoring only and never triggers best-of-available substitution',()=>{
  const choice={id:'q',direct:{id:'a'},learned:{id:'b'}},y=Float32Array.of(1,0,0);
  const query=new Map([['q',y]]),ref=new Map([['b',y],['c',y]]);
  const [censored]=scoreChoices([choice],ref,query,query);
  assert.equal(censored.errors,null);
  assert.equal(censored.usableLearned,true);
  assert.equal(censored.direct.id,'a');
  ref.set('a',Float32Array.of(0,0,0));
  const [observed]=scoreChoices([choice],ref,query,query);
  assert.deepEqual(observed.errors,{direct:1,learned:0,stationary:1,velocity:0});
});

test('fresh original rigs, held windows and independent legal replay control',async()=>{
  // Off-plan fixtures only. No benchmark holdout rig, tape or trajectory.
  const fitted=[];
  for(let i=0;i<3;i++)fitted.push(await fitEpisode({id:'s'+i,group:'smoke',ids:['chad','britt'],
    split:'control',seat:0,approach:true,reversal:i===2,wait:3}));
  const [a]=fitted;
  assert.equal(a.receipt.ticks,a.receipt.replayed);
  assert.ok(a.receipt.quality.hands>0&&a.receipt.holds['no-history']===1);
  assert.ok(a.receipt.labels>0&&a.receipt.labels<a.receipt.eligible);
  for(const [t,r] of a.records.entries()){
    assert.equal(a.targets.has(r.id),t+HORIZON<a.records.length&&
      a.records.slice(t,t+HORIZON+1).every(p=>p.holds.length===0));
    assert.equal(Object.hasOwn(r,'x'),!r.holds.length);
    assert.ok(!('y' in r)&&!('target' in r));
  }
  // Control checks are about authorized eligibility, not representation
  // quality. Exercise a deterministic projection without fitting any control.
  const result=verifyControl({direct:x=>x,learned:x=>x.slice(0,5),dimensions:{direct:a.records.find(r=>r.x).x.length,learned:5}},fitted);
  assert.ok(result.exact>0&&result.liveMismatch>0&&result.sharedPrefix>0);
  assert.equal(result.exact+result.held,result.ticks);
});
