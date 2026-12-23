// tests/turkey-dome.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {opening,pieces,route} from '../tools/ringside-routes.mjs';
import {dome,sequence,chairSequence} from '../tools/turkey-dome-sequence.mjs';
import {createMatch,step} from '../src/simulation.js';
import {heldPiece,loosePiece} from '../src/environment.js';
import {objectContext} from '../src/object-context-calls.js';
import {callChoices} from '../src/call-pad.js';
import {equipmentPolicy,equipped} from '../src/held-combat.js';
import {fighters,moves} from '../src/league.js';
import {bodyResponse} from '../src/active-body.js';
import {stances,sparring} from '../src/sparring.js';
import {recoilFromSeat,ringsideImpact} from '../src/front-row.js';
import {sampleObjectFrames} from '../src/object-combat.js';
import {packFrame,readFrame} from '../src/broadcast.js';

const ids=['thomas','beer_bandit_bill'];
function pickup(kind='chair',slot=0,mode='singles'){
  const m=createMatch({mode,venue:'turkey_dome',seed:17,ids,equipmentPolicy});
  const a=m.players[slot],b=m.players[1-slot],o=m.objects.find(o=>o.kind===kind);
  Object.assign(a,{x:o.x,z:o.z,outside:true});
  Object.assign(b,{x:o.x,z:o.z+1.07,outside:true});
  const play=(left={},right={})=>step(m,{[slot]:{...left,pressId:m.tick+1},[1-slot]:right});
  play({act:'prop'});
  for(let i=0;i<17;i++)play();
  assert.equal(heldPiece(m,slot)?.kind,kind);
  return {m,a,b,play};
}

