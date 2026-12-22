// tests/climb.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {packFrame,readFrame,sampleFrame} from '../src/broadcast.js';
import {callChoices} from '../src/call-pad.js';
import {climbOffer,riseAt,launchClear,canPull,chainOptions,fixtures,traversalPolicy} from '../src/climb.js';
import {heldPiece} from '../src/environment.js';
import {step} from '../src/simulation.js';
import {poseCard} from '../src/ensemble.js';
import {preload,fittedActor} from '../tools/grip-continuity.mjs';
import {dome} from '../tools/turkey-dome-sequence.mjs';
import {pieces} from '../tools/ringside-routes.mjs';
import {scene,take,options,slamTake,comboTake,reboundTake} from '../tools/climb-sequence.mjs';

const routes=[['yard','tree','jump'],['underground','cage','grapple'],
  ['backstage','wall','kick'],['turkey_dome','table','punch'],['turkey_dome','cage','jump']];
const events=(m,type)=>m.events.filter(e=>e.type===type);
const calls=(m,a,b)=>callChoices(m,a,b,{},false,heldPiece(m,a.slot)).map(c=>c.name);
function replay({initial,m,commands}){
  const copy=structuredClone(initial);
  for(const input of commands)step(copy,structuredClone(input));
  assert.deepEqual(copy.events,m.events);
  assert.deepEqual(copy.players,m.players);
  assert.deepEqual(copy.objects,m.objects);
  assert.deepEqual(copy.table,m.table);
}
for(const slot of [0,1]){
  for(const [venue,kind,move] of routes){
    test(venue+' '+kind+' ascent, launch and recovery, seat '+slot,()=>{
      const s=take(venue,kind,slot,move),{frames,a,b,m}=s;
      const start=frames[0].players[slot],{ticks,height}=start.climb;
      assert.equal(start.climb.kind,kind);
      assert.equal(start.inputReceipts.at(-1).status,'started');
      assert.ok(calls(s.initial,s.initial.players[slot],s.initial.players[1-slot]).includes('Climb '+kind));
      const up=frames[ticks+1],f=up.players[slot];
      assert.equal(riseAt(f),height);
      assert.ok(calls(up,f,up.players[1-slot]).includes('Splash'));
      assert.equal(events(m,'climb').length,1);
      const launch=events(m,'takeoff');
      assert.equal(launch.length,1);
      assert.equal(launch[0].prop,kind);
      assert.equal(frames[launch[0].t-1].players[slot].airFrom.launchHeight,height);
      assert.equal(events(m,'dive-hit').length,1);
      assert.ok(b.hp<s.initial.players[b.slot].hp);
      assert.equal(a.mode,'ready');
      assert.ok(!a.climb&&!a.airFrom);
      const wire=readFrame(s.initial,JSON.parse(JSON.stringify(packFrame(up))));
      assert.equal(wire.players[slot].climb.kind,kind);
      assert.equal(riseAt(wire.players[slot]),height);
      assert.ok(riseAt(sampleFrame(frames[8],frames[11],10.5).players[slot])>0);
      if(kind!=='table')for(const q of frames.slice(1,Math.floor(ticks*.65)))
        assert.ok(q.players[slot].z-s.site.z>=.7,'body clears platform lip');
      replay(s);
    });
    test(venue+' '+kind+' reverses from a partial climb, seat '+slot,()=>{
      const s=scene(venue,kind,slot);
      s.play({act:'corner'});
      for(let t=0;t<13;t++)s.play();
      assert.equal(launchClear(s.m,s.a,s.b),false);
      s.play({act:'kick'});
      s.play({act:'action'});
      assert.ok(s.a.climb.down);
      for(let t=0;t<42;t++)s.play();
      assert.equal(s.a.mode,'ready');
      assert.equal(events(s.m,'takeoff').length,0);
      assert.equal(events(s.m,'climb-down').length,1);
      assert.ok(Math.abs(s.a.z-s.initial.players[slot].z)<.02);
      replay(s);
    });
  }
  test('Pull and table break happen once, seat '+slot,()=>{
    for(const [v,k] of [['turkey_dome','table'],['yard','tree']]){
      const s=take(v,k,slot,'pull'),e=events(s.m,'climb-fall');
      assert.equal(e.length,1);
      assert.equal(e[0].prop,k);
      const reach=events(s.m,'climb-reach')[0];
      assert.equal(e[0].t-reach.t,8);
      const before=s.frames[reach.t-2],after=s.frames[e[0].t-1];
      assert.ok(canPull(before,before.players[1-slot],before.players[slot]));
      assert.equal(after.players[slot].mode,'down');
      assert.ok(after.players[slot].dropHeight>0);
      assert.equal(after.players[1-slot].mode,'unseat');
      assert.equal(s.m.table.broken,k==='table');
      assert.equal(events(s.m,'break').length,k==='table'?1:0);
      assert.equal(events(s.m,'takeoff').length,0);
      assert.equal(s.a.mode,'ready');
      assert.equal(s.b.mode,'ready');
      replay(s);
    }
  });
  test('An object link is an independent attack, seat '+slot,()=>{
    for(const [defense,expected] of [['none','gear-hit'],['guard','block'],['dodge','miss'],['punch','punch']]){
      const s=comboTake(slot,defense);
      assert.equal(events(s.m,'gear-link').length,1);
      assert.equal(events(s.m,'gear-hit').length,defense==='none'?2:1);
      assert.equal(s.m.events.at(-1).type,expected);
      const w=s.frames[s.link-1];
      assert.deepEqual(calls(w,w.players[slot],w.players[1-slot]),['Shove','Throw']);
      if(defense==='punch')assert.ok(s.a.hp<s.initial.players[slot].hp);
      replay(s);
    }
    const thrown=comboTake(slot,'none','chair','throw');
    assert.equal(events(thrown.m,'gear-throw').length,1);
    assert.ok(!heldPiece(thrown.m,slot));
    const noSecond=comboTake(slot,'none','chair',null);
    assert.equal(events(noSecond.m,'gear-link').length,0);
    assert.equal(events(noSecond.m,'gear-hit').length,1);
  });
  test('Turn a seated drive before contact or take the break, seat '+slot,()=>{
    for(const age of [26,31,42,46]){
      const {m,a,b,play}=dome(['thomas','beer_bandit_bill'],slot);
      m.options.traversal=traversalPolicy;
      Object.assign(a,{x:7,z:1.76,outside:true});
      Object.assign(b,{x:7,z:2.75,outside:true});
      for(let i=0;i<140;i++){
        const left=i===0?{act:'prop'}:i===21?{act:'headbutt'}:{};
        const right=b.mode==='seated'&&b.age===age?{act:'grapple',guard:true}:
          i>=24&&i<45?{run:true,z:.32}:{};
        if(right.act && age===31)assert.ok(calls(m,b,a).includes('Counter drive'));
        play(left,right);
      }
      const counter=age>=30&&age<43;
      assert.equal(events(m,'chair-counter').length,+counter);
      assert.equal(events(m,'gear-break').length,+!counter);
      assert.equal(events(m,'chair-press').length,+!counter);
      assert.ok(!m.objects.find(o=>o.kind==='chair').seat);
    }
  });
  test('A clean rebound can feed a new grip, lift and slam, seat '+slot,()=>{
    for(const [v,k] of routes.slice(0,3)){
      const s=reboundTake(v,k,slot);
      assert.deepEqual(s.m.events.slice(0,5).map(e=>e.type),['punch','scenery-hit','grip','lift','throw']);
      assert.equal(events(s.m,'scenery-hit')[0].prop,k);
      assert.equal(s.frames[9].players[1-slot].hp,s.frames[16].players[1-slot].hp);
      assert.ok(s.frames[24].players[1-slot].z>s.frames[12].players[1-slot].z+.11);
      replay(s);
      const guarded=reboundTake(v,k,slot,true,false);
      assert.equal(events(guarded.m,'scenery-hit').length,0);
      assert.equal(events(guarded.m,'block').length,1);
    }
  });
}

