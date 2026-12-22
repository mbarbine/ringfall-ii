// tests/strike-delivery.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Vector3} from 'three';
import {preload,fittedActor} from '../tools/grip-continuity.mjs';
import {venues,moveAt} from '../src/league.js';
import {createMatch,step} from '../src/simulation.js';
import {localCombatCommand} from '../src/local-combat-context.js';
import {poseCard} from '../src/ensemble.js';
import {browDelivery,strideDrive} from '../src/strike-delivery.js';

const xyz=bone=>bone.getWorldPosition(new Vector3());
const rotation=bone=>bone.getWorldQuaternion(new Quaternion());
const angle=(a,b,c)=>b.clone().sub(a).angleTo(c.clone().sub(b));
const degrees=x=>x*180/Math.PI;
const pair=['chad','dale'];

test('forward speed paces a booked lunge without extending its reach',()=>{
  for(const kick of [true,false]){
    const f={age:5,stepIn:{travel:.39},attackEntry:{kind:'run',forward:.75}};
    const advance=strideDrive(f,10,kick);
    const retreat=strideDrive({...f,attackEntry:{kind:'run',forward:-.75}},10,kick);
    assert.ok(advance.forward>retreat.forward+.035 && advance.forward<.12);
    for(const change of [{age:0},{age:10},{stepIn:null},{stepIn:{travel:0}},
        {stepIn:{travel:.4,drive:{}}},{airFrom:{}},{flight:{}},{launch:{}}]){
      assert.equal(strideDrive({...f,...change},10,kick),null);
    }
  }
});

test('headbutt selection repeats on seek and yields to separate pursuit and flight',()=>{
  const a={mode:'attack',action:'headbutt',age:4,duration:25,actionInstance:1,chain:1,slot:0};
  const first=browDelivery(a,8,0);
  assert.notEqual(first.kind,browDelivery({...a,actionInstance:3},8,0).kind);
  assert.equal(browDelivery({...a,attackEntry:{kind:'run',forward:.7}},8,0).kind,'driving');
  assert.deepEqual(first,browDelivery(structuredClone(a),8,0));
  for(const age of [0,8,24])assert.ok(browDelivery({...a,age},8,0).weight<1e-8);
  for(const change of [{flight:{}},{mode:'stun'},{action:'jab'},{stepIn:{drive:{}}}])
    assert.equal(browDelivery({...a,...change},8,0),null);
});

async function take(ids,range,input,guard,inspect){
  await preload(ids);
  const actors=ids.map(fittedActor);
  const m=createMatch({ids,mode:'singles',venue:'dome',seed:17,directRoutes:'ring-v2',ringside:'ringside-v1'});
  const [a,b]=m.players;
  Object.assign(a,{x:-range/2,z:0,angle:Math.PI/2,stamina:100});
  Object.assign(b,{x:range/2,z:0,angle:-Math.PI/2});
  actors[0].qualification={};
  try{
    let name;
    for(let i=-12;i<62;i++){
      step(m,[localCombatCommand(m,a,b,i===0?{...input,pressId:1}:{},venues.dome),{guard}]);
      const before=JSON.stringify(m);
      poseCard(actors,m);
      assert.equal(JSON.stringify(m),before,'rendering must not write match state');
      if(i<0)continue;
      if(i===0)name=a.action;
      if(a.mode==='ready')break;
      assert.equal(a.mode,'attack');
      inspect(a,actors,Math.ceil(moveAt(name,m.version).anticipationDuration*60));
    }
    assert.equal(a.mode,'ready');
    const events=m.events.filter(e=>e.move===name && e.outcome);
    assert.deepEqual(events.map(e=>e.outcome),[range>2?'short':guard?'block':'hit'],name);
    return name;
  }finally{actors.forEach(a=>a.release())}
}

