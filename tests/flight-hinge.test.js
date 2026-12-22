// tests/flight-hinge.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Quaternion} from 'three';
import {preload,fittedActor} from '../tools/grip-continuity.mjs';
import {createMatch,step} from '../src/simulation.js';
import {poseCard} from '../src/ensemble.js';
import {stances} from '../src/sparring.js';
import {fighters} from '../src/league.js';
import {launches} from '../src/breakaway.js';
import {route} from '../tools/ringside-routes.mjs';

const position=bone=>bone.getWorldPosition(new Vector3());
const ids=['chad','dale'];
test('all six Fly directions fold both legs on the hinge and finish over planted boots',async()=>{
  const seen=new Set();
  for(const pair of [ids,['atlas','chelsea'],['chelsea','atlas']]){
    await preload(pair);
    const actors=pair.map(fittedActor);
    try{
      for(const [x,z] of [[0,-1],[0,1],[-1,0],[1,0],[1,-1],[-1,1]]){
        const m=createMatch({mode:'singles',ids:pair,seed:17}),[a,b]=m.players;
        a.x=-.69;b.x=.69;
        let name,contact=0,landing=false;
        for(let i=0;i<80;i++){
          step(m,[i===10?{act:'fly',x,z}:{},{}]);
          const before=JSON.stringify(m);
          poseCard(actors,m,true,pair[0]==='chelsea');
          assert.equal(JSON.stringify(m),before);
          if(i<10)continue;
          if(a.mode!=='attack')break;
          assert.ok(a.flight && launches[a.action]);
          name=a.action;
          seen.add(name);
          contact+=m.events.filter(e=>e.t===m.tick&&e.outcome&&e.move===name).length;
          for(const {leg,ankle} of actors[0].contacts){
            const {upper,lower,tip,first,second}=leg;
            const start=position(upper),joint=position(lower),end=position(tip);
            assert.ok(Math.abs(start.distanceTo(joint)-first)<1e-5,name);
            assert.ok(Math.abs(joint.distanceTo(end)-second)<1e-5,name);
            const delta=new Quaternion().copy(actors[0].rest.get(lower)).invert().multiply(lower.quaternion);
            assert.ok(Math.hypot(delta.y,delta.z)<.035,name+' off-axis knee rotation');
            assert.ok(tip.quaternion.angleTo(actors[0].rest.get(tip))<.26,name+' ankle twist');
            if(a.age===a.duration-1){
              assert.ok(Math.abs(end.y-ankle.y)<.065,name+' final boot '+end.y);
              landing=true;
            }
          }
        }
        assert.ok(landing && a.mode==='ready',name);
        assert.equal(contact,1,name);
      }
    }finally{actors.forEach(a=>a.release())}
  }
  assert.deepEqual(seen,new Set(Object.keys(launches)));
});

test('all motion identities have a distinct cycling stance that yields to guard and rope reach',async()=>{
  assert.deepEqual(new Set(Object.keys(stances)),new Set(Object.keys(fighters)));
  const profiles=new Set();
  for(const id of Object.keys(fighters)){
    const pair=[id,id==='dale'?'chad':'dale'];
    await preload(pair);
    const actors=pair.map(fittedActor),actor=actors[0];
    try{
      const m=createMatch({ids:pair}),[a,b]=m.players;
      a.x=-1.24;b.x=1.24;
      const motion=[];
      for(let i=0;i<64;i++){
        step(m,[{},{}]);
        if(i%4)continue;
        poseCard(actors,m);
        const s=actor.sparring;
        assert.ok(s,id);
        motion.push([s.rock,s.probe,s.weave].map(x=>Math.round(x*1000)));
      }
      assert.ok(new Set(motion.map(v=>v[0])).size>10,id);
      profiles.add(JSON.stringify(motion));
      step(m,[{},{}]);poseCard(actors,m,true,true);
      assert.equal(Math.abs(actor.sparring.rock)+Math.abs(actor.sparring.probe),0);
      step(m,[{guard:true},{}]);poseCard(actors,m);
      assert.equal(actor.sparring,null);
    }finally{actors.forEach(a=>a.release())}
  }
  assert.equal(profiles.size,Object.keys(fighters).length);
});

test('the leg drag keeps both hands close to the ankles through the pull',async()=>{
  for(const pair of [ids,['atlas','chelsea'],['chelsea','atlas']]){
    await preload(pair);
    const actors=pair.map(fittedActor);
    try{
      let count=0;
      route(null,'leg_drag',0,{ids:pair,observe(m,a){
        if(m.tick>66)return;
        poseCard(actors,m);
        if(a.action!=='leg_drag'||a.age<43||a.age>64)return;
        for(const [i,c] of actors[0].contacts.entries()){
          const gap=position(c.arm.tip).distanceTo(position(actors[1].contacts[1-i].leg.tip));
          assert.ok(gap<.095,pair+' '+a.age+' '+gap);
          const level=actors[0].root.getWorldQuaternion(new Quaternion()).multiply(c.footRest);
          assert.ok(c.leg.tip.getWorldQuaternion(new Quaternion()).angleTo(level)<.02,'drag boot rolls under load');
          count++;
        }
      }});
      assert.equal(count,44);
    }finally{actors.forEach(a=>a.release())}
  }
});