test('Existing cards, empty stamina, occupied and broken supports reject climb',()=>{
  for(const opts of [{traversal:undefined},{equipmentPolicy:undefined},{traversal:'future'}]){
    const s=scene('yard','tree',0,false,opts);
    assert.equal(s.offer(),null);
    s.play({act:'corner'});
    assert.ok(!s.a.climb);
    assert.equal(events(s.m,'climb').length,0);
  }
  const s=scene('turkey_dome','table',0,true);
  s.a.stamina=4;
  assert.equal(s.offer(),null);
  s.a.stamina=70;
  s.play({act:'corner'},{act:'corner'});
  assert.equal(s.m.players.filter(f=>f.climb).length,1);
  assert.equal(climbOffer(s.m,s.b),null);
  s.m.table.broken=true;
  s.play();
  assert.equal(s.a.mode,'down');
  assert.equal(events(s.m,'break').length,0);
  assert.equal(s.offer(),null);
});

test('Aisles, launch bounds and maximum dwell time',()=>{
  const s=scene('turkey_dome','wall');
  s.play({act:'corner'});
  for(let i=0;i<57;i++)s.play();
  assert.ok(launchClear(s.m,s.a,s.b));
  s.b.z=-s.a.z;
  assert.equal(launchClear(s.m,s.a,s.b),false);
  s.play({act:'kick'});
  for(let i=0;i<215;i++)s.play();
  assert.equal(s.a.mode,'ready');
  assert.equal(events(s.m,'takeoff').length,0);
  assert.equal(events(s.m,'climb-down').length,1);
  assert.equal(fixtures('unknown').length,0);
});

