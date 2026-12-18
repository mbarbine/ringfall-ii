// Run in a checkout with the actual catalog assets: node tools/leg-drop-fit.mjs
// Measurements are posed bone-landmark residuals, not whole-mesh collision.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {Vector3} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {createMatch,currentRules,step} from "../src/simulation.js";
import {buildActor} from "../src/actors.js";
import {poseCard} from "../src/ensemble.js";
import {legDropContact} from "../src/leg-drop-contact.js";
import art from "../src/data/visuals.json" with {type:"json"};

const point=bone=>bone.getWorldPosition(new Vector3());
const mm=value=>Math.round(value*1000);
const scenes=new Map();
async function actorsFor(ids) {
  return Promise.all(ids.map(async id=>{
    if(!scenes.has(id)){
      const data=await readFile(new URL("../public"+art.fighters[id].model,import.meta.url));
      assert.equal(data.readUInt32LE(0),0x46546c67);
      assert.equal(data.readUInt32LE(8),data.byteLength);
      const gltf=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),"");
      scenes.set(id,gltf.scene);
    }
    return buildActor(id,scenes.get(id));
  }));
}
function metric(owners,contact) {
  const [a,d]=owners, c=a.contacts.find(c=>c.side===(contact.side??a.matBeat?.side));
  assert.ok(c?.leg,"Landing side has no bound leg");
  const thigh=point(c.leg.upper).lerp(point(c.leg.lower),.64);
  const chest=point(d.bones.chest).lerp(point(d.bones.pelvis),.29);
  chest.y+=.272;
  const foot=point(c.leg.tip), knee=point(c.leg.lower); const delta=chest.clone().sub(thigh);
  const axis=foot.clone().sub(knee);
  const u=Math.max(.22,Math.min(.78,chest.clone().sub(knee).dot(axis)/Math.max(1e-6,axis.lengthSq())));
  const calf=knee.clone().addScaledVector(axis,u);
  return {gap:thigh.distanceTo(chest),signedHeight:thigh.y-chest.y,dx:delta.x,dz:delta.z,footGap:foot.distanceTo(chest),calfGap:calf.distanceTo(chest),calfHeight:calf.y-chest.y,
    bootHeight:Math.min(...a.contacts.map(c=>point(c.leg.tip).y-a.root.position.y-c.ankle.y)),
    headDistance:point(a.bones.head).distanceTo(point(d.bones.head))};
}
function est(rows,mode) {
  const data=rows.map(r=>r[mode]);
  return Object.fromEntries(Object.keys(data[0]).map(k=>{
    const v=data.map(d=>d[k]).sort((a,b)=>a-b);
    assert.ok(v.every(Number.isFinite));
    return [k,{min:mm(v[0]),p50:mm(v[Math.floor((v.length-1)*.5)]),max:mm(v.at(-1))}];
  }));
}
const enforce=process.argv.includes("--assert");
const rows=[];
for(const ids of [["chad","dale"],["dale","chad"]]) for(const angle of [0,.9,2.35]){
  const m=createMatch({rules:currentRules,ids,venue:"dome",mode:"singles",seed:424});
  const [a,d]=m.players;
  Object.assign(d,{x:0,z:0,angle,mode:"down",landed:true,age:30,duration:240,hp:77});
  Object.assign(a,{x:-.68*Math.cos(angle),z:.68*Math.sin(angle),angle:angle+Math.PI/2});
  const full=await actorsFor(ids), reduced=await actorsFor(ids), cases=[];
  try {
    let landing;
    for(let t=0;t<105;t++){
      step(m,[t===4?{act:"kick"}:{},{}]);
      const before=JSON.stringify(m);
      poseCard(full,m,false,false);
      poseCard(reduced,m,false,true);
      assert.equal(JSON.stringify(m),before,"Presentation changed authority state");
      landing??=m.events.find(e=>e.mat&&e.move==="leg_drop"&&e.outcome==="hit");
      const fit=legDropContact(a,d,m);
      if(!fit || fit.blocked) continue;
      cases.push({age:fit.age,tick:m.tick,fitted:metric(full,fit),reducedPath:metric(reduced,fit)});
    }
    assert.ok(landing && cases.length>=4,ids.join("/")+" @ "+angle+": no confirmed landing window");
    const fit=est(cases,"fitted"), reducedPose=est(cases,"reducedPath");
    if(enforce){
      const next=cases.find(c=>c.tick===landing.t+1);
      assert.ok(next && mm(next.fitted.calfGap)<=200,"First visible calf-to-torso separation");
      assert.equal(cases[0].tick,landing.t,"Fit should start on confirmed contact");
      assert.ok(fit.calfGap.p50<=165,"Median calf-to-torso separation");
      assert.ok(fit.bootHeight.min>=-2,"Boot went below authored floor threshold");
    }
    rows.push({ids,angle,eventTick:landing.t,samples:cases.length,
      fitted:fit,reducedPath:reducedPose,
      frames:cases.map(c=>({age:c.age,tick:c.tick,fitted:mm(c.fitted.gap),reducedPath:mm(c.reducedPath.gap),fittedCalf:mm(c.fitted.calfGap),reducedCalf:mm(c.reducedPath.calfGap)}))});
  } finally {
    for(const a of [...full,...reduced])a.release();
  }
}
console.log(JSON.stringify({rules:currentRules,units:"millimeters",cases:rows},null,2));