test('one headbutt input gives five contextual deliveries without changing resolution',async()=>{
  for(const [ids,range,kind] of [[pair,.64,'compact'],[pair,.92,'slipping'],[pair,1.14,'driving'],
      [['atlas','chelsea'],.92,'descending'],[['chelsea','atlas'],.92,'rising'],[pair,2.8,'compact']]){
    for(const guard of [false,true]){
      const seen=new Set();
      const name=await take(ids,range,{act:'headbutt'},guard,(a,[one,two],wind)=>{
        if(a.age>0)seen.add(one.qualification.browDelivery);
        if(a.age!==wind)return;
        for(const c of one.contacts){
          const ankle=xyz(c.leg.tip);
          const pitch=c.roll;
          // Account for the sole rolling over the forefoot on rising contacts.
          const floor=ankle.y-.17*Math.sin(pitch)-c.ankle.y*Math.cos(pitch);
          assert.ok(Math.abs(floor)<.006,kind+' unsupported boot '+floor);
          assert.ok(ankle.distanceTo(c.placed)<.006,kind+' boot left the step');
        }
        const gap=xyz(one.bones.head).distanceTo(xyz(two.bones.head));
        assert.ok(range>2?gap>1:guard?gap>.285:gap>.18&&gap<.255,kind+' gap '+gap);
      });
      assert.equal(name,'headbutt');
      assert.deepEqual([...seen],[kind]);
    }
  }
});

test('Rio Arc stays on the hip and knee plane through the photographed recovery',async()=>{
  for(const ids of [pair,['chelsea','atlas'],['atlas','chelsea']])for(const guard of [false,true]){
    let prev,checked=0;
    const name=await take(ids,1.38,{act:'kick',z:-1,x:0},guard,(a,[actor],wind)=>{
      const {leg}=actor.contacts.find(c=>c.side===actor.kickingSide);
      const hip=xyz(leg.upper),knee=xyz(leg.lower),boot=xyz(leg.tip);
      const down=new Vector3(0,-1,0).applyQuaternion(rotation(actor.pivot));
      const thigh=degrees(knee.clone().sub(hip).angleTo(down));
      const turn=rotation(leg.tip);
      const label=ids+' '+guard+' tick '+a.age;
      assert.ok(Math.abs(hip.distanceTo(knee)-leg.first)<1e-5 && Math.abs(knee.distanceTo(boot)-leg.second)<1e-5,label);
      assert.ok(thigh<140,label+' hip '+thigh);
      if(prev)assert.ok(degrees(prev.angleTo(turn))<42,label+' boot '+degrees(prev.angleTo(turn)));
      prev=turn;
      if(a.age>=wind+5 && a.age<=wind+14){
        assert.ok(degrees(angle(hip,knee,boot))<145,label+' compressed knee');
        checked++;
      }
    });
    assert.equal(name,'rio_roundhouse');
    assert.equal(checked,10);
  }
});

test('a chop, slap, hook or heavy punch cannot flip the hand around the forearm',async()=>{
  for(const [id,x,z,guard] of [['chop',1,0,true],['slap',-1,0,true],['right_hook',1,0,false],['heavy',1,1,false]]){
    for(const cover of [false,true]){
      let prev;
      const name=await take(pair,1,{act:'punch',x,z,guard},cover,(a,[actor])=>{
        const side=actor.strikeSide;
        const {arm}=actor.contacts.find(c=>c.side===side);
        const elbow=xyz(arm.lower),hand=xyz(arm.tip);
        const twist=rotation(arm.tip);
        assert.ok(Math.abs(hand.distanceTo(elbow)-arm.second)<1e-5);
        if(prev)assert.ok(degrees(prev.angleTo(twist))<65,id+' at '+a.age);
        prev=twist;
        if(!guard && a.age>=4 && a.age<=a.duration-7){
          const knuckle=xyz(actor.bones[side<0?'leftMiddle1':'rightMiddle1']);
          assert.ok(angle(elbow,hand,knuckle)<.301,id);
        }
      });
      assert.equal(name,id);
    }
  }
});
