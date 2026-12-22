// tests/free-climb.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {BoxGeometry,Group,Mesh,Vector3} from 'three';
import {soundEvents,muteEffects} from '../src/sound.js';
import {HighlightDesk} from '../src/highlight-desk.js';
import {impactPulse} from '../src/impact-haptics.js';
import {clearSightlines} from '../src/sightlines.js';
import {packFrame,readFrame,sampleFrame} from '../src/broadcast.js';
import {callChoices} from '../src/call-pad.js';
import {climbOffer,canPull,chooseClimb,riseAt} from '../src/climb.js';
import {freeClimb,freePolicy,inside,lane,supports,jumps,jumpCost} from '../src/support-map.js';
import {clearance,fallTicks,recoil} from '../src/landing-response.js';
import {impactSurface} from '../src/material-impact.js';
import {cleanInput,step,createMatch} from '../src/simulation.js';
import {poseCard} from '../src/ensemble.js';
import {preload,fittedActor} from '../tools/grip-continuity.mjs';
import {options,scene} from '../tools/climb-sequence.mjs';
import {climbStart,contest,takeover,tour,wait,freeTake} from '../tools/free-sequence.mjs';

const events=(m,type)=>m.events.filter(e=>e.type===type);
const calls=({m,a,b})=>callChoices(m,a,b,{},false,null);
function replay({initial,commands,m}){
  const copy=structuredClone(initial);
  for(const pair of commands)step(copy,structuredClone(pair));
  for(const key of ['players','events','objects','table','tick','phase'])assert.deepEqual(copy[key],m[key]);
}
for(const slot of [0,1]){
  test('Steer, hang, reverse, change direction, mantle and traverse the cage · '+slot,()=>{
    const s=climbStart('underground','cage',slot);
    const {a,m}=s;
    s.play({act:'corner'});
    wait(s,24,{z:-1});
    const h=riseAt(a),x=a.x;
    wait(s,9,{x:1});
    assert.ok(a.x>x+.28);
    assert.equal(riseAt(a),h);
    wait(s,5,{guard:true,z:-1});
    wait(s,5);
    assert.equal(riseAt(a),h);
    wait(s,8,{z:1});
    assert.ok(riseAt(a)<h);
    const sample=sampleFrame(s.frames[14],s.frames[22],19.5);
    assert.ok(Math.abs(sample.players[slot].climb.progress-18.5/50)<1e-6);
    wait(s,40,{z:-1});
    assert.ok(a.climb.top);
    const pos=a.x;
    wait(s,51,{x:-1,run:true});
    assert.ok(a.x<pos-1 && a.x>=a.climb.cx-a.climb.spanX);
    assert.equal(events(m,'perch').length,1);
    s.play({act:'action'});
    wait(s,49);
    assert.equal(a.mode,'ready');
    assert.ok(inside(m,a.x,a.z));
    replay(s);
  });
  test('Jump from the face without finishing the climb, including a real action receipt · '+slot,()=>{
    const s=climbStart('yard','tree',slot);
    s.play({act:'corner'});wait(s,21,{z:-1});
    const next=calls(s).find(c=>c.name==='Hop Pallet');
    assert.ok(next);
    s.play(next.command);
    assert.ok(s.a.climb.flight);
    assert.equal(s.a.inputReceipts.at(-1).status,'started');
    wait(s,80);
    assert.equal(s.a.climb.kind,'pallet');
    assert.equal(events(s.m,'perch').length,0);
    replay(s);
  });
  for(const ring of [false,true])test('Three transfers power one real aerial finish · '+(ring?'Dome':'Yard')+' · '+slot,()=>{
    const s=tour(slot,ring),{a,m,frames}=s;
    const kinds=ring?['speakerRight','wall','cage']:['pallet','table','rail'];
    assert.deepEqual(events(m,'land-support').map(e=>e.prop),kinds);
    assert.equal(events(m,'transfer').length,3);
    assert.equal(events(m,'dive-hit').length,1);
    assert.equal(events(m,'dive-hit')[0].transfers,3);
    assert.equal(events(m,'dive-hit')[0].support,kinds[2]);
    assert.equal(events(m,'takeoff').length,1);
    assert.equal(a.inputReceipts.filter(r=>r.act==='jump' && r.status==='started').length,3);
    for(const e of events(m,'transfer')){
      const first=frames[e.t-1],last=frames[e.t+e.ticks-1],mid=frames[e.t+Math.floor(e.ticks/2)-1];
      const f=mid.players[slot],q=f.climb.flight;
      assert.equal(riseAt(first.players[slot]),q.h0);
      assert.ok(riseAt(f)>Math.max(q.h0,q.h1));
      assert.ok(Math.abs(riseAt(last.players[slot])-q.h1)<1e-7);
      assert.equal(canPull(mid,mid.players[1-slot],f),false);
      assert.deepEqual(callChoices(mid,f,mid.players[1-slot],{},false,null),[]);
      const packed=readFrame(s.initial,JSON.parse(JSON.stringify(packFrame(mid))));
      assert.equal(riseAt(packed.players[slot]),riseAt(f));
      for(const frame of frames.slice(e.t,e.t+e.ticks)){
        const p=frame.players[slot];
        assert.ok(inside(m,p.x,p.z));
      }
    }
    replay(s);
  });
  for(const guard of [false,true])test('Contested table · '+(guard?'brace rejects jumper':'one break drops both')+' · '+slot,()=>{
    const s=contest(slot,guard),{a,b,m}=s;
    assert.equal(events(m,'break').length,+!guard);
    assert.equal(events(m,'ledge-counter').length,+guard);
    assert.equal(events(m,'ledge-check').length,+!guard);
    assert.equal(events(m,'climb-fall').length,guard?1:2);
    assert.equal(m.table.broken,!guard);
    const [left,right]=s.frames[events(m,'climb-fall')[0].t-1].players;
    const separation=Math.hypot(left.x-right.x,left.z-right.z);
    assert.ok(separation>.49&&separation<.8,'shoulders meet before roots overlap');
    assert.equal(!!b.climb,guard);
    assert.equal(a.falls,1);
    assert.equal(b.falls,+!guard);
    assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>1);
    replay(s);
  });
  test('Rail to occupied wall to splash · '+slot,()=>{
    const s=takeover(slot),{m}=s;
    const types=m.events.slice(4).map(e=>e.type);
    assert.deepEqual(types,['transfer','ledge-check','climb-fall','land-support','takeoff','kick','dive-hit','break']);
    assert.equal(events(m,'dive-hit')[0].transfers,1);
    const crash=events(m,'break')[0];
    assert.equal(crash.prop,'speakerRight');
    assert.equal(crash.t,events(m,'dive-hit')[0].t);
    assert.ok(!supports(m).some(o=>o.kind===crash.prop));
    const clear=structuredClone(s.initial);
    clear.objects=clear.objects.filter(o=>o.kind!==crash.prop);
    for(const pair of s.commands)step(clear,structuredClone(pair));
    assert.equal(events(clear,'dive-hit').length,1);
    assert.equal(events(clear,'break').length,0);
    replay(s);
  });
  test('Vacated landing, sidestep, and a broken target cannot award phantom contact · '+slot,()=>{
    for(const escape of ['leave','move','broken']){
      const s=climbStart('yard','rail',slot,'wall');
      s.play({act:'corner'},{act:'corner'});wait(s,52);
      const aim=jumps(s.m,s.a).find(q=>q.occupant===s.b);
      s.play({act:'jump',x:aim.x,z:aim.z});
      if(escape==='broken'){
        // Exercise destruction as an independent world change mid-flight.
        const forced=climbStart('yard','pallet',slot);
        forced.play({act:'corner'});wait(forced,19);
        const route=jumps(forced.m,forced.a).find(j=>j.dest.kind==='table');
        forced.play({act:'jump',x:route.x,z:route.z});
        forced.m.table.broken=true;
        wait(forced,65);
        assert.equal(events(forced.m,'climb-fall').length,1);
        assert.equal(events(forced.m,'land-support').length,0);
        assert.equal(events(forced.m,'break').length,0);
        continue;
      }
      if(escape==='leave')s.play({},{act:'action'});
      wait(s,60,{},escape==='move'?{x:1,run:true}:{});
      assert.equal(events(s.m,'ledge-check').length,0);
      assert.equal(events(s.m,'land-support').length,+(escape==='leave'));
      assert.equal(events(s.m,'ledge-miss').length,+(escape==='move'));
      replay(s);
    }
  });
}

