// tests/ringside-routes.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createMatch,payableSlam} from '../src/simulation.js';
import {gripSlamOption} from '../src/grip-movement-polish.js';
import {moves} from '../src/league.js';
import {landingObstacle} from '../src/material-impact.js';
import {sections,ringsidePolicy,gearFamily} from '../src/ringside-kit.js';
import {equipment} from '../src/environment.js';
import {sectionMesh} from '../src/section-mesh.js';
import {route,routes,pieces,surfaces,ledger,resolution} from '../tools/ringside-routes.mjs';

const read=file=>readFileSync(new URL('../docs/research/combat-atlas/'+file,import.meta.url),'utf8');
test('the new card proves all 61 historical gaps and rechecks all 76 environment IDs in both slots',()=>{
  const csv=ledger();
  assert.equal(csv,read('ringside-routes.csv'));
  const ids=new Set(csv.trim().split('\n').slice(1).map(row=>row.split(',')[0]));
  assert.equal(ids.size,79);
  assert.deepEqual(ids,new Set(['slam','leg_drag','clutch',...Object.keys(moves).filter(id=>id.startsWith('env_'))]));
  const gaps=read('route-audit.csv').split('\n').filter(line=>
    /,"(no-selector|no-held-fixture|no-impact-fixture|impact-unobserved|different-event)",/.test(line));
  assert.equal(gaps.length,61);
  for(const gap of gaps)assert.ok(ids.has(gap.split('"')[1]),gap);
});

test('old cards, rooms using default options, lessons and fixed fixtures keep their manifests',()=>{
  for(const mode of ['singles','training','royale','tag']){
    const old=createMatch({mode,venue:'yard'});
    const current=createMatch({mode,venue:'yard',ringside:ringsidePolicy});
    assert.equal(old.options.ringside,undefined);
    assert.deepEqual(current.objects.slice(0,old.objects.length),old.objects);
    assert.equal(current.objects.length-old.objects.length,mode==='singles'?7:0);
    assert.deepEqual(createMatch(JSON.parse(JSON.stringify(current.options))).objects,current.objects);
  }
  for(const spec of Object.values(sections)){
    const mesh=sectionMesh(spec),box=mesh.userData.supportBounds;
    assert.ok(box.min.y>=-.001 && Math.abs(box.max.y-spec.height)<.012,spec.name);
    assert.ok(box.min.z<=-spec.rz && spec.profile.grip<spec.height);
    mesh.geometry.dispose();mesh.material.dispose();
  }
});

test('every pickup commits one attack, guards mitigate, and a directed throw cannot home back to the target',()=>{
  for(const [kind,verb] of routes.filter(([kind,verb])=>pieces.includes(kind)&&['sweep','overhead','hurl','thrust'].includes(verb))){
    const clean=route(kind,verb);
    const block=route(kind,verb,1,{defense:()=>({guard:true})});
    for(const r of [clean,block]){
      assert.equal(r.m.events.filter(e=>e.type==='pickup').length,1,r.id);
      assert.equal(r.events.length,1,r.id);
      assert.equal(r.events[0].outcome,r===clean?'hit':'block',r.id);
      assert.equal(r.a.mode,'ready');
    }
    assert.ok(block.hp-block.b.hp<clean.hp-clean.b.hp,clean.id);
    if(sections[kind] && verb!=='hurl'){
      const short=route(kind,verb,0,{spacing:1.85});
      assert.ok(short.m.events.some(e=>e.type==='gear-swing'),short.id);
      assert.equal(short.b.hp,short.hp,short.id);
      assert.equal(resolution(short).length,0,short.id);
    }
    if(verb==='hurl'){
      const miss=route(kind,verb,0,{aim:{x:1,z:0}});
      assert.equal(miss.b.hp,miss.hp,miss.id);
      assert.ok(!miss.prop.flight && miss.prop.owner==null);
    }
  }
});

