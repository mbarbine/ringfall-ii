// tools/combat-route-probes.mjs
// Controlled rules-39 command traces. The fixtures set initial position and downed state.
// Never write an action, a combo, an outcome or an object into a running match.
import assert from 'node:assert/strict';
import {createMatch, step, enableOpenRulesExhibition, stepOpenRulesExhibition, canCover} from '../src/simulation.js';
import {localCombatCommand} from '../src/local-combat-context.js';
import {rushRoute} from '../src/breakneck.js';
import {groundStrikePolicy,groundStrikes} from '../src/ground-strikes.js';
import {legalLocalSenton,previewMatEntry} from '../src/mat-exchange.js';
import {venues} from '../src/league.js';
import {liftCounter} from '../src/signature-cue.js';
import {canSlip} from '../src/rope-exchange.js';
import {landingObstacle} from '../src/material-impact.js';
import {gripPolicy} from '../src/grip-policy.js';
import {equipment,heldPiece} from '../src/environment.js';
import {guidance} from '../src/controls.js';
import {portableStrikePolicy} from '../src/environment-moves.js';
import {objectContext} from '../src/object-context-calls.js';
import {callChoices} from '../src/call-pad.js';

function fixture(seat, id='chad', distance=1, venue='dome', open=false) {
  const ids=[id,'dale'];
  if(seat) ids.reverse();
  const m=createMatch({mode:'singles',venue,ids,seed:17,spacing:'footwork-v3',groundStrikes:groundStrikePolicy,directRoutes:'ring-v2',gripPolicy,portableStrikes:portableStrikePolicy});
  assert.equal(m.version,39);
  if(open) enableOpenRulesExhibition(m);
  const a=m.players[seat], b=m.players[1-seat];
  Object.assign(a,{x:0,z:0,angle:Math.PI/2});
  Object.assign(b,{x:distance,z:0,angle:-Math.PI/2});
  const gap=()=>Math.hypot(a.x-b.x,a.z-b.z);
  // A review observer receives an isolated snapshot. It cannot affect step,
  // advance the clock or turn a rendered pose into a match event.
  let frame;
  const trace=(observer,id)=>{frame=observer?.(id,seat,m.tick+1)};
  const tick=(command={},defense={})=>{
    const edge=localCombatCommand(m,a,b,{x:0,z:0,...command},venues[venue],rushRoute,canCover,legalLocalSenton);
    (open?stepOpenRulesExhibition:step)(m,{[seat]:edge,[1-seat]:defense});
    if(frame && frame(structuredClone(m))===false)frame=undefined;
  };
  const wait=n=>{for(let i=0;i<n;i++)tick()};
  const until=(ready,limit)=>{
    for(let i=0;i<limit&&!ready();i++) tick();
    assert.ok(ready(),'Timed out in '+a.mode+' / '+b.mode);
  };
  return {m,a,b,gap,tick,wait,until,trace};
}

function contact({m,a,b},id,since,hp) {
  const hits=m.events.filter(e=>e.t>=since && e.outcome && e.move===id);
  assert.equal(hits.length,1,id+' outcome count');
  const [event]=hits;
  assert.equal(event.outcome,'hit',id);
  assert.equal(event.attacker??event.slot,a.slot,id);
  assert.equal(event.defender??event.target,b.slot,id);
  assert.ok(b.hp<hp,id+' damage');
  return event.t;
}