test('Every offered touch destination survives command quantization on all five venues',()=>{
  const kinds=new Set();
  let hops=0;
  for(const venue of ['yard','dome','turkey_dome','underground','backstage']){
    for(const site of supports(climbStart(venue,'table').m)){
      const s=climbStart(venue,site.kind),{m,a}=s;
      s.play({act:'corner'});wait(s,54);
      assert.equal(a.climb.kind,site.kind);
      assert.equal(riseAt(a),site.height);
      kinds.add(site.kind);
      for(const call of calls(s).filter(c=>c.name.startsWith('Hop '))){
        const route=jumps(m,a,cleanInput(call.command))[0];
        assert.equal(call.name,'Hop '+route?.dest.name,venue+' '+site.kind);
        hops++;
      }
    }
  }
  assert.equal(kinds.size,9);
  assert.ok(hops>22);
});
test('Open floor, blocked apron, no stamina, neutral dive and unmodified cards stay separate',()=>{
  const s=climbStart('yard','table');
  s.play({act:'corner'});wait(s,28);
  assert.deepEqual(jumps(s.m,{...s.a,stamina:jumpCost-1}),[]);
  s.play({act:'jump',z:1});wait(s,80);
  assert.equal(events(s.m,'land-floor').length,1);
  const landing=s.frames[events(s.m,'land-floor')[0].t-1].players[0];
  assert.ok(landing.landingMotion.load>0 && landing.vz>0 && landing.vz<landing.landingMotion.vz);
  assert.equal(events(s.m,'takeoff').length,0);
  assert.equal(s.a.mode,'ready');
  replay(s);
  const d=climbStart('turkey_dome','table');
  d.play({act:'corner'});wait(d,30);
  assert.ok(!lane(d.m,d.a,{x:-7,z:-5.5}));
  d.play({act:'jump',x:-1});
  assert.equal(d.a.inputReceipts.at(-1).status,'rejected');
  assert.equal(events(d.m,'takeoff').length,0);
  const dive=climbStart('yard','table');
  dive.play({act:'corner'});wait(dive,31);dive.play({act:'jump'});
  assert.equal(events(dive.m,'takeoff').length,1);
  const old=scene('yard','table');
  assert.ok(!freeClimb(old.m));
  assert.ok(!freeClimb(createMatch({...options,rules:38,traversal:freePolicy})));
  assert.ok(!freeClimb(createMatch({traversal:freePolicy})));
  assert.equal(climbOffer(old.m,old.a).progress,undefined);
});
test('CPU can select a shorter route and brace for an incoming hop',()=>{
  const s=climbStart('yard','tree');
  s.play({act:'corner'});wait(s,61);
  const cmd={guard:true};chooseClimb(s.m,s.a,s.b,0,cmd);
  assert.equal(cmd.act,'jump');
  assert.ok(jumps(s.m,s.a,cmd).length);
  const defense=contest(0,true).frames[50],brace={};
  chooseClimb(defense,defense.players[1],defense.players[0],.5,brace);
  assert.equal(brace.guard,true);
});
test('Camera obstruction cuts spare the support under a boot',()=>{
  const s=climbStart('yard','rail');
  s.play({act:'corner'});wait(s,40);
  const group=new Group(),rail=new Mesh(new BoxGeometry(1,1,1));
  const set={group,equipment:{models:{rail}}};
  const actors=[{bones:{leftFoot:new Group()}}];
  const clear=()=>clearSightlines(set,new Vector3(0,0,2),actors,s.m);
  clear();assert.ok(rail.visible);
  s.play({act:'action'});wait(s,38);
  clear();assert.ok(!rail.visible);
});
test('Gravity and angular recoil are bounded, reversible by seeking and sensitive to mass and material',()=>{
  assert.ok(fallTicks(1.92)>fallTicks(.679));
  assert.equal(clearance(1.92,fallTicks(1.92)+.1),0);
  const canvas=impactSurface('canvas'),yard=impactSurface('yardTurf');
  const q=recoil(5,84,4.6,canvas);
  assert.ok(q.roll>recoil(5,175,4.6,canvas).roll);
  assert.ok(q.height>recoil(5,84,4.6,yard).height);
  assert.deepEqual(q,recoil(5,84,4.6,canvas));
  for(let t=0;t<=60;t+=.5){
    const r=recoil(t,51,8,canvas);
    assert.ok(Object.values(r).every(Number.isFinite)&&r.height>=0&&r.height<=.13);
  }
  assert.ok(Object.values(recoil(54,65,5,canvas)).every(n=>n===0));
});
test('Fitted actors keep their feet over the platform and settle across both slots',async()=>{
  await preload(options.ids);
  for(const slot of [0,1]){
    const active=options.ids.map(fittedActor);
    for(const kind of ['yard','apron','brace','check','takeover','slam']){
      const {s,ticks}=freeTake(kind,slot);
      for(const tick of ticks){
        const m=s.frames[Math.ceil(tick)-1],before=JSON.stringify(m);
        poseCard(active,m,false,false);
        assert.equal(JSON.stringify(m),before);
        for(const f of m.players){
          const actor=active[f.slot];
          for(const key of ['head','pelvis','leftFoot','rightFoot','leftHand','rightHand']){
            const v=actor.bones[key].getWorldPosition(new Vector3());
            assert.ok(v.toArray().every(Number.isFinite));
            if(f.climb?.top && key.endsWith('Foot'))
              assert.ok(v.y-actor.root.position.y>riseAt(f)-.045,kind+' '+tick+' '+key);
          }
        }
      }
    }
  }
});

