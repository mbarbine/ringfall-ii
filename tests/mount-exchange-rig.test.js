import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {Vector3} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {buildActor} from "../src/actors.js";
import {poseCard} from "../src/ensemble.js";
import {createMatch,enableOpenRulesExhibition,stepOpenRulesExhibition} from "../src/simulation.js";
import {freeMountCue} from "../src/free-mount.js";
import visuals from "../src/data/visuals.json" with {type:"json"};

const scene=new Map();
for(const id of ["atlas","nova"]){
  const bytes=await readFile(new URL("../public"+visuals.fighters[id].model,import.meta.url));
  const {scene:source}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
  scene.set(id,source);
}

const point=node=>node.getWorldPosition(new Vector3());
const round=v=>v.toArray().map(n=>Math.round(n*10000)/10000);
function exercise(ids,seat,blockAction){
  const m=createMatch({rules:39,seed:629,ids,mode:"singles",venue:"dome",closeStart:true});
  enableOpenRulesExhibition(m);
  const rider=m.players[seat],receiver=m.players[1-seat];
  Object.assign(rider,{x:0,z:-1.35,angle:0,stamina:100});
  Object.assign(receiver,{mode:"down",age:30,duration:150,landed:true,x:0,z:.55,angle:0,stamina:90,hp:100});
  const actors=ids.map(id=>buildActor(id,scene.get(id)));
  const attacker=actors[seat],defender=actors[1-seat],press=[0,0],frames=[];
  const stamp=(seat,cmd)=>cmd.act?{...cmd,pressId:++press[seat]}:cmd;
  const distances={};
  const tick=(a={},b={})=>{
    stepOpenRulesExhibition(m,{[seat]:stamp(seat,a),[1-seat]:stamp(1-seat,b)});
    const authority=JSON.stringify(m);
    poseCard(actors,m,false);
    assert.equal(JSON.stringify(m),authority,"drawing must not write into a match");
    const sample=actors.flatMap(actor=>[
      point(actor.bones.head),point(actor.bones.chest),
      ...actor.contacts.flatMap(c=>[point(c.arm.tip),point(c.leg.tip)])
    ]);
    assert.ok(sample.every(v=>v.toArray().every(Number.isFinite)));
    const g=rider.matPlay,hit=m.events.findLast(e=>e.t===m.tick && /^mat_(left|right|body_hook)$/.test(e.move??"") && e.outcome);
    if(hit && g?.freestyle){
      const fist=point(attacker.contacts.find(c=>c.side===hit.side).arm.tip);
      const screen=defender.contacts.find(c=>c.side===-hit.side).arm;
      const forearm=point(screen.tip).lerp(point(screen.lower),.36);
      distances[hit.outcome]={forearm:fist.distanceTo(forearm),head:fist.distanceTo(point(defender.bones.head))};
    }
    frames.push({tick:m.tick,mode:[rider.mode,receiver.mode],positions:sample.map(round),bridge:g?.bridge?ticksSince(rider,g):null});
  };
  try{
    tick({act:"punch",guard:true});
    for(let n=0;n<45&&!rider.matPlay?.landed;n++)tick();
    assert.ok(rider.matPlay?.landed);
    tick({act:"punch"});
    for(let n=0;n<14&&!distances.hit;n++)tick();
    assert.ok(distances.hit);
    for(let n=0;n<12;n++)tick();
    const hp=receiver.hp;
    tick({act:blockAction},{guard:true});
    for(let n=0;n<14&&!distances.block;n++)tick({},{guard:true});
    assert.ok(distances.block);
    assert.equal(receiver.hp,hp);
    for(let n=0;n<6;n++)tick({},{guard:true});
    tick({act:blockAction==="kick"?"smack":"kick"},{guard:true});
    assert.ok(rider.matPlay.freeStrike);
    const canceledMove=rider.matPlay.freeStrike.move;
    tick({},{act:"grapple",guard:true});
    assert.ok(rider.matPlay.bridge);
    assert.match(freeMountCue(m,seat,false),/Mount reversed/);
    assert.match(freeMountCue(m,1-seat,true),/Reversal landed/);
    assert.equal(rider.matPlay.freeStrike,null);
    for(let n=0;n<32&&rider.mode==="mat";n++)tick();
    assert.deepEqual([rider.mode,receiver.mode],["stun","ready"]);
    for(let n=0;n<60&&rider.mode!=="ready";n++)tick();
    assert.equal(rider.mode,"ready");
    assert.equal(m.events.filter(e=>e.move==="bridge_escape"&&e.type==="reversal").length,1);
    assert.ok(!m.events.some(e=>e.move===canceledMove&&e.outcome));
    return {frames,distances};
  }finally{for(const actor of actors)actor.release();}
}
const ticksSince=(p,g)=>p.age-g.bridge.t;
test("the complete Open Rules exchange runs and poses deterministically on Atlas and Nova in both seats",()=>{
  for(const ids of [["atlas","nova"],["nova","atlas"]])for(const seat of [0,1])for(const blockAction of ["punch","kick"]){
    const first=exercise(ids,seat,blockAction);
    assert.deepEqual(exercise(ids,seat,blockAction),first,"a second ephemeral playback changes neither the beats nor the sampled poses");
    const {hit,block}=first.distances;
    assert.ok(hit.head<hit.forearm,"a clean punch stays aimed at the head");
    assert.ok(block.forearm<(blockAction==="punch"?.085:.10),"a blocked strike meets its intended screen");
    assert.ok(block.head>block.forearm+.20,"blocked punch stays clear of the head");
    assert.ok(first.frames.some(frame=>frame.bridge===8),"bridge rise pose sampled");
    if(process.env.MOUNT_EXCHANGE_RIG_REPORT)console.log(ids,seat,blockAction,first.distances,first.frames.length);
  }
});
