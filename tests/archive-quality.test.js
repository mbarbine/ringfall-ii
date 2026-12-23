// tests/archive-quality.test.js
// Exercise frozen configure/draw/light methods with explicit non-rendering stubs.
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {Color,Group,Scene,Vector2,Vector3} from 'three';
import {ArenaRuntime,disposeArena,loadArena} from '../src/arena-runtime.js';
import {arenaEvidence} from '../src/arena-evidence.js';

const priorRatio=Object.getOwnPropertyDescriptor(globalThis,'devicePixelRatio');
before(()=>Object.defineProperty(globalThis,'devicePixelRatio',{value:3,configurable:true}));
after(()=>priorRatio?Object.defineProperty(globalThis,'devicePixelRatio',priorRatio):delete globalThis.devicePixelRatio);
const automatic=['auto',undefined,null,false,0,-0,0n,NaN,''];
const light=()=>({position:new Vector3(),color:new Color()});

function fixture(Arena,{phone=false,reduced=false,failResize=false}={}) {
  const media={matches:reduced,media:'(prefers-reduced-motion: reduce)'};
  const actor={id:'fixture',root:new Group(),release(){events.actor++;}};
  const events={resize:0,actor:0,decoration:0,observer:0,loop:0,renderer:0};
  const scene=new Scene(),group=new Group();scene.add(actor.root,group);
  const arena=Object.assign(Object.create(Arena.prototype),{
    initialMedia:media,minimizeMotion:media,touchDisplay:{matches:phone},
    actors:[actor],tokens:0,scene,textures:new Map(),venueId:'dome',
    decoration:{group,fans:[],release(){events.decoration++;}},
    observer:{disconnect(){events.observer++;}},
    renderer:{shadowMap:{enabled:true},capabilities:{getMaxAnisotropy(){return 8;}},
      info:{render:{frame:0,calls:0,triangles:0},memory:{textures:0,geometries:0}},
      getPixelRatio(){return 1;},setAnimationLoop(loop){assert.equal(loop,null);events.loop++;},
      dispose(){events.renderer++;}},
    key:{...light(),target:light(),shadow:{mapSize:new Vector2(1024,1024),
      camera:{updateProjectionMatrix(){}}}},rim:light(),ambient:{},
    resize(){events.resize++;if(failResize)throw Error('fixture resize failure');},events,
  });
  return arena;
}

function runtimeFor(Arena,options={}) {
  const instances=[];
  const runtime=new ArenaRuntime({},false,async()=>class {
    constructor(canvas,spectator,quality){
      const arena=fixture(Arena,options);arena.constructorQuality=quality;
      instances.push(arena);return arena;
    }
  });
  return {runtime,instances};
}

const qualityState=arena=>({pixelCap:arena.pixelCap,shadows:arena.renderer.shadowMap.enabled,
  budget:{...arena.budget},reduced:arena.minimizeMotion.matches});
const match=rules=>({version:rules,tick:9,options:{mode:'training',venue:'dome',seed:7},
  players:[{x:-1,z:0},{x:1,z:0}],events:[{t:1,outcome:'hit',move:'headbutt',defender:1}]});

function drawBudgetPrefix(Arena,arena,rules,dt) {
  const stop=Symbol('first post-budget boundary');
  Object.defineProperty(arena.decoration,'table',{configurable:true,get(){throw stop;}});
  try {
    assert.throws(()=>Arena.prototype.draw.call(arena,match(rules),dt),error=>error===stop);
  } finally { delete arena.decoration.table; }
}

function lightingState(arena,fill) {
  const sample=l=>({position:l.position.toArray(),color:l.color.toArray(),intensity:l.intensity});
  return {key:sample(arena.key),target:arena.key.target.position.toArray(),rim:sample(arena.rim),
    fill:sample(fill),ambient:arena.ambient.intensity,exposure:arena.renderer.toneMappingExposure,
    shadow:{resolution:arena.key.shadow.mapSize.toArray(),radius:arena.key.shadow.radius,
      normalBias:arena.key.shadow.normalBias,bias:arena.key.shadow.bias}};
}

