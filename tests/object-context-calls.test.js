// tests/object-context-calls.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,step} from '../src/simulation.js';
import {objectContext,objectLiftPriority} from '../src/object-context-calls.js';
import {heldPiece,updatePiece} from '../src/environment.js';
import {moves,venues,balance} from '../src/league.js';
import {envSwingMove,portableStrikePolicy} from '../src/environment-moves.js';
import {landings,landingPath,selectLanding,releaseTick} from '../src/carry.js';
import {previewContextTarget} from '../src/context-target.js';
import {contextualChoice} from '../src/context-command.js';

function fixture({venue='yard',kind='chair',seat=0,held=true,portableStrikes}={}){
  const m=createMatch({rules:39,mode:'singles',venue,ids:['chad','dale'],seed:921,closeStart:true,portableStrikes});
  const f=m.players[seat],p=m.players[1-seat],outside=venues[venue].ring;
  const x=outside?venues[venue].x+1.1:0;
  Object.assign(f,{x,z:0,angle:0,mode:'ready',stamina:100,outside});
  Object.assign(p,{x,z:1.45,angle:Math.PI,mode:'ready',stamina:100,hp:100,poise:100,outside});
  m.table.broken=true;m.objects=m.objects.filter(o=>o.kind===kind);
  updatePiece(m,kind,{x:x+.6,z:0,outside,owner:held?seat:null});
  let press=0;
  const play=(command={},defense={})=>step(m,{[seat]:command.act?{...command,pressId:++press}:command,[1-seat]:defense});
  const choice=id=>objectContext(m,f,p)?.calls?.find(c=>c.id.endsWith(':'+id));
  return {m,f,p,play,choice,seat,kind};
}
function until(play,predicate,limit=240){for(let i=0;i<limit&&!predicate();i++)play();assert.ok(predicate(),'Native action did not settle');}
function idleStamina(m,seat,guard=false){
  const idle=structuredClone(m);step(idle,{[seat]:{guard},[1-seat]:{}});return idle.players[seat].stamina;
}

test('pickup discovery follows actual object ownership, surface and reach across every venue and seat',()=>{
  for(const venue of Object.keys(venues))for(const seat of [0,1])for(const kind of ['chair','bin']){
    const {m,f,p,play}=fixture({venue,seat,kind,held:false});
    const before=JSON.stringify(m),call=objectContext(m,f,p).calls[0];
    assert.equal(call.id,'pickup:'+kind);assert.equal(JSON.stringify(m),before);
    play(call.command);assert.equal(f.mode,'pickup');assert.equal(heldPiece(m,seat),undefined);
    assert.deepEqual(objectContext(m,f,p).calls,[]);
    until(play,()=>heldPiece(m,seat)?.kind===kind);
    assert.equal(m.events.filter(e=>e.type==='pickup').length,1);
    until(play,()=>f.mode==='ready');assert.equal(objectContext(m,f,p).calls.length,4);
  }
});

for(const seat of [0,1])for(const kind of ['chair','bin']){
  test(kind+' shortcuts deliver both real swing styles, one cost and one hit in seat '+seat,()=>{
    for(const guarded of [false,true]){
      const {m,f,p,play,choice}=fixture({seat,kind});
      const move=envSwingMove(kind,guarded),call=choice(guarded?'close':'sweep'),before=idleStamina(m,seat,guarded);
      assert.equal(call.name.toLowerCase(),kind+(guarded?' overhead':' sweep'));
      assert.equal(call.hint,moves[move].displayName);
      assert.equal(objectContext(m,f,p,guarded).punch,call.name);
      assert.equal(call.enabled,true);play(call.command);
      assert.equal(f.action,move);assert.equal(f.stamina,before-moves[move].staminaCost);
      assert.deepEqual(objectContext(m,f,p).calls,[]);
      until(play,()=>f.mode==='ready');
      assert.equal(m.events.filter(e=>e.type==='gear-hit').length,1);
      assert.ok(p.hp<100);assert.equal(m.objects[0].uses,kind==='chair'?2:1);
      assert.equal(f.inputReceipts.filter(e=>e.status==='started'&&e.move===move).length,1);
    }
  });
  test(kind+' throw respects native cost, delayed release, committed flight and one contact in seat '+seat,()=>{
    const {m,f,p,play,choice}=fixture({seat,kind});p.z=3.2;
    const call=choice('throw'),uses=m.objects[0].uses;
    f.stamina=moves.prop_throw.staminaCost;
    const before=idleStamina(m,seat);
    assert.equal(choice('throw').enabled,true);play(call.command);
    assert.equal(f.action,'prop_throw');assert.equal(f.stamina,before-moves.prop_throw.staminaCost);
    assert.equal(heldPiece(m,seat)?.kind,kind);
    until(play,()=>!!m.objects[0].flight);
    assert.equal(heldPiece(m,seat),undefined);assert.equal(m.objects[0].uses,uses-1);
    until(play,()=>f.mode==='ready'&&!m.objects[0].flight);
    assert.equal(m.events.filter(e=>e.type==='gear-throw').length,1);
    assert.equal(m.events.filter(e=>e.type==='gear-hit').length,1);assert.ok(p.hp<100);
  });
}