test('Contact feedback, replay lead and scheduled mute distinguish transfers from collisions',()=>{
  const starts=[],stops=[];
  const param={setValueAtTime(){},exponentialRampToValueAtTime(){},cancelScheduledValues(){}};
  const unit=()=>({frequency:param,gain:param,connect:n=>n,disconnect(){},start:t=>starts.push(t),stop:t=>stops.push(t)});
  const audio={currentTime:1,sampleRate:8000,createOscillator:unit,createGain:unit,createBiquadFilter:unit,
    createBufferSource:unit,createBuffer:(_,n)=>({getChannelData:()=>new Float32Array(n)})};
  const desk=new HighlightDesk();
  const s=tour(),flight=events(s.m,'transfer'),hit=events(s.m,'dive-hit')[0];
  assert.equal(impactPulse(flight[0]),null);
  assert.equal(soundEvents(audio,[flight[0]],3),false);
  assert.equal(soundEvents(audio,events(s.m,'land-support'),4),false);
  for(const e of s.m.events)desk.observe(e.t,[e]);
  assert.ok(desk.rows.some(r=>r.kind==='Flight' && r.tick===hit.t && r.start<flight.at(-1).t));
  for(const guard of [false,true]){
    const m=contest(0,guard).m,type=guard?'ledge-counter':'ledge-check';
    const event=events(m,type)[0],review=new HighlightDesk();
    review.observe(m.tick,m.events);
    assert.equal(review.rows[0].kind,guard?'Counter':'Break');
    assert.ok(impactPulse(event));
    const count=starts.length;
    assert.equal(soundEvents(audio,[event],guard?8:7),true);
    assert.ok(starts.length>count && starts.slice(count).every(n=>n>=7));
  }
  const count=stops.length;
  muteEffects(audio);
  assert.ok(stops.length>count);
});