// Directional throws and earned releases use distinct resolver paths.
const directions={
  last_ride_powerbomb:['chad',1,0], emerald_flowsion:['thomas',0,1],
  mountain_drop:['atlas',-1,0], michi_driver:['sonny',0,-1],
  package_piledriver:['wrecking_ball',0,-1], northern_lights_suplex:['vex',0,-1],
  death_sentence_driver:['vex',-1,0], brainbuster:['justin',1,0],
  falcon_arrow:['nova',-1,0], muscle_buster:['josh',1,0], chokeslam:['beer_bandit_ted',1,0]
};
const earned={
  thunder_powerbomb:['atlas',10],exploder_suplex:['vex',2],full_nelson_slam:['john',4],
  choke_powerbomb:['john',3],tombstone:['wrecking_ball',4],canadian_destroyer:['chelsea',6],
  steenalizer:['justin',7]
};
function staged(seat,record,defend,observe) {
  for(const [id,[fighter,x,z]] of Object.entries({...directions,...earned})){
    const combo=Object.hasOwn(earned,id);
    const f=fixture(seat,fighter,combo?4:1);
    const {a,b,m,tick,wait,gap,until}=f;
    if(combo){
      // Advance the fighter's power bank by ordinary misses, then earn PP.
      for(let i=2;i<x;i++){
        tick({act:'punch',guard:true});
        until(()=>a.mode==='ready',60);
      }
      for(let i=0;i<150&&gap()>.85;i++)tick({x:1});
      wait(10);
      for(let i=0;i<2;i++){tick({act:'punch',guard:true});wait(20)}
      assert.equal(a.chain,x);
      assert.equal(a.combo?.code,'PP');
    }
    tick({act:'grapple'});
    assert.equal(a.mode,'grip');
    assert.equal(b.mode,'held');
    if(combo)assert.equal(a.gripLink,'PP');
    wait(combo?29:24);
    const hp=b.hp;
    if(!defend)f.trace(observe,id);
    tick(combo?{act:'throw'}:{act:'throw',x,z});
    const start=m.tick;
    assert.equal(a.action,id);
    assert.equal(b.action,id);
    assert.equal(a.target,b.slot);
    assert.equal(b.target,a.slot);
    if(defend){
      wait(6);
      const open=liftCounter(m,b)==='open';
      assert.equal(open,b.duration>=55,id);
      tick({},{act:'grapple'});
      wait(115);
      assert.equal(a.mode,'ready',id);
      const replies=m.events.filter(e=>e.type==='reversal' && e.slot===b.slot && e.target===a.slot && e.t>start);
      assert.equal(replies.length,open?1:0,id);
      if(open){
        assert.equal(b.hp,hp,id);
        assert.equal(b.mode,'ready',id);
        assert.ok(!m.events.some(e=>e.move===id&&e.outcome==='hit'),id);
      }else contact(f,id,start,hp);
      record(id,'defense',open?'Grab during lift reversed':'No lift window. Late Grab did not interrupt',start+7);
      continue;
    }
    wait(120);
    const at=contact(f,id,start,hp);
    assert.equal(a.mode,'ready',id);
    const path=combo?(x-2)+' missed Guard + Punch, approach, two connected Guard + Punch, Grab, Throw':
      'Grab, Throw with (x,z) = ('+x+','+z+')';
    record(id,'action',fighter+' · '+path,at);
  }
  const rush=fixture(seat);
  rush.tick({act:'grapple'});rush.wait(24);rush.tick({act:'corner'});
  rush.until(()=>rush.b.mode==='cornered'&&rush.a.mode==='ready',110);
  const hp=rush.b.hp;
  if(!defend)rush.trace(observe,'corner_smash');
  rush.tick({act:'punch'});
  assert.equal(rush.a.action,'corner_smash');
  if(defend){
    rush.until(()=>canSlip(rush.a),100);
    rush.tick({},{act:'dodge'});
    const reply=rush.m.tick;
    rush.wait(100);
    assert.equal(rush.b.hp,hp);
    assert.equal(rush.a.mode,'ready');
    const result=rush.m.events.filter(e=>e.move==='corner_smash'&&e.outcome);
    assert.deepEqual(result.map(e=>e.outcome),['evade']);
    record('corner_smash','defense','Dodge during corner rush evaded',reply);
  }else{
    rush.wait(130);
    assert.equal(rush.a.mode,'ready');
    record('corner_smash','action','chad · Grab, Corner, Punch after the buckle impact',
      contact(rush,'corner_smash',rush.m.tick-130,hp));
  }

  if(defend){
    kickSequence(seat,record,'stomp_kick');
    kickSequence(seat,record,'mule_kick');
  }else kickSequence(seat,record,null,observe);
}

function kickSequence(seat,record,defenseTarget,observe){
  const kicks=fixture(seat,'wrecking_ball',1.15);
  for(const id of ['low_shin_kick','stomp_kick','mule_kick']){
    for(let i=0;i<60 && kicks.gap()>1.12;i++)kicks.tick({x:1});
    const hp=kicks.b.hp;
    if(id!=='low_shin_kick')kicks.trace(observe,id);
    kicks.tick({act:'kick',run:true});
    assert.equal(kicks.a.action,id);
    const start=kicks.m.tick;
    if(id===defenseTarget){
      for(let i=0;i<34;i++)kicks.tick({},{guard:true});
      assert.equal(kicks.a.mode,'ready');
      const result=kicks.m.events.filter(e=>e.t>=start&&e.move===id&&e.outcome);
      assert.deepEqual(result.map(e=>e.outcome),['block']);
      assert.equal(result[0].attacker,seat);
      assert.equal(result[0].defender,1-seat);
      record(id,'defense','Guard blocked with reduced damage',start+1,{damage:hp-kicks.b.hp});
      return;
    }
    kicks.wait(34);
    const at=contact(kicks,id,start,hp);
    assert.equal(kicks.a.mode,'ready');
    if(!defenseTarget&&id!=='low_shin_kick')record(id,'action','wrecking_ball · reclose between Run + Kick presses, beat '+(id==='stomp_kick'?2:3),at,{damage:hp-kicks.b.hp});
  }
}

