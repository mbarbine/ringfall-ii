import test from 'node:test';
import assert from 'node:assert/strict';
import {emptySurface,prepareRecovery,submittedPose,retireSurface,startupRetry} from '../src/graphics-recovery.js';

function trial({cancel,fail,afterLoad,afterFence}={}){
  let valid=true,lost=false,removed=0,adopted=0,released=0;
  const actions=[],attributes=new Map([['id','arena'],['width','1600'],['height','1000'],['aria-label','Wrestling arena']]);
  const scratch={style:{cssText:'color: white'},removeAttribute:k=>attributes.delete(k),
    setAttribute:(k,v)=>attributes.set(k,v),remove:()=>removed++};
  const canvas={id:'arena',clientWidth:340,clientHeight:201,
    cloneNode(deep){assert.equal(deep,false);return scratch;},
    after(item){
      assert.equal(item,scratch);
      assert.equal(attributes.has('id'),false);
      assert.equal(attributes.get('aria-hidden'),'true');
      assert.equal(attributes.has('width'),false);
      assert.match(item.style.cssText,/visibility:hidden/);
      assert.match(item.style.cssText,/width:340px;height:201px/);
      actions.push('mount');
    }};
  let game={version:39,tick:1612,options:{ids:['a','b'],venue:'dome',designs:[null,{color:'blue'}]},
    players:[{hp:61},{hp:100}]};
  const at=stage=>{
    actions.push(stage);
    if(stage===fail)throw Error('Failed '+stage);
    if(stage===cancel)valid=false;
  };
  const gl={isContextLost:()=>lost};
  const next={renderer:{getContext:()=>gl},quality:'performance',
    async setCard(...params){
      assert.deepEqual(params,[game.options.ids,game.options.venue,game.options.designs]);
      at('card');
      if(afterLoad)game=afterLoad(game);
      if(fail==='lost-loaded')lost=true;
    },
    draw(m,delta){
      assert.notEqual(m,game);
      assert.equal(delta,0);m.players[0].hp=0;
      at('draw');
      next.cinemaEvidence={presented:fail!=='present',visible:{current:true,
        tick:m.tick,poseTick:fail==='pose'?m.tick-1:m.tick,rules:m.version,renderBefore:4,renderFrame:5}};
    }};
  const runtime={arena:next,async get(version,quality){
    assert.equal(version,39);assert.equal(quality,'performance');at('create');return next;
  }};
  const execute=()=>prepareRecovery({canvas,current:()=>valid&&cancel!=='initial',read:()=>game,
    make(surface){assert.equal(surface,scratch);at('runtime');return runtime;},
    configure(a){assert.equal(a,next);at('configure');},
    async wait(context,current){
      assert.equal(context,gl);
      assert.equal(current(),true);
      at('fence');
      if(afterFence)game=afterFence(game);
      if(fail==='lost-fence')lost=true;
      return {status:fail==='deadline'?'deadline':'signaled'};
    },
    commit(surface,manager,arena,tick){
      assert.equal(surface,scratch);assert.equal(manager,runtime);assert.equal(arena,next);
      assert.equal(scratch.style.cssText,'color: white');
      assert.deepEqual(Object.fromEntries(attributes),{'aria-label':'Wrestling arena'});
      assert.equal(valid,true);
      assert.equal(tick,next.cinemaEvidence.visible.poseTick);
      at('commit');adopted++;
    },
    release(a){assert.ok(!a||a===next);released++;actions.push('release');}});
  return {execute,canvas,next,actions,finish:()=>({removed,adopted,released,game})};
}

test('detached retry retains the marked canvas until a complete current pose clears the GPU fence',async()=>{
  const t=trial();
  assert.equal(await t.execute(),'ready');
  assert.deepEqual(t.actions,['mount','runtime','create','configure','card','draw','fence','commit']);
  const {game,...counts}=t.finish();
  assert.deepEqual(counts,{removed:0,adopted:1,released:0});
  assert.equal(game.tick,1612);assert.equal(game.players[0].hp,61);
  assert.ok(submittedPose(t.next,game));
  for(const values of [{poseTick:0},{tick:2},{current:false},{rules:30},{renderBefore:5}]){
    const a=structuredClone(t.next.cinemaEvidence);
    Object.assign(a.visible,values);
    assert.equal(submittedPose({...t.next,cinemaEvidence:a},game),false);
  }
  assert.equal(submittedPose({...t.next,quality:'cinema'},game),false);
  assert.notEqual(emptySurface(t.canvas),t.canvas);
});

test('a room can advance while loading or waiting for its replacement without rewinding the room',async()=>{
  const t=trial({afterLoad:m=>({...m,tick:1632}),afterFence:m=>({...m,tick:1640})});
  assert.equal(await t.execute(),'ready');
  assert.equal(t.next.cinemaEvidence.visible.tick,1632);
  assert.equal(t.finish().game.tick,1640);
});

for(const cancel of ['initial','create','card','fence'])
  test('automatic restore, exit or stale booking cancels pending retry at '+cancel,async()=>{
    const t=trial({cancel});
    assert.equal(await t.execute(),'canceled');
    const {removed,adopted,released}=t.finish();
    assert.equal(removed,cancel==='initial'?0:1);
    assert.equal(released,removed);assert.equal(adopted,0);
  });

for(const fail of ['runtime','create','configure','card','draw','fence','commit',
  'lost-loaded','lost-fence','deadline','present','pose'])
  test('recovery retains the old surface and releases unsuccessful work after '+fail,async()=>{
    const t=trial({fail});
    if(['lost-loaded','lost-fence','deadline','present','pose'].includes(fail))
      assert.ok(['unconfirmed','context-lost','no-submission'].includes(await t.execute()));
    else await assert.rejects(t.execute(),new RegExp('Failed '+fail));
    const {removed,adopted,released,game}=t.finish();
    assert.equal(removed,1);assert.equal(adopted,0);assert.equal(released,1);assert.equal(game.tick,1612);
    assert.equal(game.players[0].hp,61);
  });

test('a previously retired or absent surface is safe to clean twice',()=>{
  retireSurface(null);
  retireSurface({disposed:true,renderer:{getContext(){throw Error('retired twice');}}});
});

test('startup retries belong to one unstarted booking and require an explicit action for each request',()=>{
  for(const message of ['THREE.WebGLRenderer: Error creating WebGL context.',
    'THREE.WebGLRenderer: Error creating WebGL context with your selected attributes.']){
    const calls=[];
    let epoch=12;
    const make=()=>startupRetry(new Error(message),()=>epoch===12,()=>calls.push(epoch));
    const button=make(),other=make();
    assert.deepEqual(calls,[]);
    button();button();
    assert.deepEqual(calls,[12]);
    epoch++;
    other();
    assert.deepEqual(calls,[12]);
    assert.equal(make(),null);
  }
  for(const error of [null,new TypeError('Unable to preload CSS'),new Error('lost'),
    new Error('WebGL context unavailable'),new Error('Loading the scene failed: Error creating WebGL context.')])
    assert.equal(startupRetry(error,()=>true,()=>assert.fail('Unexpected retry')),null);
});