test('Rendered falls inherit support height once at contact, including reduced motion and skipped frames',async()=>{
  await preload(options.ids);
  for(const slot of [0,1])for(const kind of ['takeover','check','brace']){
    const {s}=freeTake(kind,slot);
    const drops=events(s.m,'climb-fall'),t=drops[0].t;
    for(const reduced of [false,true])for(const gap of [1,3]){
      const actors=options.ids.map(fittedActor);
      const pelvis=i=>actors[i].bones.pelvis.getWorldPosition(new Vector3()).y;
      for(const m of s.frames.slice(t-8,t-1))poseCard(actors,m,false,reduced);
      const before=actors.map((_,i)=>pelvis(i));
      poseCard(actors,s.frames[t-2+gap],false,reduced);
      for(const {target} of drops){
        const dy=pelvis(target)-before[target];
        assert.ok(dy<.06 && dy>-.24,[kind,slot,reduced,gap,dy].join(' '));
      }
    }
  }
});

test('Checks clear both fitted bodies while the lead wrist reaches the defender',async()=>{
  await preload(options.ids);
  for(const slot of [0,1])for(const kind of ['takeover','brace','check']){
    const {s}=freeTake(kind,slot),t=events(s.m,'climb-fall')[0].t;
    const actors=options.ids.map(fittedActor);
    const point=(i,name)=>actors[i].bones[name].getWorldPosition(new Vector3());
    let wrist=Infinity;
    for(const m of s.frames.slice(t-9,t+9)){
      poseCard(actors,m,false,false);
      if(m.tick<t-1)continue;
      for(const [name,min] of [['head',.27],['pelvis',.40],['chest',.36]]){
        const gap=point(0,name).distanceTo(point(1,name));
        assert.ok(gap>min,[kind,slot,m.tick,name,gap].join(' '));
      }
      if(m.tick<=t)for(const name of ['leftHand','rightHand'])
        wrist=Math.min(wrist,point(slot,name).distanceTo(point(1-slot,'chest')));
    }
    assert.ok(wrist<.27,[kind,slot,wrist].join(' '));
  }
});