function heldGear(seat,record,observe){
  for(const kind of ['chair','bin'])for(const [key,verb] of [['sweep','sweep'],['close','overhead'],['thrust','thrust'],['throw','hurl']]){
    const f=fixture(seat),{m,a,b,tick,wait}=f;
    const gear=m.objects.find(o=>o.kind===kind);
    Object.assign(a,{x:gear.x,z:gear.z-.5,outside:gear.outside,angle:0});
    Object.assign(b,{x:gear.x,z:gear.z+1,outside:gear.outside,angle:Math.PI});
    const choose=(id,guard=false)=>{
      const call=callChoices(m,a,b,{},guard).find(c=>c.id===id);
      assert.ok(call && call.enabled!==false,id);
      return call;
    };
    tick(choose('pickup:'+kind).command);
    wait(20);
    assert.equal(heldPiece(m,seat)?.kind,kind);
    const call=key==='thrust'?{name:objectContext(m,a,b).headbutt,command:{act:'headbutt'}}:
      choose('object:'+kind+':'+key,key==='close');
    if(key==='thrust')assert.equal(call.name,'Thrust');
    const id='env_'+kind+'_'+verb,hp=b.hp;
    f.trace(observe,id);
    tick(call.command);
    assert.equal(a.objectMove?.moveId,id);
    wait(100);
    const hits=m.events.filter(e=>e.type==='gear-hit'&&e.slot===seat);
    assert.equal(hits.length,1);
    assert.equal(hits[0].moveId??hits[0].move,id);
    assert.equal(hits[0].target,b.slot);
    assert.equal(hits[0].outcome,'hit');
    assert.ok(b.hp<hp);
    assert.equal(a.mode,'ready');
    record(id,'held','dome · Pick up '+kind+' → '+call.name,hits[0].t);
  }
}

function obstacles(seat,record,observe) {
  for(const kind of ['chair','bin','pallet','table','rail','steps','speakerLeft','speakerRight']){
    const venue=kind==='steps'?'dome':'yard';
    const base=kind.replace(/(Left|Right)$/,'');
    for(const soft of [false,true]){
      if(soft&&!['rail','steps','speaker'].includes(base))continue;
      const f=fixture(seat,'chad',1,venue);
      const {m,a,b,tick,wait}=f;
      const prop=kind==='table'?{...m.table,outside:venues[venue].ring}:m.objects.find(o=>o.kind===kind);
      const angle=soft?(kind==='steps'?Math.PI:0):
        kind==='speakerRight'?Math.PI/4:kind==='speakerLeft'?3*Math.PI/4:0;
      const distance=soft?equipment[kind].rz+1.15:1.7;
      for(const [body,d] of [[a,distance],[b,distance-1]]){
        Object.assign(body,{x:prop.x-d*Math.sin(angle),z:prop.z-d*Math.cos(angle),
          outside:prop.outside,angle:body===a?angle:angle+Math.PI});
      }
      const hp=b.hp;
      const id='env_'+base+(soft?'_slam':'_crash');
      f.trace(observe,id);
      if(soft){
        tick({act:'kick',x:1});
        assert.equal(a.action,'side_kick');
      }else{
        tick({act:'grapple'});wait(2);tick({act:'prop'});wait(28);
        assert.equal(a.mode,'carrier');
        tick({act:'punch'});
      }
      wait(150);
      const action=soft?'side_kick':'powerbomb';
      const actionTick=contact(f,action,1,hp);
      const events=m.events.filter(e=>e.moveId===id);
      assert.equal(events.length,1,kind+' '+id);
      const [e]=events;
      assert.equal(e.type,soft?'scenery-hit':'break');
      assert.equal(e.prop,kind);
      assert.equal(e.slot,seat);
      assert.equal(e.target,b.slot);
      assert.equal(a.mode,'ready');
      const lag=actionTick-e.t;
      assert.equal(lag,kind==='table'?14:0);
      const hit=m.events.find(x=>x.move===action && x.outcome==='hit');
      const material=soft?null:landingObstacle(m.events,hit)?.kind??'unmatched';
      if(!soft)assert.equal(material,base,id);
      const broken=kind==='table'?m.table.broken:m.objects.find(o=>o.kind===kind).brokenAt!=null;
      assert.equal(broken,!soft);
      record(id,'impact',venue+' · '+kind+' · '+(soft?'right + Kick → scenery-hit':'Grab, Lift, Punch → powerbomb → break'),e.t,{lag,material,action});
    }
  }
}

