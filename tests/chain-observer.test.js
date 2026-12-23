// tests/chain-observer.test.js
// Exercise detached observer bookkeeping with VM doubles, not browser or gameplay qualification.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createContext,runInContext} from 'node:vm';
import {installChainObserver,instanceObservation} from './browser/chain-observer.mjs';

const plain=value=>JSON.parse(JSON.stringify(value));
const names=['pelvis','chest','head','leftHand','rightHand','leftFoot','rightFoot'];
const fighter=slot=>({slot,id:slot?'dale':'chad',mode:'ready',age:0,move:'jab',instance:51+slot,
  guard:false,x:slot,z:0,speed:0,vx:0,vz:0,stamina:100,hp:100,outside:false,eliminated:false,
  bones:Object.fromEntries(names.map(name=>[name,[slot,1,0]]))});

function fixture(options={}){
  const nodes=new Map(),listeners=new Map(),callbacks=new Map(),calls={gameplay:[],audit:0,arena:0};
  let now=100,nextCallback=1;
  const node=selector=>{
    if(!nodes.has(selector))nodes.set(selector,{hidden:selector==='#overlay',textContent:'',
      value:selector==='#graphics'?'cinema':'',checked:false,getClientRects:()=>[{}]});
    return nodes.get(selector);
  };
  node('#pace').textContent='1×';
  node('.buttons [data-control="punch"]').textContent='Punch';
  const players=[fighter(0),fighter(1)];
  const evidence={schema:1,metadata:{rules:39,seed:17,venue:'dome',mode:'training',drill:'ten'},
    latest:{tick:10,players},totalFrames:10,invalid:0,
    lastFrame:{index:10,at:now,tick:10,poseTick:10,gapMs:16,drawMs:2,players},
    graphics:{blocked:false,tick:10},faults:[],issues:[],events:[],receipts:[],
    receiptTotals:{0:{observed:0,missing:0}},impactIntegrity:{missing:0,duplicates:0},
    maxFrameGapMs:16,maxClockStallMs:0};
  const arena={tick:10,rules:39,quality:'cinema',effectiveQuality:'cinema',reduced:false,
    camera:{cssViewport:{width:1280,height:800},drawingBuffer:{width:1600,height:1000},
      actors:players.map(player=>({slot:player.slot,id:player.id,
        landmarks:Array.from({length:6},()=>({view:[0,0,-1],ndc:[0,0,0]}))}))},
    render:{frame:10,pixelRatio:1.25,qualityCap:2,shadows:true,calls:7,triangles:120}};
  const audit={frames:2,invalid:0,rows:[{seq:7,pressId:1,actionInstance:51,move:'jab'}]};
  const window={
    frwfGameplayEvidence:mode=>{calls.gameplay.push(mode);return structuredClone(evidence);},
    frwfVisualAudit:()=>{calls.audit++;return structuredClone(audit);},
    frwfArenaEvidence:()=>{calls.arena++;return structuredClone(arena);},
    addEventListener(type,listener){
      if(!listeners.has(type))listeners.set(type,new Set());
      listeners.get(type).add(listener);
    },
    removeEventListener(type,listener){listeners.get(type)?.delete(listener);},
  };
  const document={hidden:false,querySelector:node};
  const context=createContext({window,document,structuredClone,performance:{now:()=>now},
    getComputedStyle:()=>({visibility:'visible',display:'block'}),
    requestAnimationFrame:callback=>{const id=nextCallback++;callbacks.set(id,callback);return id;},
    cancelAnimationFrame:id=>callbacks.delete(id)});
  const install=()=>runInContext(`(${installChainObserver.toString()})(${JSON.stringify(options)})`,context);
  install();
  return {observer:window.frwfExternalChainObserver,calls,evidence,arena,audit,document,node,
    listeners,callbacks,install,
    frame(){
      const entry=callbacks.entries().next().value;
      assert.ok(entry,'The observer must have scheduled a frame callback');
      callbacks.delete(entry[0]);now+=16;entry[1](now);
    },
    present(index,{tick=index,renderFrame=index}={}){
      evidence.totalFrames=index;evidence.latest.tick=tick;evidence.graphics.tick=tick;
      Object.assign(evidence.lastFrame,{index,tick,poseTick:tick,at:now});
      arena.tick=tick;arena.render.frame=renderFrame;
    },
    key(type,code='KeyJ',extra={}){
      const event={type,code,key:'j',isTrusted:true,repeat:false,timeStamp:now,
        shiftKey:false,ctrlKey:false,altKey:false,metaKey:false,...extra};
      for(const listener of [...(listeners.get(type)??[])])listener(event);
    },
  };
}