for(let rules=30;rules<=38;rules++) {
  test(`rules ${rules}: every Auto fallback and repeated explicit setting uses the real archived configure`,async()=>{
    const Arena=await loadArena(rules),configure=Arena.prototype.configure;
    for(const phone of [false,true])for(const requested of automatic) {
      const {runtime,instances}=runtimeFor(Arena,{phone,reduced:true});
      const arena=await runtime.get(rules,requested),baseline=fixture(Arena,{phone});
      configure.call(baseline,'auto',true);
      assert.equal(arena.quality,'fixed-auto');assert.equal(arena.requestedQuality,'auto');
      assert.deepEqual(qualityState(arena),qualityState(baseline));
      assert.equal(arena.pixelCap,phone?1.65:2);
      assert.equal(arena.minimizeMotion,arena.initialMedia,'first normalization keeps the constructor media object');
      arena.initialMedia.matches=false;
      assert.equal(arena.minimizeMotion.matches,false,'later OS preference changes remain visible');
      const wrapper=arena.configure;
      assert.equal(await runtime.get(rules,requested),arena);
      assert.equal(arena.configure,wrapper,'same-graph reuse does not stack adapters');
      assert.equal(instances.length,1);
      for(const [index,next] of ['performance','auto','cinema',undefined,false,'auto'].entries()) {
        const reduced=Boolean(index%2),expected=next||'auto';
        arena.configure(next,reduced);configure.call(baseline,expected,reduced);
        assert.equal(arena.requestedQuality,expected);
        assert.equal(arena.quality,expected==='auto'?'fixed-auto':expected);
        assert.deepEqual(qualityState(arena),qualityState(baseline));
        assert.notEqual(arena.minimizeMotion,arena.initialMedia,'later explicit reduced-motion settings retain archived semantics');
      }
      assert.equal(Arena.prototype.configure,configure,'the frozen prototype is unchanged');
      disposeArena(arena);disposeArena(arena);disposeArena(baseline);
      assert.equal(arena.events.renderer,1);assert.equal(arena.events.actor,1);
    }
  });

  test(`rules ${rules}: actual draw-budget guard stays fixed and Auto lighting remains identical`,async()=>{
    const Arena=await loadArena(rules);
    const {directLights}=await import(`../src/legacy/rules${rules}/src/arena-light.js`);
    for(const phone of [false,true]) {
      const {runtime}=runtimeFor(Arena,{phone}),arena=await runtime.get(rules,'auto');
      const baseline=fixture(Arena,{phone});Arena.prototype.configure.call(baseline,'auto',false);
      const expected=qualityState(baseline),candidateFill=light(),baselineFill=light();
      directLights(arena,match(rules),{ring:true},candidateFill,.3,.6);
      directLights(baseline,match(rules),{ring:true},baselineFill,.3,.6);
      assert.deepEqual(lightingState(arena,candidateFill),lightingState(baseline,baselineFill));
      assert.equal(arena.key.shadow.radius,2.3,'Auto must not inherit the Cinema radius');
      for(let frame=0;frame<4;frame++) {
        drawBudgetPrefix(Arena,baseline,rules,.11);
        drawBudgetPrefix(Arena,arena,rules,.11);
        assert.deepEqual(qualityState(arena),expected);
      }
      assert.equal(baseline.pixelCap,.65,'the unmodified Auto branch reproduces its original reduction');
      assert.equal(baseline.renderer.shadowMap.enabled,false);
      const evidence=arenaEvidence(arena,match(rules));
      assert.equal(evidence.quality,'auto');assert.equal(evidence.effectiveQuality,'fixed-auto');
      assert.equal(evidence.render.qualityCap,phone?1.65:2);assert.equal(evidence.render.shadows,true);
      arena.configure('performance',true);
      assert.equal(arenaEvidence(arena,match(rules)).quality,'performance');
      assert.equal(arenaEvidence(arena,match(rules)).effectiveQuality,'performance');
      disposeArena(arena);disposeArena(baseline);
    }
  });
}

test('current and older shared-graph Arena keep their original configure and constructor request',async()=>{
  const Arena=await loadArena(39),{runtime}=runtimeFor(Arena,{phone:true});
  const arena=await runtime.get(29,'performance');
  assert.equal(arena.constructorQuality,'performance');
  assert.equal(arena.configure,Arena.prototype.configure);
  assert.equal(arena.requestedQuality,undefined);assert.equal(arena.events.resize,0);
  for(const quality of ['auto','performance','cinema']) {
    arena.configure(quality,false);
    assert.equal(arena.quality,quality);assert.equal(arena.requestedQuality,undefined);
    const report=arenaEvidence(arena,match(39));
    assert.equal(report.quality,quality);assert.equal(report.effectiveQuality,quality);
  }
  assert.equal(await runtime.get(39,'auto'),arena);
  disposeArena(arena);
});

test('a failed initial normalization disposes its instance and a later request recovers',async()=>{
  const Arena=await loadArena(30),instances=[];
  let fail=true;
  const runtime=new ArenaRuntime({},false,async()=>class {
    constructor(){
      const arena=fixture(Arena,{failResize:fail});fail=false;
      instances.push(arena);return arena;
    }
  });
  await assert.rejects(runtime.get(30,'auto'),/fixture resize failure/);
  const failed=instances[0];
  assert.equal(failed.minimizeMotion,failed.initialMedia);
  assert.equal(failed.disposed,true);assert.equal(failed.events.renderer,1);
  assert.equal(runtime.arena,null);assert.equal(runtime.revision,null);
  const recovered=await runtime.get(30,'auto');
  assert.equal(recovered.quality,'fixed-auto');assert.equal(recovered.disposed,undefined);
  disposeArena(recovered);
});