for(const slot of [0,1]){
  for(const kind of ['chair','bin']){
    test(kind+' disallows unarmed routes and keeps the prop, seat '+slot,()=>{
      const {m,a,b,play}=pickup(kind,slot);
      const calls=objectContext(m,a,b).calls;
      assert.deepEqual(calls.map(c=>c.name),['Swing','Throw','Shove','Drop']);
      for(const act of ['grapple','slam','drag','fly','kung','smack','corner','jump','dodge','taunt']){
        for(const guard of [false,true]){
          play({act,guard,run:!guard});
          assert.equal(a.mode,'ready',act);
          assert.equal(a.inputReceipts.at(-1).reason,'hands-full',act);
          assert.equal(heldPiece(m,slot).uses,3-(kind==='bin'?1:0));
          assert.equal(b.mode,'ready');
          assert.ok(!a.pendingPresses.length);
        }
      }
      play({act:'action'});
      assert.equal(heldPiece(m,slot),undefined);
      play({act:'grapple'});
      assert.equal(a.mode,'grip');
    });
    test(kind+' only starts prop attacks, including near a prone rival, seat '+slot,()=>{
      for(const [act,guard,move] of [['punch',false,'sweep'],['punch',true,'overhead'],
        ['kick',false,'hurl'],['throw',false,'hurl'],['headbutt',false,'thrust']]){
        for(const down of [false,true]){
          const {a,b,play}=pickup(kind,slot);
          if(down)Object.assign(b,{mode:'down',duration:140,age:32,landed:true});
          play({act,guard});
          assert.equal(a.action,move==='hurl'?'prop_throw':'env_'+kind+'_'+move,act);
          assert.equal(a.mode,'attack');
          assert.ok(!a.matPlay && !a.groundPress);
        }
      }
    });
  }

  test('a rear approach previews and starts the seat from normal pickup, seat '+slot,()=>{
    const {m,a,b,play}=dome(ids,slot);
    Object.assign(a,{x:7,z:1.76,outside:true});
    Object.assign(b,{x:7,z:2.75,outside:true});
    for(let i=0;i<41;i++){
      const left=i===0?{act:'prop'}:i===21?{act:'headbutt'}:{};
      if(i>=17 && i<=20)Object.assign(left,{run:true,z:1});
      play(left,i>=20?{run:true,z:.32}:{});
      if(i===20)assert.equal(objectContext(m,a,b)?.headbutt,'Seat & break');
    }
    assert.equal(a.mode,'seating');
    assert.equal(b.mode,'seated');
  });

  test('unarmed presses around the pickup boundary never leak out of the queue, seat '+slot,()=>{
    for(const when of [13,14,15,16]){
      const {a,b,m,play}=dome(ids,slot);
      Object.assign(a,{x:7,z:1.76,outside:true});
      Object.assign(b,{x:7,z:2.75,outside:true});
      for(let i=0;i<40;i++)play(i===0?{act:'prop'}:i===when?{act:'grapple'}:{});
      assert.equal(heldPiece(m,slot)?.kind,'chair');
      assert.equal(a.mode,'ready');
      assert.ok(!a.pendingPresses.length);
      assert.ok(!m.events.some(e=>e.type==='grip'));
    }
  });

  test('rear seat, drive, one shatter, fall, recover and escape, seat '+slot,()=>{
    let before,after,atBreak;
    const m=chairSequence(slot,(m,c,a,b)=>{
      if(m.tick===36)before=m.objects;
      if(m.tick===37)after=m.objects;
      if(m.tick===19 || m.tick===20)assert.equal(a.inputReceipts.at(-1).reason,'hands-full');
      if(b.mode==='seated'){
        if(b.age===6)assert.equal(callChoices(m,b,a,{},false,null)[0].name,'Slip chair');
        assert.ok(m.objects.some(o=>o.seat?.rider===b.slot));
        assert.equal(heldPiece(m,slot),undefined);
        assert.notEqual(loosePiece(m,b)?.kind,'chair');
      }
      if(m.tick===105)atBreak=structuredClone(m);
    });
    assert.deepEqual(m.events.map(e=>e.type),['gear-reach','pickup','gear-swing','gear-hit','chair-seat','chair-press','gear-break']);
    assert.ok(m.events.find(e=>e.type==='gear-hit').rear);
    assert.equal(atBreak.players[1-slot].mode,'down');
    const chair=m.objects.find(o=>o.kind==='chair');
    assert.ok(chair.shattered && chair.uses===0 && chair.owner===null);
    assert.ok(m.players.every(f=>f.mode==='ready'));
    const sample=t=>sampleObjectFrames(before,after,t,.5).find(o=>o.kind==='chair');
    assert.equal(sample(36.99).owner,slot);
    assert.equal(sample(37).seat.rider,1-slot);
    const packet=readFrame(createMatch(atBreak.options),packFrame(atBreak));
    assert.equal(packet.objects.find(o=>o.kind==='chair').brokenAt,105);
    const escaped=chairSequence(slot,undefined,true);
    assert.ok(escaped.events.some(e=>e.type==='escape'));
    assert.ok(escaped.objects.find(o=>o.kind==='chair').uses>0);
    assert.ok(!escaped.events.some(e=>e.type==='gear-break'));
  });

  test('Turkey Dome, continuous native inputs and a late roll control, seat '+slot,()=>{
    const commands=[];
    const m=sequence(slot,(m,c,a,b)=>{
      commands.push(c);
      if(a.airFrom && a.age===4){
        // Prone rise attacks keep slots one and two; the roll stays on three.
        const roll=callChoices(m,b,a,{},false,null)[2];
        assert.ok(roll,'the prone roll control must remain in slot three');
        assert.equal(roll.name,'Roll clear');
        assert.equal(roll.command.act,'dodge');
      }
    });
    assert.equal(m.options.venue,'turkey_dome');
    const event=type=>m.events.find(e=>e.type===type);
    const timeline=['punch','grip','hoist','lift','break','throw','climb','takeoff','dive-roll','dive-miss'];
    const times=timeline.map(type=>event(type).t);
    assert.ok(times.every((t,i)=>!i||t>times[i-1]));
    assert.equal(moves[event('punch').move].category,'heavy');
    assert.equal(event('dive-miss').contact.surface,'floor');
    assert.ok(m.table.broken && m.players.every(f=>f.mode==='ready' && f.outside));
    const replay=createMatch(m.options);
    for(const c of commands)step(replay,c);
    assert.deepEqual(replay.events,m.events);
    assert.deepEqual(replay.players,m.players);
    for(const late of [25,99]){
      const failed=sequence(slot,undefined,late);
      assert.ok(failed.events.some(e=>e.type==='dive-hit'));
      assert.ok(!failed.events.some(e=>e.type==='dive-roll'));
    }
  });
}

test('rear bin drive and sweep have distinct reactions, front chair block never seats',()=>{
  for(const act of ['punch','headbutt']){
    const {m,b,play}=pickup('bin');
    for(let i=0;i<40;i++){
      play(i===0?{act}:{},i>=6?{run:true,z:.32}:{});
      if(m.events.some(e=>e.type==='gear-hit'))break;
    }
    assert.equal(b.reaction?.rearGear,act==='punch'?'spin':'drive');
  }
  const {m,play}=pickup();
  for(let i=0;i<55;i++)play(i===0?{act:'headbutt'}:{},{guard:true});
  assert.ok(m.events.some(e=>e.type==='block'));
  assert.ok(!m.events.some(e=>e.type==='chair-seat'));
});

test('preserve older cards, admit room commands through the same policy',()=>{
  assert.equal(equipped(createMatch({venue:'turkey_dome',ids})),false);
  const {a,play}=pickup('chair',0,'online');
  play({act:'grapple'});
  assert.equal(a.inputReceipts.at(-1).reason,'hands-full');
});