test('a supplied polling snapshot is reused without another gameplay read or duplicate payload',()=>{
  const f=fixture(),supplied=structuredClone(f.evidence);
  supplied.latest.tick=29;supplied.latest.players[0].hp=73;
  supplied.receipts=[{slot:0,seq:4,pressId:8,status:'canceled',reason:'ownership',tick:29}];
  supplied.events=[{n:3,t:28,type:'block',attacker:0,defender:1,loss:.5}];
  supplied.receiptTotals[0].missing=2;supplied.impactIntegrity.missing=1;
  supplied.faults=[{stage:'render',tick:28,message:'retained failure'}];
  const before=structuredClone(supplied),reads=f.calls.gameplay.length;
  const snapshot=f.observer.snapshot(supplied,{includeGameplay:false});
  assert.equal(f.calls.gameplay.length,reads);
  assert.equal(snapshot.tick,29);assert.equal(snapshot.players[0].hp,73);
  assert.equal(Object.hasOwn(snapshot,'gameplay'),false);
  assert.deepEqual(supplied,before,'Reusing the detached report must not alter its evidence');
  const report=f.observer.report(supplied,{includeGameplay:false});
  assert.equal(f.calls.gameplay.length,reads);
  assert.equal(Object.hasOwn(report.snapshot,'gameplay'),false);
  assert.equal(report.snapshot.tick,29);
  assert.equal(f.calls.arena,2,'Each snapshot still requests current complete arena evidence');
  f.observer.stop();
});

test('default snapshot and report callers retain gameplay while exports stay detached',()=>{
  const f=fixture();
  f.frame();f.key('keydown');f.key('keyup');f.observer.mark('after-input');
  const snapshot=f.observer.snapshot();
  assert.equal(snapshot.gameplay.metadata.seed,17);
  assert.equal(f.calls.gameplay.at(-1),true);
  const report=f.observer.report();
  assert.equal(report.snapshot.gameplay.totalFrames,10);
  report.frames[0].players[0].bones.head[0]=999;
  report.frames[0].camera.actors[0].landmarks[0].ndc[0]=999;
  report.inputs[0].heldAfter.push('KeyK');
  report.marks[0].players[0].hp=0;
  report.issues.push('reader-invented');
  report.frameCoverage.missingFrames=999;
  const reread=f.observer.report();
  assert.equal(reread.frames[0].players[0].bones.head[0],0);
  assert.equal(reread.frames[0].camera.actors[0].landmarks[0].ndc[0],0);
  assert.deepEqual(plain(reread.inputs[0].heldAfter),['KeyJ']);
  assert.equal(reread.marks[0].players[0].hp,100);
  assert.deepEqual(plain(reread.issues),[]);
  assert.equal(reread.frameCoverage.missingFrames,0);
  const deliveries=f.observer.deliveriesSince(0);
  deliveries[0].players[0].hp=0;deliveries[0].heldAfter.length=0;
  assert.equal(f.observer.deliveriesSince(0)[0].players[0].hp,100);
  assert.deepEqual(plain(f.observer.deliveriesSince(0)[0].heldAfter),['KeyJ']);
  f.observer.stop();
});

test('forward observation gaps are explicit without treating pre-installation frames as missing',()=>{
  const f=fixture();
  f.frame();
  assert.deepEqual(plain(f.observer.report().frameCoverage),{
    sampled:1,firstIndex:10,lastIndex:10,forwardGaps:0,missingFrames:0});
  const arenaCalls=f.calls.arena;
  f.frame();
  assert.equal(f.calls.arena,arenaCalls,'An unchanged presented frame must not reproject the arena');
  f.present(11);f.frame();f.present(14);f.frame();
  const report=f.observer.report();
  assert.deepEqual(plain(report.frames.map(frame=>frame.index)),[10,11,14]);
  assert.deepEqual(plain(report.frameCoverage),{
    sampled:3,firstIndex:10,lastIndex:14,forwardGaps:1,missingFrames:2});
  assert.ok(report.issues.includes('presented-frame-observation-gap'));
  f.present(12);f.frame();
  const reversed=f.observer.report();
  assert.ok(reversed.issues.includes('presented-frame-index-reversed'));
  assert.ok(reversed.issues.includes('actual-renderer-did-not-advance'));
  assert.equal(reversed.frameCoverage.missingFrames,2);
  f.observer.stop();
});