function matFixture(seat,open){
  const f=fixture(seat,'chad',1,'dome',open);
  Object.assign(f.a,{x:0,z:-1.35,angle:0,stamina:100});
  Object.assign(f.b,{mode:'down',age:30,duration:180,landed:true,x:0,z:.55,angle:0,stamina:90,hp:100});
  return f;
}

const leagueMat={
  ground:{x:1,z:0,way:'Right'},ground_punch:{x:0,z:0,way:'Neutral'},ground_head_bop:{x:0,z:-1,way:'Up'}
};
const matBanks=[
  ['elbow_drop','leg_drop','head_plunge','mount'],
  ['standing_stomp','knee_drop','seated_kick','rolling_elbow'],
  Object.keys(leagueMat)
];

function startMat(seat,open,index,id,observe){
  const f=matFixture(seat,open);
  const {a,b,m,tick}=f;
  if(leagueMat[id]){
    const {x,z,way}=leagueMat[id],cmd={act:'throw',x,z},hp=b.hp;
    Object.assign(a,{x:-.93,z:-.65,angle:Math.PI/2});
    assert.equal(previewMatEntry(m,a,b,cmd)?.id,id);
    f.trace(observe,id);
    tick(cmd);
    assert.deepEqual([a.action,b.action,a.mode,b.mode],[id,id,'mat','grounded']);
    return {...f,hp,path:'Singles · '+way+' + Throw · '+groundStrikes[id].label};
  }
  const tip=guidance(m,a,{}, {},b);
  assert.ok(tip.mat);
  const call=callChoices(m,a,b,tip,false,null,false,open)[index];
  assert.notEqual(call.enabled,false);
  const hp=b.hp;
  f.trace(observe,id);
  tick(call.command);
  assert.equal(a.action,id);
  assert.equal(b.action,id);
  return {...f,hp,path:(open?'Open Rules':'Singles')+' · '+call.name};
}

// Defended takes supplement the fitted viewer only. Never credit a block or
// roll as an extra hit, a new catalog route or an equivalent league ID.
export function probeMatDefenses(observe){
  const results=[];
  for(const seat of [0,1])for(const [bank,ids] of matBanks.entries()){
    const open=bank===1;
    for(const [i,id] of ids.entries())for(const outcome of ['block','evade']){
      const {a,b,m,wait,tick,hp,path}=startMat(seat,open,i,id,observe);
      // Leave all 15 travel ticks for the shortest legal roll.
      wait(leagueMat[id]?1:5);
      const guard=outcome==='block',inputTick=m.tick+1,blocks=b.blocks;
      const roll=callChoices(m,b,a,guidance(m,b,{}, {},a),false,null,false,open)
        .find(o=>o.name==='Roll away'&&o.enabled!==false);
      assert.ok(roll,id+' has an early escape');
      tick({},guard?{guard:true}:roll.command);
      for(let j=0;j<135 && a.mode==='mat';j++)tick({},guard?{guard:true}:{});
      assert.equal(a.mode,'ready',id);
      assert.notEqual(b.mode,'grounded',id);
      assert.equal(b.hp,hp,id);
      assert.equal(b.blocks,blocks+Number(guard),id);
      const events=m.events.filter(e=>e.mat && e.outcome);
      assert.equal(events.length,1,id);
      const [e]=events;
      assert.deepEqual([e.move,e.outcome,e.attacker??e.slot,e.defender??e.target],[id,outcome,seat,1-seat]);
      assert.ok(e.t>inputTick);
      assert.equal(e.impulse,guard?.36:0);
      results.push({id,type:'defended',seat,path:path+' · '+(guard?'Hold Guard':roll.name),
        tick:e.t,inputTick,outcome});
    }
  }
  return results;
}