test('low stamina disables actual paid moves while drop and guarded placement remain free',()=>{
  for(const kind of ['chair','bin'])for(const guard of [false,true]){
    const {m,f,p,play}=fixture({kind});f.stamina=0;
    const context=objectContext(m,f,p,guard);
    assert.ok(context.calls.slice(0,3).every(c=>c.enabled===false&&c.reason));
    const release=context.calls[3];assert.equal(release.command.guard,guard);
    const uses=m.objects[0].uses;play(release.command);
    assert.equal(heldPiece(m,f.slot),undefined);assert.equal(m.objects[0].braced,guard);
    assert.equal(m.objects[0].uses,uses);
    assert.equal(m.events.filter(e=>e.type===(guard?'gear-set':'gear-drop')).length,1);
    assert.equal(m.events.filter(e=>e.type==='gear-hit').length,0);
  }
});

test('a downed opponent retains Gear priority even when too tired to lift',()=>{
  for(const stamina of [0,11,12,100]){
    const {m,f,p,play}=fixture({held:false});
    Object.assign(p,{mode:'down',landed:true,age:30,duration:200,z:1.2});f.stamina=stamina;
    assert.equal(objectLiftPriority(m,f,p),true);
    assert.equal(objectContext(m,f,p).calls,null);
    play({act:'prop'});
    assert.equal(heldPiece(m,f.slot),undefined);assert.equal(m.objects[0].pickup??null,null);
    assert.equal(f.mode,stamina>=12?'carrier':'ready');
  }
});

test('busy, claimed, flying, broken, remote and stopped contexts never advertise a pickup',()=>{
  for(const changes of [{owner:1},{pickup:{slot:1,t:0,at:15}},{flight:{}},{brokenAt:0},{outside:true},{x:1.25,z:0}]){
    const {m,f,p}=fixture({held:false});Object.assign(m.objects[0],changes);
    assert.equal(objectContext(m,f,p),null,JSON.stringify(changes));
  }
  for(const changes of [{result:{}},{pin:{}},{lock:{}},{standCount:{}},{intermission:{}},{phase:'finished'},{version:38}]){
    const {m,f,p}=fixture();Object.assign(m,changes);assert.equal(objectContext(m,f,p),null);
  }
});

function carry(seat){
  const {m,f,p,play}=fixture({seat,held:false});m.objects=[];
  Object.assign(p,{mode:'down',landed:true,age:30,duration:200,z:1.2});
  play({act:'prop'});assert.equal(f.mode,'carrier');return {m,f,p,play};
}
test('all eight carry choices select their native release and land once in both seats',()=>{
  for(const seat of [0,1])for(const [i,lane] of landings.entries()){
    const {m,f,p,play}=carry(seat);
    const call=objectContext(m,f,p,i>=4).calls.find(c=>c.id==='carry:'+lane.id);
    assert.ok(call, lane.id);play(call.command);assert.equal(f.rack.id,lane.id);
    until(play,()=>f.mode==='throw');assert.equal(f.action,lane.id);
    until(play,()=>p.mode==='down');
    assert.equal(m.events.filter(e=>e.carry&&e.move===lane.id&&e.outcome==='hit').length,1);
    assert.ok(p.hp<100);assert.equal(f.inputReceipts.filter(e=>e.status==='started'&&e.move===lane.id).length,1);
  }
});
test('a queued carry still exposes Cancel at the last native release tick',()=>{
  for(const seat of [0,1]){
    const {m,f,p,play}=carry(seat);play(objectContext(m,f,p).calls[0].command);
    until(play,()=>f.age===releaseTick-1);
    const cancel=objectContext(m,f,p).calls.find(c=>c.id==='carry:cancel');assert.ok(cancel);
    play(cancel.command);assert.equal(f.mode,'carrier');assert.equal(f.rack.id,undefined);
    assert.equal(m.events.filter(e=>e.type==='lift').length,0);
  }
});