test('trusted edge bookkeeping retains order, modifiers, held transitions and terminal identity',()=>{
  const f=fixture();
  f.observer.mark('queued');
  f.key('keydown','KeyJ',{shiftKey:true});
  f.key('keydown','KeyJ',{shiftKey:true,repeat:true});
  f.key('keyup','KeyJ',{shiftKey:true});
  const rows=f.observer.deliveriesSince(0);
  assert.equal(f.observer.deliveryCount(),3);
  assert.deepEqual(plain(rows.map(row=>[row.captureId,row.type,row.repeat,row.heldBefore,row.heldAfter])),[
    [1,'keydown',false,[],['KeyJ']],
    [2,'keydown',true,['KeyJ'],['KeyJ']],
    [3,'keyup',false,['KeyJ'],[]],
  ]);
  for(const row of rows){
    assert.equal(row.trusted,true);assert.equal(row.shift,true);assert.equal(row.phase,'queued');
    assert.equal(row.seed,17);assert.equal(row.tick,10);assert.equal(row.terminalSeq,7);
  }
  assert.deepEqual(plain(f.observer.deliveriesSince(2).map(row=>row.captureId)),[3]);
  f.observer.stop();
});

test('quality, presentation identity and liveness failures remain observable',()=>{
  const f=fixture();f.frame();
  f.present(11,{renderFrame:10});f.evidence.metadata.seed=99;
  f.evidence.graphics.blocked=true;f.document.hidden=true;
  f.node('#graphics').value='performance';f.node('#motion-reduced').checked=true;
  f.arena.tick=9;f.arena.effectiveQuality='performance';f.arena.reduced=true;
  f.arena.render.shadows=false;f.arena.camera.drawingBuffer.width=800;
  f.frame();
  const issues=f.observer.report().issues;
  for(const code of ['match-seed-changed','page-hidden','graphics-blocked',
    'requested-quality-changed','reduced-motion-enabled','effective-render-quality-changed',
    'presented-frame-camera-identity-mismatch','actual-renderer-did-not-advance',
    'source-selected-drawing-buffer-changed'])assert.ok(issues.includes(code),code);
  f.observer.stop();
});

test('overflow and explicit stop retire callbacks and input listeners while retaining failures',()=>{
  const frames=fixture({limit:2});
  frames.frame();frames.present(11);frames.frame();frames.present(12);frames.frame();
  const frameReport=frames.observer.report();
  assert.equal(frameReport.stopped,true);
  assert.ok(frameReport.issues.includes('presented-frame-log-overflow'));
  assert.equal(frames.callbacks.size,0);
  const input=fixture();
  for(let i=0;i<301;i++)input.key(i%2?'keyup':'keydown');
  const inputReport=input.observer.report();
  assert.equal(inputReport.stopped,true);
  assert.equal(input.observer.deliveryCount(),301);
  assert.ok(inputReport.issues.includes('trusted-input-log-overflow'));
  assert.equal(input.callbacks.size,0);
  input.key('keydown');assert.equal(input.observer.deliveryCount(),301);
  const explicit=fixture();explicit.observer.stop();explicit.observer.stop();
  assert.equal(explicit.callbacks.size,0);
  assert.equal(explicit.listeners.get('keydown').size,0);
  assert.equal(explicit.listeners.get('keyup').size,0);
  assert.throws(explicit.install,/already installed/);
});

test('instance observations require the intended action, finite bones and visible rendered frames',()=>{
  const f=fixture();f.frame();
  const first=plain(f.observer.report().frames[0]),second=structuredClone(first);
  second.index++;second.poseTick++;second.renderFrame++;
  const wrongMove=structuredClone(first);wrongMove.players[0].move='kick';
  const wrongInstance=structuredClone(first);wrongInstance.players[0].instance++;
  const hidden=structuredClone(first);hidden.actorsInFrustum=false;
  const invalid=structuredClone(first);invalid.players[0].bones.head[0]=NaN;
  const noRender=structuredClone(first);noRender.renderFrame=null;
  const observation=instanceObservation([first,wrongMove,wrongInstance,hidden,invalid,noRender,second],51,'jab');
  assert.equal(observation.samples,2);assert.deepEqual(observation.poseTicks,[10,11]);
  assert.equal(observation.first,first);assert.equal(observation.last,second);
  f.observer.stop();
});