test('low release, power impact, leap and intact contact remain distinct and exclusive',()=>{
  for(const kind of surfaces)for(const verb of ['slam','drop','leap','crash']){
    let faceGap;
    const r=route(kind,verb,0,{observe(m,a,b,o){
      if(!equipment[kind]?.portable || o.struck!==m.tick)return;
      const {rx,rz}=equipment[kind];
      faceGap=Math.hypot(Math.max(0,Math.abs(o.x-b.x)-rx),Math.max(0,Math.abs(o.z-b.z)-rz));
    }}),[event]=resolution(r);
    const broken=['drop','crash'].includes(verb);
    assert.equal(event.prop,kind);
    assert.equal(kind==='table'?r.prop.broken:r.prop.brokenAt!=null,broken,r.id);
    assert.equal(r.m.events.filter(e=>e.moveId?.startsWith('env_')).length,1,r.id);
    if(broken){
      const hit=r.m.events.find(e=>e.type==='throw'&&e.outcome==='hit');
      assert.equal(hit.move,verb==='drop'?'takedown':'powerbomb');
      assert.equal(landingObstacle(r.m.events,hit)?.kind,gearFamily(kind).replace(/Left$/,''),r.id);
    }else{
      const source=r.m.events.find(e=>e.move===event.sourceMove&&e.outcome==='hit');
      assert.equal(!!source.flight,verb==='leap');
      assert.ok(source.t<=event.t);
      if(equipment[kind]?.portable){
        assert.ok(source.t<event.t && faceGap<.32,r.id+' gap '+faceGap);
      }
      const guarded=route(kind,verb,1,{defense:()=>({guard:true})});
      assert.equal(guarded.events.length,0,guarded.id);
    }
  }
});

test('the boot grip moves without damage and both hold defenses release ownership',()=>{
  for(const seat of [0,1]){
    let settled;
    const r=route(null,'leg_drag',seat,{observe(m,a,b){
      if(a.action==='leg_drag'&&a.age===a.duration-1)settled={x:b.x,z:b.z};
    }});
    assert.ok(Math.hypot(r.origin.x-settled.x,r.origin.z-settled.z)>.9);
    assert.equal(r.b.hp,r.hp);
    for(const age of [12,48]){
      const slip=route(null,'leg_drag',seat,{defense:(m,a,b)=>b.mode==='grounded'&&b.age===age?{act:age===12?'dodge':'grapple'}:{}});
      assert.ok(slip.events.some(e=>e.type==='escape'));
      assert.equal(slip.b.hp,slip.hp);
      assert.equal(slip.a.mode,'ready');
    }
    const escape=route(null,'clutch',seat,{defense:m=>m.lock&&m.tick%4===0?{act:'grapple'}:{}});
    assert.ok(escape.m.events.some(e=>e.type==='escape'));
    assert.equal(escape.b.hp,escape.hp);
    assert.ok(!escape.m.lock);
    assert.equal(route(null,'clutch',seat,{options:{format:'brawl'}}).events.length,0);
  }
});

test('guard cues track both grip positions, restore release choices and reject illegal rear holds',()=>{
  for(const id of ['slam','clutch']){
    let tested=false;
    route(null,id,0,{observe(m,a,b){
      if(tested || a.mode!=='grip' || !!a.rear!==(id==='clutch') || a.age<20)return;
      const cue=guard=>gripSlamOption(m,a,b,payableSlam,moves,guard);
      const before=cue(false),named=cue(true);
      assert.equal(named.name,moves[id].displayName);
      assert.equal(named.command.guard,true);
      assert.equal(named.enabled,true);
      assert.deepEqual(cue(false),before);
      if(id==='clutch'){
        assert.equal(before,null);
        const brawl={...m,options:{...m.options,format:'brawl'}};
        assert.equal(gripSlamOption(brawl,a,b,payableSlam,moves,true),null);
      }else assert.ok(before.enabled && !before.command.guard);
      tested=true;
    }});
    assert.ok(tested,id);
  }
});