for(const seat of [0,1])for(const lane of ['jackhammer','powerbomb','gorilla_press_slam']){
  test(lane+' Aim follows native rope spill and object contact on seat '+seat,()=>{
    const {m,f,p,play}=fixture({seat,venue:'dome',held:false}),v=venues.dome;
    Object.assign(f,{x:v.x-.4,z:0,angle:Math.PI/2,outside:false});
    Object.assign(p,{x:v.x-.3,z:0,angle:-Math.PI/2,mode:'down',landed:true,age:30,duration:500,outside:false});
    play({act:'prop'});assert.equal(f.mode,'carrier');
    const guard=lane!=='powerbomb';
    const initial=objectContext(m,f,p,guard).calls.find(c=>c.id==='carry:'+lane);
    const path=landingPath({...f,rack:selectLanding(f,initial.command)});
    assert.ok(path.x>v.x,'The proposed lane crosses the rope plane');
    updatePiece(m,'chair',{x:path.x,z:path.z,outside:true,owner:null});
    const call=objectContext(m,f,p,guard).calls.find(c=>c.id==='carry:'+lane);
    const spills=lane!=='jackhammer';
    assert.ok(call.hint.includes('Aim: '+(spills?'Folding chair':'floor')));
    play(call.command);
    until(play,()=>p.mode==='down');
    assert.equal(p.outside,spills,'Only native spill lanes reach the ringside prop');
    assert.equal(m.events.filter(e=>e.carry&&e.move===lane&&e.outcome==='hit').length,1);
    assert.equal(m.events.filter(e=>e.type==='break'&&e.prop==='chair').length,spills?1:0);
  });
}

test('guarded primary Kick accounts for Guard drain independently of the unguarded throw shortcut',()=>{
  for(const seat of [0,1])for(const kind of ['chair','bin']){
    const {m,f,p,play}=fixture({seat,kind});
    const cost=moves.prop_throw.staminaCost,drain=balance.block.holdDrainPerSecond/60;
    f.stamina=cost;
    const guide=objectContext(m,f,p,true);
    assert.equal(guide.kick,'Throw · tired');
    assert.equal(guide.calls[2].enabled,true,'The row explicitly releases Guard for its throw');
    const primary=structuredClone(m),shortcut=structuredClone(m);
    step(primary,{[seat]:{act:'kick',guard:true,pressId:1},[1-seat]:{}});
    assert.notEqual(primary.players[seat].action,'prop_throw','Guard drain prevents the primary throw at this reserve');
    step(shortcut,{[seat]:{...guide.calls[2].command,pressId:1},[1-seat]:{}});
    assert.equal(shortcut.players[seat].action,'prop_throw');
    f.stamina=cost+drain;
    assert.equal(objectContext(m,f,p,true).kick,'Throw '+kind);
    play({act:'kick',guard:true});
    assert.equal(f.action,'prop_throw','The primary caption becomes available at the exact native Guard reserve');
  }
});

test('primary Lift captions use the same next-tick reserve as the actual Action admission',()=>{
  for(const seat of [0,1])for(const [stamina,guard,starts] of [[11.9,false,true],[12,true,false],[12.04,true,true],[0,false,false]]){
    const {m,f,p,play}=fixture({seat,held:false});
    m.options.format='brawl';
    Object.assign(p,{mode:'down',landed:true,age:30,duration:200,z:1.2});
    f.stamina=stamina;
    const guide=objectContext(m,f,p,guard);
    assert.equal(guide.calls,null);
    assert.equal(guide.primary,starts?'Lift':'Lift · tired');
    play({act:'action',guard});
    assert.equal(f.mode,starts?'carrier':'ready');
    assert.equal(heldPiece(m,seat),undefined);
    assert.equal(m.events.filter(e=>e.type==='hoist').length,starts?1:0);
  }
});