test('all roster stances move at distinct rhythms, with a stable reduced setting',()=>{
  const rates=new Set();
  for(const id of Object.keys(fighters)){
    const f={id,slot:0,x:0,z:0,age:60,mode:'ready'},p={...f,x:3};
    rates.add(stances[id][5]);
    function pose(t,reduced=false){
      const actor={rules:39,reducedMotion:reduced,bones:{},motion:{lead:1,travel:0,width:0,stagger:0},
        pivot:{position:{x:0,y:0,z:0}}};
      const stance=sparring(actor,f,p,t,3);
      assert.ok(Number.isFinite(actor.motion.width+actor.motion.stagger));
      return stance;
    }
    assert.notDeepEqual(pose(20),pose(46));
    for(const t of [20,46]){
      const {rock,weave,probe}=pose(t,true);
      assert.ok(rock===0 && weave===0 && probe===0);
    }
  }
  assert.equal(rates.size,Object.keys(fighters).length);
});

test('active motors are mass sensitive, bounded, seekable and settle',()=>{
  const light=bodyResponse(8,78,1,false,true),heavy=bodyResponse(8,165,1,false,true);
  assert.ok(light.chest>heavy.chest);
  for(let i=0;i<=60;i+=.5){
    const r=bodyResponse(i,76,1.4,true,true);
    assert.ok(r.h>=0 && r.h<.14 && Math.abs(r.chest)<=.29 && Math.abs(r.head)<=.21);
  }
  assert.deepEqual(bodyResponse(8,78,1,false,true),light);
  assert.ok(Math.abs(bodyResponse(60,78,1,true,true).chest)<.008);
});

test('only nearby spectators step back and return after the ringside miss',()=>{
  const m=sequence(0);
  m.tick=m.events.at(-1).t+21;
  const hit=ringsideImpact(m);
  assert.ok(recoilFromSeat({x:11.27,z:0},hit,m.tick)>.4);
  assert.equal(recoilFromSeat({x:-11.27,z:0},hit,m.tick),0);
  assert.equal(recoilFromSeat({x:11.27,z:0},hit,m.tick+150),0);
});

test('all nine portable objects enforce exclusive attacks in either seat',()=>{
  for(const seat of [0,1])for(const kind of pieces){
    const policy={options:{equipmentPolicy}};
    const {m,a,b,prop}=opening(kind,'sweep',seat,policy);
    const tick=act=>step(m,{[seat]:{act,pressId:m.tick+1},[1-seat]:{}});
    tick('prop');
    for(let i=0;i<20;i++)tick();
    assert.equal(prop().owner,seat,kind);
    assert.deepEqual(callChoices(m,a,b,{},false,prop()).map(c=>c.name),['Swing','Throw','Shove','Drop']);
    for(const act of ['grapple','slam','drag','jump']){
      tick(act);
      assert.equal(a.inputReceipts.at(-1).reason,'hands-full',kind);
      assert.equal(prop().owner,seat);
      assert.equal(a.mode,'ready');
    }
    for(const verb of ['sweep','overhead','thrust','hurl']){
      const run=route(kind,verb,seat,policy);
      assert.equal(run.events.length,1,kind+' '+verb);
      assert.ok(run.b.hp<100,kind+' '+verb);
    }
  }
});

test('a shove across the apron is hidden and cannot become an unarmed strike',()=>{
  const {m,a,b,play}=pickup();
  Object.assign(b,{outside:false,x:5.1});
  const guide=objectContext(m,a,b);
  assert.equal(guide.headbutt,null);
  assert.deepEqual(guide.calls.map(c=>c.name),['Swing','Throw','Drop']);
  play({act:'headbutt'});
  assert.equal(a.mode,'ready');
  assert.equal(heldPiece(m,a.slot)?.uses,3);
});

for(const slot of [0,1])for(const attack of ['punch','kick']){
  test('chair escape acknowledges a simultaneous '+attack+', seat '+slot,()=>{
    let observed=0;
    const m=chairSequence(slot,(m,commands,a,b)=>{
      if(commands[b.slot].act!=='dodge')return;
      observed++;
      const owner=commands[a.slot],rider=commands[b.slot];
      assert.equal(owner.act,attack);
      assert.ok(owner.pressId!=null && rider.pressId!=null);
      const terminal=f=>f.inputReceipts.filter(r=>r.pressId===commands[f.slot].pressId &&
        ['started','rejected','canceled','expired'].includes(r.status));
      assert.deepEqual(terminal(a).map(r=>[r.act,r.status,r.reason]),[[attack,'rejected','busy']]);
      assert.deepEqual(terminal(b).map(r=>[r.act,r.status,r.reason]),[['dodge','started','escape']]);
      assert.equal(a.mode,'stun');
      assert.equal(b.mode,'ready');
      assert.equal(m.objects.find(o=>o.kind==='chair').seat,null);
    },true,attack);
    assert.equal(observed,1);
    assert.equal(m.events.filter(e=>e.type==='escape').length,1);
    assert.ok(!m.events.some(e=>e.type==='gear-break'));
    assert.ok(m.objects.find(o=>o.kind==='chair').uses>0);
  });
}
