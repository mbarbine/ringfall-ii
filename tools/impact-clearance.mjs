// tools/impact-clearance.mjs
// Offline only. Reuse the original GLBs and the same pose pipeline as replay.
// Positive values are gaps, negative values are projected overlap. The GPU's
// final displacement, shadows and materials are intentionally outside this test.
import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";
import {Ray,Vector3} from "three";
import {createMatch,currentRules,step} from "../src/simulation.js";
import {packFrame,readFrame} from "../src/broadcast.js";
import {actions} from "../src/mat-exchange.js";
import {poseCard} from "../src/ensemble.js";
import {segmentGap} from "../src/joint-constraints.js";
import {fighters} from "../src/league.js";
import {preload,fittedActor} from "./grip-continuity.mjs";
import {gripSequence} from "./grip-sequence.mjs";

const point=bone=>bone.getWorldPosition(new Vector3());
const mm=x=>Math.round(1000*x);
const pitch=.004, half=64, width=2*half+1;

// Sample opposing triangle surfaces on the same vertical rays around the
// elbow. Keep the torso separate from the raised guard and ignore hair.
function surface(mesh,parts,origin,up){
  const {geometry,skeleton,matrixWorld}=mesh;
  const {skinIndex,position}=geometry.attributes;
  const include=skeleton.bones.map(b=>parts.includes(b.name));
  const vertices=Array.from({length:position.count},(_,i)=>{
    if(!include[skinIndex.getX(i)])return;
    return mesh.getVertexPosition(i,new Vector3()).applyMatrix4(matrixWorld).sub(origin);
  });
  const heights=new Float32Array(width*width).fill(-Infinity);
  const ray=new Ray(new Vector3(),new Vector3(0,-up,0)),hit=new Vector3();
  const index=geometry.index.array;
  for(let i=0;i<index.length;i+=3){
    const a=vertices[index[i]],b=vertices[index[i+1]],c=vertices[index[i+2]];
    if(!a||!b||!c)continue;
    const x0=Math.max(-half,Math.ceil(Math.min(a.x,b.x,c.x)/pitch));
    const x1=Math.min(half,Math.floor(Math.max(a.x,b.x,c.x)/pitch));
    const z0=Math.max(-half,Math.ceil(Math.min(a.z,b.z,c.z)/pitch));
    const z1=Math.min(half,Math.floor(Math.max(a.z,b.z,c.z)/pitch));
    for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
      ray.origin.set(x*pitch,up*3,z*pitch);
      if(!ray.intersectTriangle(a,b,c,false,hit))continue;
      const k=(z+half)*width+x+half;
      heights[k]=Math.max(heights[k],up*hit.y);
    }
  }
  return heights;
}

function elbowGap(a,d,side,guard){
  a.root.updateMatrixWorld(true);
  d.root.updateMatrixWorld(true);
  const arm=a.contacts.find(c=>c.side===side).arm;
  const origin=point(arm.lower);
  const striking=surface(a.surfaces[0].mesh,[arm.upper.name,arm.lower.name],origin,-1);
  const parts=guard?["leftForearm","rightForearm","leftHand","rightHand"]:["chest","abdomen"];
  const skin=surface(d.surfaces[0].mesh,parts,origin,1);
  const kit=!guard && d.ringwear?.cloth.visible?surface(d.ringwear.cloth,parts,origin,1):null;
  let min=Infinity;
  for(let i=0;i<skin.length;i++){
    const top=kit?Math.max(kit[i],skin[i]):skin[i];
    min=Math.min(min,-striking[i]-top);
  }
  return Number.isFinite(min)?mm(min):null;
}

function draw(actors,m,reduced){
  const before=JSON.stringify(m);
  poseCard(actors,m,false,reduced);
  assert.equal(JSON.stringify(m),before,"Drawing changed the recording");
}

