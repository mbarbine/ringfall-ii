import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import {ImpactFX} from "../src/ringside.js";
import {studio} from "../src/ultra.js";
import {sprayAccent} from "../src/impact-spray.js";

function sample(version=39,outcome="hit") {
  const root = new T.Object3D(), source = new T.Object3D();
  const head = new T.Object3D();
  head.position.set(0,1.48,0);
  root.add(head);
  const scene=new T.Scene();
  scene.add(root,source);
  const fx=new ImpactFX(scene);
  const actors=[{root:source,bones:{},contacts:[]},{root,bones:{head}}];
  const hit={type:"punch",n:122,t:120,slot:0,target:1,outcome,zone:"head",impulse:1.18,mark:true,bleed:.78,side:1};
  const m={options:{seed:77},version,tick:120,events:[hit],players:[{angle:0},{}]};
  const matrix = new T.Matrix4(), size = new T.Vector3(), color = new T.Color(), q = new T.Quaternion(), p = new T.Vector3();
  function draw(tick, enabled=true, blood=true, compact=false) {
    m.tick=tick; fx.draw(m,actors,enabled,blood,compact);
    const rows=[];
    for(let i=0;i<fx.drops.count;i++) {
      fx.drops.getMatrixAt(i,matrix); matrix.decompose(p,q,size); fx.drops.getColorAt(i,color);
      rows.push({matrix:[...matrix.elements],width:size.x,color:color.getHex()});
    }
    return rows;
  }
  return {draw,fx,root};
}

test("confirmed contact is easier to read without adding particles; blood off stays neutral",()=>{
  const fx=sample(), old=sample(38);
  const full=fx.draw(126), before=old.draw(126);
  assert.equal(full.length,before.length);
  assert.ok(Math.max(...full.map(d=>d.width)) > Math.max(...before.map(d=>d.width))*1.4);
  assert.ok(full.some(d=>d.color===0xae202d));
  assert.ok(fx.draw(126,true,false).every(d=>d.color===0xd5edf7));
  const previous=studio.bleed;
  try {
    studio.bleed=0;
    assert.ok(fx.draw(126).every(d=>d.color===0xd5edf7));
  } finally { studio.bleed=previous; }
  assert.deepEqual(fx.draw(126,false),[]);
  assert.equal(fx.fx.light.sprite.visible,false);
});

test("low quality is a bounded deterministic subset and still includes accent droplets",()=>{
  const fx=sample(), full=fx.draw(124);
  const compact=fx.draw(124,true,true,true);
  assert.ok(compact.length<=Math.ceil(full.length/3));
  assert.ok(compact.some(d=>d.color===0xae202d));
  for (const row of compact) assert.ok(full.some(d=>JSON.stringify(d)===JSON.stringify(row)));
  assert.ok(sprayAccent(39,true,false,false,3,.12) > 0);
  assert.equal(sprayAccent(39,true,false,false,3,.36),0);
  assert.equal(sprayAccent(38,true,false,false,3,.12),0);
});

test("misses and blocks cannot produce marked particles; replay uses saved contact origin",()=>{
  assert.deepEqual(sample(39,"miss").draw(124),[]);
  const guard=sample(39,"block").draw(124);
  assert.ok(guard.length>0 && guard.every(d=>d.color===0x97d7df));
  const fx=sample(), before=fx.draw(126);
  fx.draw(134);
  fx.root.position.x=7;
  assert.deepEqual(fx.draw(126),before);
});

test("a checked low kick emits at the braced shin, even after the source changes sides",()=>{
  const fx=new ImpactFX(new T.Scene());
  const joint=y=>{const p=new T.Object3D();p.position.y=y;return p;};
  const leg={lower:joint(.8),tip:joint(.3)};
  const target={contacts:[{leg}],bones:{leftShin:leg.lower,rightShin:joint(.49)}};
  const m={version:39,players:[{angle:0},{guardContact:{side:1,t:20}}]};
  const hit={outcome:"block",move:"low_kick",t:20,attacker:0,defender:1};
  const sample=()=>fx.capture(m,[{strikeSide:-1},target],hit,target).origin.y;
  assert.ok(Math.abs(sample()-.61)<1e-6);
  m.players[1].guardContact.t=19;
  assert.equal(sample(),.49);
});