test('All nine portable types require an intact piece and a confirmed opening',()=>{
  for(const kind of pieces){
    const s=comboTake(0,'none',kind);
    assert.equal(events(s.m,'gear-link').length,1,kind);
    const q=s.frames[s.link-1],a=q.players[0],p=q.players[1],gear=heldPiece(q,0);
    assert.equal(chainOptions(q,a,p,gear),'headbutt');
    for(const extra of [{hit:false},{confirmed:false},{target:3},{objectMove:{...a.objectMove,linked:true}}])
      assert.equal(chainOptions(q,{...a,...extra},p,gear),null);
    assert.equal(chainOptions(q,a,p,null),null);
    assert.equal(chainOptions(q,a,p,{kind:'bogus'}),null);
  }
});

test('Fitted slam receivers flex asymmetrically and keep the landing and reduced poses',async()=>{
  await preload(options.ids);
  for(const slot of [0,1]){
    const s=slamTake(slot),active=options.ids.map(fittedActor),base=options.ids.map(fittedActor);
    const delta=(tick,reduced)=>{
      const frame=s.frames[tick-1],reference=structuredClone(frame);
      delete reference.options.traversal;
      poseCard(active,frame,false,reduced);
      poseCard(base,reference,false,reduced);
      const diff=k=>{
        const position=group=>group[1-slot].bones[k].getWorldPosition(new Vector3());
        return position(active).distanceTo(position(base));
      };
      return ['head','leftFoot','rightFoot','leftHand','rightHand'].map(diff);
    };
    assert.equal(events(s.m,'throw').length,1);
    const u=delta(54,false),v=delta(73,false);
    assert.ok(Math.max(...u.slice(1,3))>.025,JSON.stringify(u));
    assert.ok(Math.abs(u[1]-u[2])>.01);
    assert.ok(Math.max(...v.slice(3))>.015,JSON.stringify(v));
    const trail=delta(82,false);
    assert.ok(Math.max(...trail.slice(1,3))>.06,JSON.stringify(trail));
    assert.ok(delta(91,false).every(n=>n<1e-5));
    assert.ok(delta(54,true).every(n=>n<1e-5));
    replay(s);
  }
});

test('A reachable strike interrupts ascent, a high perch clears it and a pull clears the lip',()=>{
  for(const slot of [0,1])for(const [v,k] of routes.slice(0,3)){
    for(const early of [true,false]){
      const s=scene(v,k,slot,true);
      for(let i=0;i<95;i++)s.play(i?{}:{act:'corner'},i===(early?4:55)?{act:'punch'}:{});
      assert.equal(events(s.m,'climb-fall').length,+early);
      assert.equal(events(s.m,'miss').length,+!early);
      assert.equal(!!s.a.climb,!early);
    }
    const s=take(v,k,slot,'pull'),fall=events(s.m,'climb-fall')[0];
    assert.ok(s.frames[fall.t+10].players[slot].z>=s.site.z+.7);
  }
});