export async function measureDrop(ids,{slot=0,side=1,angle=0,reduced=false,defense="hit",packet=false}={}){
  await preload(ids);
  const actors=ids.map(fittedActor),a=actors[slot],d=actors[1-slot];
  const m=createMatch({rules:currentRules,ids,venue:"dome",mode:"singles",seed:424});
  const f=m.players[slot],p=m.players[1-slot];
  Object.assign(p,{x:0,z:0,angle,mode:"down",landed:true,age:30,duration:240,hp:77});
  Object.assign(f,{x:-side*.68*Math.cos(angle),z:side*.68*Math.sin(angle),angle:angle+side*Math.PI/2});
  let landing,peak=0,last,freeWrist;
  const samples=[];
  try{
    for(let i=0;i<=4+actions.elbow_drop.contact+18;i++){
      const counter=defense==="block"?{guard:true}:defense==="evade"&&f.age===8?{act:"dodge",x:1}:{};
      step(m,{[slot]:i===4?{act:"punch"}:{},[1-slot]:counter});
      const picture=packet?readFrame(createMatch(m.options),JSON.parse(JSON.stringify(packFrame(m)))):m;
      draw(actors,picture,reduced);
      const elapsed=f.age-actions.elbow_drop.contact;
      if(f.mode!=="mat" || elapsed < -9)continue;
      assert.equal(f.action,"elbow_drop");
      const hip=point(a.bones.pelvis);
      if(last)peak=Math.max(peak,last.distanceTo(hip));
      last=hip;
      if(!elapsed){
        landing=m.events.find(e=>e.mat&&e.t===m.tick&&e.move===f.action&&e.attacker===slot&&e.defender===p.slot);
        assert.equal(landing?.outcome,defense);
        const free=a.contacts.find(c=>c.side!==f.matPlay.side).arm;
        freeWrist=mm(segmentGap(point(free.tip),point(a.bones.pelvis),point(a.bones.chest)));
      }
      if(elapsed < -3)continue;
      const {side:lead}=f.matPlay;
      const arm=a.contacts.find(c=>c.side===lead).arm;
      assert.ok(Math.abs(point(arm.upper).distanceTo(point(arm.lower))-arm.first)<1e-6);
      assert.ok(Math.abs(point(arm.lower).distanceTo(point(arm.tip))-arm.second)<1e-6);
      samples.push({elapsed,torso:elbowGap(a,d,lead,false),
        ...(defense==="block"?{guard:elbowGap(a,d,lead,true)}:{})});
    }
    assert.ok(landing);
    return {ids,slot,angle,side:landing.side,reduced,packet,outcome:landing.outcome,tick:landing.t,
      hipStep:mm(peak),freeWrist,samples};
  }finally{actors.forEach(actor=>actor.release());}
}

// Sample along both leg segments, not just between opposing knee centres.
// A near-zero result can mean crossing thighs even with separated knees.
function legSpacing([owner,receiver]){
  let min=Infinity;
  const sample=new Vector3();
  for(const a of owner)for(const b of receiver){
    for(let i=0;i<2;i++)for(let k=0;k<=24;k++){
      sample.lerpVectors(a[i],a[i+1],k/24);
      min=Math.min(min,segmentGap(sample,b[0],b[1]),segmentGap(sample,b[1],b[2]));
    }
  }
  return min;
}

export async function measureGrip(ids,{slot=0,reduced=false}={}){
  await preload(ids);
  const actors=ids.map(fittedActor);
  let spacing=Infinity,previous,entry,minAnkleHeight=Infinity;
  try{
    gripSequence("Slam",{ids,slot,until:40,observe(i,m,f){
      if(entry)return;
      draw(actors,m,reduced);
      const legs=actors.map(a=>a.contacts.map(({leg})=>{
        const hip=point(leg.upper),knee=point(leg.lower),boot=point(leg.tip);
        assert.ok(Math.abs(hip.distanceTo(knee)-leg.first)<1e-6);
        assert.ok(Math.abs(knee.distanceTo(boot)-leg.second)<1e-6);
        minAnkleHeight=Math.min(minAnkleHeight,boot.y-a.root.position.y);
        return [hip,knee,boot];
      }));
      const knees=legs.flatMap(pair=>pair.map(leg=>leg[1]));
      if(f.mode==="grip"){
        spacing=Math.min(spacing,legSpacing(legs));
        previous=knees;
      }else{
        assert.equal(f.mode,"throw");
        entry={tick:m.tick,move:f.action,kneeStep:mm(Math.max(...knees.map((p,j)=>p.distanceTo(previous[j]))))};
      }
    }});
    assert.ok(entry && Number.isFinite(spacing));
    return {ids,slot,reduced,spacing:mm(spacing),minAnkleHeight:mm(minAnkleHeight),...entry};
  }finally{actors.forEach(actor=>actor.release());}
}

// Regression limits for the controlled clean-hit fixtures, in millimetres.
// The screen still needs independent visual review.
export function checkHit(row){
  const impact=row.samples.find(s=>s.elapsed===0);
  const label=JSON.stringify(row);
  assert.equal(row.outcome,"hit");
  assert.ok(Number.isFinite(impact.torso)&&Math.abs(impact.torso)<=20,label);
  assert.ok(row.samples.every(s=>s.torso===null||s.torso>=-35),label);
  assert.ok(row.hipStep<180 && row.freeWrist>=300,label);
}
export function checkGrip(row){
  const label=JSON.stringify(row);
  assert.ok(row.spacing>=155,label);
  assert.ok(row.kneeStep<12 && row.minAnkleHeight>55,label);
}

export async function measurePair(ids,options){
  const drop=await measureDrop(ids,options);
  const grip=await measureGrip(ids,options);
  return {rules:currentRules,units:"mm",drop,grip};
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const pairs=[["holly_claw","mondo"],["chelsea","atlas"],["chad","dale"]];
  if(process.argv.includes("--roster"))for(const id of Object.keys(fighters)){
    const rival=fighters[id].physics.standingHeightM<1.86?"wrecking_ball":"chelsea";
    if(!pairs.some(p=>p.includes(id)&&p.includes(rival)))pairs.push([id,rival]);
  }
  for(const ids of pairs)for(const slot of [0,1]){
    const row=await measurePair(ids,{slot});
    console.log(JSON.stringify(row));
    if(process.argv.includes("--assert")){
      checkHit(row.drop);
      checkGrip(row.grip);
    }
  }
}