function ground(seat,record,observe){
  for(const [bank,ids] of matBanks.entries()){
    const open=bank===1;
    for(const [i,id] of ids.entries()){
      const f=startMat(seat,open,i,id,observe);
      f.wait(140);
      assert.equal(f.a.mode,'ready',id);
      const t=contact(f,id,1,f.hp);
      if(leagueMat[id]){
        assert.equal(t,1+groundStrikes[id].contact);
        assert.equal(f.m.events.find(e=>e.t===t&&e.move===id)?.zone,groundStrikes[id].zone);
      }
      record(id,leagueMat[id]?'mat':'alternative',f.path,t);
    }
  }
  for(const [act,id] of [['punch','mat_right'],['headbutt','mat_headbutt'],['slam','mat_elbow']]){
    const f=matFixture(seat,true);
    f.tick({act:'punch',guard:true});f.wait(39);
    assert.equal(f.a.action,'mount');
    const hp=f.b.hp;
    const tip=guidance(f.m,f.a,{}, {},f.b);
    const call=callChoices(f.m,f.a,f.b,tip,false,null,false,true).find(c=>c.command.act===act);
    assert.ok(call && call.enabled!==false,id);
    f.trace(observe,id);
    f.tick(call.command);f.wait(44);f.tick({act:'dodge'});f.wait(45);
    assert.equal(f.a.mode,'ready');
    record(id,'alternative','Open Rules · Mount, '+call.name+' ('+act+'), Dodge to release',contact(f,id,41,hp));
  }
}

// An apron pull has its own hit and crosses surfaces. Standing Drag does neither.
function apron(seat,record,observe){
  const f=fixture(seat);
  const {m,a,b,tick,wait}=f, z=venues.dome.z;
  Object.assign(a,{x:0,z:z+.5,angle:Math.PI,outside:true});
  Object.assign(b,{x:0,z:z-.55,mode:'down',age:30,duration:180,landed:true,angle:0});
  const tip=guidance(m,a,{}, {},b);
  const call=callChoices(m,a,b,tip,false,null).find(c=>c.name==='Pull feet');
  assert.ok(call && call.enabled!==false);
  const hp=b.hp;
  f.trace(observe,'pull_out');
  tick(call.command);
  assert.deepEqual([a.action,b.action],['pull_out','pull_out']);
  wait(130);
  assert.ok(b.outside && a.mode==='ready' && b.mode==='ready');
  assert.ok(!m.events.some(e=>e.move==='leg_drag'||e.moveId==='leg_drag'));
  record('pull_out','apron','Ringside · Pull feet → apron pull-out',contact(f,'pull_out',1,hp));
}

// A context label, an event type and a move ID are separate observations.
function ambiguous(seat,record,observe){
  for(const [id,act,kind] of [['slam','slam','throw'],['leg_drag','drag','drag'],['clutch','dodge','pressure']]){
    const {a,b,m,tick,wait,trace}=fixture(seat);
    trace(observe,id);
    tick({act:'grapple'});wait(24);
    const hp=b.hp, x=b.x;
    tick({act});
    if(id==='clutch'){
      wait(28);tick({act:'action',guard:true});
      assert.equal(m.lock?.owner,seat);
      for(let i=0;i<160 && m.lock;i++)tick({},i%4?{}:{act:'grapple'});
      assert.ok(!m.lock && m.events.some(e=>e.type==='escape' && e.slot===b.slot));
    }else if(id==='leg_drag'){
      wait(25);
      assert.ok(b.x<x-.1 && b.mode==='held' && a.mode==='grip');
    }
    wait(155);
    assert.equal(a.mode,'ready',id);
    if(id==='leg_drag')assert.equal(b.hp,hp);
    const event=m.events.find(e=>e.type===kind&&e.slot===a.slot&&e.target===b.slot);
    assert.ok(event,id);
    assert.ok(!m.events.some(e=>e.move===id||e.moveId===id),id);
    const comparison=id==='slam'?event.move:'event:'+kind;
    if(id==='slam'){
      assert.equal(comparison,'dockyard_powerslam');
      assert.equal(contact({m,a,b},comparison,26,hp),event.t);
    }
    record(id,'other',id==='slam'?'Grab, Slam → '+event.move:
      id==='clutch'?'Grab, Dodge, Guard + Action → Riverbend clutch, opponent taps Grab to escape':
      'Grab, Drag → steer the tie until grip expires',event.t,{comparison});
  }
}

export function probeRoutes(observe) {
  const observations=[];
  for(const seat of [0,1]){
    const record=(id,type,path,tick,detail={})=>{
      assert.ok(Number.isInteger(tick)&&tick>0);
      observations.push({id,type,path,seat,tick,...detail});
    };
    staged(seat,record,false,observe);
    staged(seat,record,true);
    heldGear(seat,record,observe);
    obstacles(seat,record,observe);
    ground(seat,record,observe);
    ambiguous(seat,record,observe);
    apron(seat,record,observe);
  }
  for(const block of observations.filter(o=>o.type==='defense'&&o.damage!=null)){
    const hit=observations.find(o=>o.type==='action'&&o.id===block.id&&o.seat===block.seat);
    assert.ok(block.damage>0 && block.damage<hit.damage,block.id);
  }
  return observations;
}