test('directional primary pickup and Lift captions follow their own target while neutral shortcuts retain theirs',()=>{
  for(const seat of [0,1])for(const lift of [false,true]){
    const m=createMatch({rules:39,mode:'royale',venue:'dome',ids:['chad','dale','mondo','sonny'],seed:921});
    const f=m.players[seat],p=m.players[1-seat],directed=m.players[2],fourth=m.players[3],base=venues.dome.x+1.8;
    Object.assign(f,{x:base,z:0,angle:0,stamina:100,outside:true,intentTarget:p.slot});
    Object.assign(p,{x:base,z:lift?2:1.2,mode:lift?'ready':'down',landed:true,age:30,duration:500,outside:true});
    Object.assign(directed,{x:base-1.2,z:0,mode:lift?'down':'ready',landed:true,age:30,duration:500,outside:true});
    Object.assign(fourth,{x:base,z:-4,outside:true});
    m.table.broken=true;
    updatePiece(m,'chair',{x:base+.3,z:.55,outside:true,owner:null});
    const aim={x:-1,z:0,guard:false,run:false};
    assert.equal(previewContextTarget(m,f),p);
    const target=previewContextTarget(m,f,aim);assert.equal(target,directed);
    const guide=objectContext(m,f,target,false,aim);
    const native=contextualChoice(m,f,target,{...aim,act:'action'});
    const caption=guide.primary&&native.word==='Pick up'?guide.primary:native.word;
    assert.equal(caption,lift?'Lift':'Pick up');
    if(lift)assert.equal(guide.calls[0].id,'pickup:chair','The neutral row still has its own standing target');
    else assert.equal(guide.calls,null,'The neutral row still defers to its downed target');
    step(m,{0:{},1:{},2:{},3:{},[seat]:{...aim,act:'action',pressId:1}});
    assert.equal(f.mode,lift?'carrier':'pickup');
    assert.equal(m.events.filter(e=>e.type===(lift?'hoist':'gear-reach')).length,1);
    if(lift)assert.equal(f.target,directed.slot);
    else assert.equal(m.objects.find(o=>o.kind==='chair').pickup.slot,seat);
  }
});

test('running primary throws include movement drain while the neutral shortcut stays available',()=>{
  for(const seat of [0,1])for(const kind of ['chair','bin'])for(const starts of [false,true]){
    const {m,f,p,play}=fixture({seat,kind});p.z=3.2;
    const cost=moves.prop_throw.staminaCost,aim={x:1,z:0,run:true,guard:false};
    f.stamina=cost+(starts?3/60:0);
    const guide=objectContext(m,f,p,false,aim);
    assert.equal(guide.kick,starts?'Throw '+kind:'Throw · tired');
    assert.equal(guide.calls[2].enabled,true,'The shortcut explicitly stops running before its admission');
    play({...aim,act:'kick'});
    assert.equal(f.action==='prop_throw',starts);
    if(starts)assert.equal(f.stamina,0);
  }
});

for(const kind of ['chair','bin']){
  const options={kind,portableStrikes:portableStrikePolicy};
  const move='env_'+kind+'_thrust';
  test(kind+' thrust preserves unmarked cards and refuses unavailable contexts without spending a use',()=>{
    for(const reason of ['hands-full','surface','stamina']){
      const {m,f,p,play}=fixture(reason==='hands-full'?{kind}:options);
      if(reason==='surface')p.outside=!f.outside;
      if(reason==='stamina')f.stamina=0;
      assert.equal(objectContext(m,f,p).headbutt,reason==='stamina'?'Thrust · tired':undefined);
      const uses=heldPiece(m,0).uses;
      play({act:'headbutt'});
      assert.equal(f.inputReceipts.at(-1).status,'rejected');
      assert.equal(f.inputReceipts.at(-1).reason,reason);
      assert.equal(f.mode,'ready');assert.equal(heldPiece(m,0).uses,uses);
      assert.equal(m.events.some(e=>e.type==='gear-swing'),false);
    }
    for(const mode of ['singles','training','royale']){
      const card=createMatch({...options,mode}).options;
      assert.equal(card.portableStrikes,mode==='royale'?undefined:portableStrikePolicy);
      assert.equal(createMatch(JSON.parse(JSON.stringify(card))).options.portableStrikes,card.portableStrikes);
    }
  });

  test(kind+' thrust pays once, commits to the starting distance and cannot claim a short hit',()=>{
    for(const z of [.9,1.45,1.79]){
      const {m,f,p,play}=fixture(options);
      p.z=z;
      const uses=heldPiece(m,0).uses,before=idleStamina(m,0);
      assert.equal(objectContext(m,f,p).headbutt,'Thrust');
      play({act:'headbutt'});
      assert.equal(f.action,move);
      assert.equal(f.objectMove.range,z);
      assert.equal(f.stamina,before-moves[move].staminaCost);
      const replay=structuredClone(m);
      until(play,()=>f.mode==='ready');
      while(replay.tick<m.tick)step(replay,{0:{},1:{}});
      assert.deepEqual(replay,m);
      const events=m.events.filter(e=>e.move===move);
      assert.equal(events.length,1);
      const hit=z<1.5;
      assert.equal(events[0].outcome,hit?'hit':'short');
      assert.equal(events[0].loss>0,hit);
      assert.equal(p.hp<100,hit);
      assert.equal(heldPiece(m,0).uses,uses-Number(hit));
      assert.equal(f.inputReceipts.filter(e=>e.status==='started'&&e.move===move).length,1);
    }
  });
}