test('Support height participates in swept projectile contact',async()=>{
  const {sweptObjectContact}=await import('../src/object-combat.js');
  const s=scene('underground','cage');
  s.play({act:'corner'});
  for(let i=0;i<55;i++)s.play();
  const path=y=>sweptObjectContact({x:s.a.x-2,z:s.a.z,y},{x:s.a.x+2,z:s.a.z,y},s.a,.18);
  assert.equal(path(1.2),null);
  assert.ok(path(2.5));
});

test('A successful link cannot repeat and empty or broken gear cannot offer one',()=>{
  const s=comboTake();
  const start=s.frames[s.link-1],a=start.players[0],p=start.players[1],item=heldPiece(start,0);
  for(const invalid of [{brokenAt:2},{uses:0},{flight:{}},{windup:{}}])
    assert.equal(chainOptions(start,a,p,{...item,...invalid}),null);
  for(const f of s.frames.slice(s.link)){
    const [left,right]=f.players;
    assert.equal(chainOptions(f,left,right,heldPiece(f,0)),null);
  }
});

test('All eight shoulder releases keep the load and landing while the receiver folds in flight',async()=>{
  const {grips,carries}=await import('../tools/grip-sequence.mjs');
  await preload(options.ids);
  for(const slot of [0,1])for(const [name,[,,move]] of Object.entries(carries)){
    const s=slamTake(slot,grips[name]),r=1-slot;
    const lift=s.frames.find(m=>m.players[r].mode==='thrown').players[r];
    assert.ok(lift.rack);
    assert.equal(lift.action,move);
    assert.equal(events(s.m,'throw').length,1);
    const active=options.ids.map(fittedActor),prior=options.ids.map(fittedActor);
    for(const phase of [0,.49,.77,1]){
      const q=s.frames[lift.actionStartedAt-1+Math.round(lift.duration*phase)];
      const old=structuredClone(q);
      delete old.options.traversal;
      poseCard(active,q);poseCard(prior,old);
      const deltas=['head','leftHand','rightHand','leftFoot','rightFoot'].map(k=>{
        const get=pair=>pair[r].bones[k].getWorldPosition(new Vector3());
        return get(active).distanceTo(get(prior));
      });
      assert.ok(deltas.every(Number.isFinite),move);
      if(phase===0 || phase===1)assert.ok(Math.max(...deltas)<1e-5,move+' '+phase+' '+deltas);
      else assert.ok(Math.max(...deltas)>.01,move+' '+phase+' '+deltas);
    }
  }
});


test('A climber can beat the eight-tick reach before the board breaks',()=>{
  for(const slot of [0,1])for(const act of ['action','jump']){
    const s=scene('turkey_dome','table',slot,true);
    for(let i=0;i<55;i++)s.play(i===0?{act:'corner'}:i===35?{act}:{},i===31?{act:'grapple'}:{});
    assert.equal(events(s.m,'climb-reach').length,1);
    assert.equal(events(s.m,'climb-miss').length,1);
    assert.equal(events(s.m,'climb-fall').length,0);
    assert.equal(events(s.m,act==='action'?'climb-down':'takeoff').length,1);
    assert.equal(s.m.table.broken,false);
    replay(s);
  }
});

test('The challenger plants outside the tabletop and reaches the ankles on both sides',async()=>{
  await preload(options.ids);
  for(const slot of [0,1]){
    const s=take('turkey_dome','table',slot,'pull'),group=options.ids.map(fittedActor);
    const tick=events(s.m,'climb-fall')[0].t;
    const q=s.frames[tick-2],other=group[1-slot];
    for(const frame of s.frames.slice(tick-11,tick-1))poseCard(group,frame);
    const point=(actor,k)=>actor.bones[k].getWorldPosition(new Vector3());
    for(const key of ['chest','pelvis'])assert.ok(point(other,key).z>q.table.z+.48);
    for(const side of ['left','right']){
      const hand=point(other,side+'Hand');
      const feet=['leftFoot','rightFoot'].map(k=>point(group[slot],k));
      assert.ok(Math.min(...feet.map(foot=>foot.distanceTo(hand)))<.23);
      assert.ok(point(other,side+'Foot').y>-.67);
    }
  }
});
