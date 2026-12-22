// tests/referee-direction.test.js
// Native counts and fitted official poses must agree with bounded event cues.
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {Vector3,ShaderLib} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {buildActor} from "../src/actors.js";
import {createMatch,step} from "../src/simulation.js";
import {booking} from "../src/run-in.js";
import {refereeBeat,refereeCall} from "../src/referee-beats.js";
import {refereeLane} from "../src/referee-space.js";
import {fitOfficial,followOfficial,officialPose} from "../src/official.js";
import art from "../src/data/visuals.json" with {type:"json"};

const at=(m,type,t=160,extra={})=>{
  if(type==="near-fall")m.events.push(
    {type:"cover",t:t-135,n:0,slot:0,target:1},
    {type:"count",t:t-75,n:1,slot:0,target:1,label:"1"},
    {type:"count",t:t-15,n:2,slot:0,target:1,label:"2"});
  m.tick=t+24;m.events.push({type,t,n:m.events.length,slot:1,target:0,...extra});
  return m;
};
const freeze=value=>{
  if(value && typeof value==="object" && !Object.isFrozen(value)){
    Object.freeze(value);for(const item of Object.values(value))freeze(item);
  }
  return value;
};
const position=bone=>bone.getWorldPosition(new Vector3());
async function official() {
  const bytes=await readFile(new URL("../public"+art.fighters.vex.model,import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),"");
  return fitOfficial(buildActor("vex",scene));
}
function cover(winner=false) {
  const m=createMatch({ids:["chad","dale"],venue:"dome",seed:17}),[a,d]=m.players;
  if(winner)m.tick=4000;
  Object.assign(d,{x:0,z:0,angle:0,mode:"down",landed:true,age:30,duration:360,
    hp:winner?1:100,stamina:winner?0:100,poise:winner?0:100});
  Object.assign(a,{x:-1,z:-.88,angle:Math.PI/2});
  return m;
}

test("a two-count ruling survives a follow-up hit and watches the escaping wrestler",()=>{
  const m=at(createMatch(),"near-fall");
  m.events.push({type:"punch",t:m.tick-4,n:4,slot:0,target:1,outcome:"hit"});
  const call=refereeCall(m),b=refereeBeat(m,false,null);
  assert.equal(call.kind,"two");assert.equal(call.watch,m.players[1]);
  assert.equal(b.call,"two");assert.ok(b.gesture>.95);
  m.tick=286;
  assert.equal(refereeCall(m),null);
  assert.equal(refereeBeat(m,false,null).call,"watch");
});

test("future results, future events and unsuccessful hits cannot invent a call",()=>{
  const m=createMatch();m.tick=60;
  m.result={winner:0,tick:100,method:"Pinfall"};
  m.events=[{type:"near-fall",t:90,slot:1,target:0},
    {type:"gear-hit",t:44,slot:0,target:1,outcome:"miss"}];
  assert.equal(refereeCall(m),null);
  assert.equal(refereeBeat(m,false,null).call,"watch");
  assert.equal(refereeBeat(m,false,null).recoil,0);
  m.tick=124;assert.equal(refereeCall(m).kind,"decision");
  m.result.winner=null;assert.equal(refereeCall(m).kind,"stop");
});

test("meaningful calls survive reduced motion, while counts retain exclusive pose ownership",()=>{
  for(const [type,kind] of [["near-fall","two"],["rope-save","rope"],["gear-hit","caution"],
    ["pin-save","release"],["submission","stop"]]) {
    const m=at(createMatch(),type),b=refereeBeat(m,true,null);
    assert.equal(b.call,kind);assert.ok(b.gesture>.95);
    for(const field of ["drift","recoil","breath","scan"])assert.equal(b[field],0);
    assert.equal(refereeBeat(m,true,{age:120}),undefined);
  }
  assert.equal(refereeBeat(createMatch(),true,null),undefined);
  assert.equal(refereeBeat(at(createMatch({rules:38}),"near-fall"),true,null),undefined);
});

test("render sampling is nonmutating and arbitrary event-window seeks reproduce the same call",()=>{
  const m=at(createMatch({seed:921}),"rope-save");
  const prior=structuredClone(m),snapshot=freeze(structuredClone(m));
  const first=refereeBeat(snapshot,false,null);
  refereeBeat({...snapshot,tick:2},false,null);
  refereeBeat({...snapshot,tick:450},true,null);
  assert.deepEqual(refereeBeat(snapshot,false,null),first);
  assert.deepEqual(m,prior);
  assert.deepEqual(snapshot,prior);
  const older=refereeBeat({...snapshot,options:{...snapshot.options,seed:922}},false,null);
  assert.notEqual(older.drift,first.drift);
  assert.equal(older.call,first.call);
});

test("the official makes room for a visible running lane without changing its fighter or pin",()=>{
  const m=createMatch(),[a,b]=m.players;
  Object.assign(a,{x:0,z:0,vx:5,vz:0});Object.assign(b,{x:-3,z:-3,vx:0,vz:0});
  const before=structuredClone(m),point={x:1.4,z:.1};
  const lane=refereeLane(freeze(m),point);
  assert.equal(lane.yielding,true);assert.equal(lane.threat,0);
  assert.ok(Math.hypot(lane.x-1.2,lane.z)>.9);
  assert.deepEqual(refereeLane(m,point),lane);
  assert.deepEqual(m,before);assert.deepEqual(point,{x:1.4,z:.1});
  for(const match of [{...m,pin:{age:60}},{...m,version:38},{...m,result:{winner:0,tick:0}}])
    assert.deepEqual(refereeLane(match,point),{...point,yielding:false,threat:null});
});

test("actual native cover ticks create the two-count cue and normal-match decision",()=>{
  for(const winner of [false,true]) {
    const m=cover(winner),control=structuredClone(m);
    const counts=[];
    for(let i=0;i<300 && !m.result && !m.events.some(e=>e.type==="near-fall");i++) {
      const input=[i===0?{act:"action"}:{},{}];
      step(m,input);step(control,structuredClone(input));
      refereeBeat(m,false,m.pin);refereeCall(m);refereeLane(m,{x:1.2,z:-1.8});
      if(m.pin?.age && m.pin.age%60===0)counts.push(m.pin.age);
    }
    assert.deepEqual(m,control,"presentation must preserve the native match and RNG");
    const cue=refereeCall({...m,tick:m.tick+28});
    assert.equal(cue.kind,winner?"decision":"two");
    assert.equal(cue.watch.slot,winner?0:1);
    assert.deepEqual(counts,[60,120]);
    if(winner)assert.equal(m.result.method,"Pinfall");
    else assert.equal(m.events.at(-1).type,"near-fall");
  }
});

test("a native shoulder-up before the second count uses a neutral call rather than two fingers",()=>{
  const m=cover(),control=structuredClone(m);
  for(let i=0;i<300 && !m.events.some(e=>e.type==="near-fall");i++) {
    const input=[i===0?{act:"action"}:{},[100,103,106,119].includes(m.pin?.age)?{act:"action"}:{}];
    step(m,structuredClone(input));step(control,structuredClone(input));
    refereeBeat(m,false,m.pin);
  }
  assert.deepEqual(m,control);
  assert.equal(m.tick,155);
  assert.deepEqual(m.events.filter(e=>e.type==="count").map(e=>e.label),["1"]);
  assert.equal(m.events.at(-1).type,"near-fall");
  const call=refereeCall({...m,tick:m.tick+24});
  assert.equal(call.kind,"release");assert.equal(call.label,"Shoulder up");
  const unrelated={...m,events:[{type:"count",t:145,slot:2,target:1,label:"2"},...m.events]};
  assert.equal(refereeCall(unrelated).kind,"release");
  const previousPin={...m,events:[{type:"count",t:0,slot:0,target:1,label:"2"},...m.events]};
  assert.equal(refereeCall(previousPin).kind,"release");
});

test("native tag wins credit the team and intermediate eliminations identify the removed wrestler",()=>{
  for(const mode of ["tag","royale"]) {
    const m=createMatch({mode,ids:["chad","dale","mondo","thomas"],seed:739});
    const [a,b,c,d]=m.players;
    Object.assign(a,{x:-.55,z:0,angle:Math.PI/2});
    Object.assign(b,{x:.55,z:0,angle:-Math.PI/2,hp:1,poise:1});
    Object.assign(c,{x:-3,z:-3});Object.assign(d,{x:3,z:3});
    const control=structuredClone(m);
    for(let tick=0;tick<65;tick++) {
      const input=[tick===12?{act:"kick",pressId:1}:{},{},{},{}];
      step(m,input);step(control,structuredClone(input));
      refereeBeat(m,false,m.pin);
    }
    assert.deepEqual(m,control);
    const call=refereeCall(m);
    assert.equal(call.kind,mode==="tag"?"decision":"stop");
    assert.equal(call.label,mode==="tag"?"Team wins":"Eliminated");
    assert.equal(call.watch,mode==="tag"?a:b);
    assert.equal(call.watchKind,"fighter");
    if(mode==="tag")assert.equal(m.result.team,0);
    else {
      assert.equal(m.result,null);assert.equal(m.phase,"live");assert.equal(b.eliminated,true);
      // A recent older ruling about this wrestler must not outlive removal.
      const t=m.events.find(e=>e.type==="elimination").t;
      m.events.unshift({type:"near-fall",t:t-1,slot:1,target:0});
      m.tick=t+121;
      assert.equal(refereeCall(m),null);
    }
  }
});

test("a native tag save addresses the covering opponent and a drawn result remains neutral",()=>{
  const m=createMatch({mode:"tag"}),[a,,mate,rival]=m.players;
  Object.assign(a,{mode:"covered",x:0,z:0,duration:180});
  Object.assign(rival,{mode:"cover",x:.3,z:0,duration:180});
  Object.assign(mate,{x:-.5,z:0,mode:"ready"});
  m.pin={attacker:3,defender:0,age:55,kicks:0};
  step(m,[{},{},{act:"action"},{}]);
  const event=m.events.find(e=>e.type==="pin-save");
  assert.equal(event.slot,mate.slot);assert.equal(event.target,rival.slot);
  assert.equal(m.pin,null);
  const call=refereeCall({...m,tick:m.tick+24});
  assert.equal(call.kind,"release");assert.equal(call.watch,rival);
  m.limit=m.tick+1;
  m.players.forEach(p=>{p.hp=60;});
  step(m,[{},{},{},{}]);
  assert.equal(m.result.winner,null);
  // A downed wrestler on a draw cannot become a fictitious winner target.
  Object.assign(a,{mode:"down",age:40,duration:180});
  const neutral=refereeBeat({...m,tick:m.tick+28},false,null);
  assert.equal(neutral.call,"stop");assert.equal(neutral.watch,null);
  assert.equal(neutral.watchKind,null);assert.equal(neutral.check,0);
});

test("a native fan entry watches the intruder and clears after that appearance ends",()=>{
  const m=createMatch({seed:4});m.tick=booking(4)-1;
  m.events=[{n:0,type:"combo",t:m.tick-20,slot:0,target:1}];
  step(m,[{},{}]);
  const event=m.events.find(e=>e.type==="fan-in");
  assert.ok(event);assert.equal(m.visitor.start,event.t);
  for(let tick=0;tick<64;tick++)step(m,[{},{}]);
  const before=structuredClone(m),call=refereeCall(freeze(structuredClone(m)));
  assert.equal(call.kind,"stop");assert.equal(call.watchKind,"visitor");
  assert.deepEqual(call.watch,m.visitor);assert.notDeepEqual(call.watch,m.players[event.slot]);
  assert.deepEqual(m,before);
  assert.equal(refereeCall({...m,visitor:{...m.visitor,start:event.t+1}}),null);
  const rival=m.players[1-m.visitor.slot];
  Object.assign(rival,{x:m.visitor.x-.6,z:m.visitor.z,angle:Math.PI/2,mode:"ready"});
  const input=[{},{}];input[rival.slot]={guard:true};step(m,input);
  assert.equal(m.visitor.outcome,"fan-out");
  assert.equal(refereeCall(m),null);
});

test("actual fitted gestures are distinct, keep boots planted and show two fingers after two",async()=>{
  const ref=await official();
  try {
    const samples=[];
    for(const type of ["near-fall","rope-save","gear-hit","submission","round"]) {
      const m=at(createMatch(),type),b=refereeBeat(m,false,null);
      officialPose(ref,0,0,0,0,b);ref.referee.updateMatrixWorld(true);
      const wrist=position(ref.rig.bones.rightHand);samples.push(wrist);
      assert.ok(wrist.y>.95 && wrist.y<1.85,type+" hand height");
      for(const c of ref.rig.contacts) {
        assert.ok(Math.abs(position(c.leg.tip).y-c.ankle.y)<.018,type+" foot support");
        assert.ok(position(c.arm.tip).distanceTo(position(c.arm.upper))<=c.arm.first+c.arm.second+.004,type+" arm reach");
      }
      if(type==="near-fall") {
        const fingers=ref.rig.fingers.filter(f=>f.side>0 && f.link===0);
        for(const finger of fingers) {
          const turn=finger.rest.angleTo(finger.bone.quaternion);
          if(/Index|Middle/.test(finger.bone.name))assert.ok(turn<.1,"two extended fingers");
          else assert.ok(turn>.35,"remaining fingers curled");
        }
      }
    }
    for(let i=0;i<samples.length;i++)for(let j=i+1;j<samples.length;j++)
      assert.ok(samples[i].distanceTo(samples[j])>.075,"distinct calls "+i+" / "+j);
  } finally {ref.release();}
});

test("the authored count hand meets the mat unchanged by every new gesture",async()=>{
  const ref=await official();
  try {
    for(const tick of [42,60,102,120,162,180]) {
      officialPose(ref,tick,1,0,0);ref.referee.updateMatrixWorld(true);
      const expected=position(ref.rig.bones.rightHand);
      for(const type of ["near-fall","rope-save","gear-hit","submission"]) {
        officialPose(ref,tick,1,0,0,refereeBeat(at(createMatch(),type),false,null));
        assert.ok(expected.distanceTo(position(ref.rig.bones.rightHand))<1e-10);
      }
      assert.ok(tick%60?expected.y>.9:expected.y>.06 && expected.y<.10);
    }
  } finally {ref.release();}
});

test("snap, rewind and reduced motion retain the rendered call and matched bone pose",async()=>{
  const ref=await official();
  const m=at(createMatch({seed:37}),"near-fall");
  const sample=(match,reduced=false)=>{
    followOfficial(ref,match,0,0,1/60,true,reduced);
    ref.referee.updateMatrixWorld(true);
    return {position:ref.referee.position.toArray(),rotation:ref.referee.quaternion.toArray(),
      bones:["head","leftHand","rightHand","leftFoot","rightFoot"].map(n=>position(ref.rig.bones[n]).toArray()),
      presentation:structuredClone(ref.presentation)};
  };
  try {
    const before=structuredClone(m),first=sample(m);
    sample({...m,tick:2});sample({...m,tick:499});
    assert.deepEqual(sample(m),first);
    const reduced=sample(m,true);
    assert.equal(reduced.presentation.call,"two");assert.equal(reduced.presentation.reduced,true);
    assert.deepEqual(m,before);
    sample({...m,options:{...m.options,format:"brawl"}});
    assert.equal(ref.presentation.visible,false);
  } finally {ref.release();}
});

test("a fresh training snap cannot inherit count visibility while an ordinary release still eases upright",async()=>{
  const ref=await official(),m=cover();
  try {
    for(let i=0;i<130 && (m.pin?.age??0)<60;i++)step(m,[i===0?{act:"action"}:{},{}]);
    assert.equal(m.pin?.age,60);
    const counted=freeze(structuredClone(m));
    followOfficial(ref,m,0,0,1/60,true,false);
    assert.equal(ref.referee.visible,true);assert.equal(ref.crouch,1);
    while(m.pin)step(m,[{},{}]);
    const before=structuredClone(m);
    followOfficial(ref,m,0,0,1/60,false,false);
    assert.equal(ref.referee.visible,true,"continuous release retains its visible rise");
    assert.ok(ref.crouch>0 && ref.crouch<1);
    const practice=createMatch({mode:"training",drill:"throw",seed:17});
    const practiceBefore=structuredClone(practice);
    followOfficial(ref,counted,0,0,1/60,true,false);
    followOfficial(ref,practice,0,0,1/60,true,false);
    assert.equal(ref.referee.visible,false,"a new scene cannot show the prior count posture");
    assert.equal(ref.presentation.visible,false);assert.equal(ref.crouch,0);
    followOfficial(ref,practice,0,0,1/60,false,false);
    assert.equal(ref.referee.visible,false);
    // Archive presentation keeps its previous visibility transition.
    followOfficial(ref,counted,0,0,1/60,true,false);
    followOfficial(ref,{...practice,version:38},0,0,1/60,true,false);
    assert.equal(ref.referee.visible,true);
    assert.deepEqual(m,before);assert.deepEqual(practice,practiceBefore);
  } finally {ref.release();}
});

test("idle, count and rising eyes compensate only for the head turn applied by the fitted pose",async()=>{
  const ref=await official(),m=cover();
  try {
    for(let i=0;i<130 && (m.pin?.age??0)<60;i++)step(m,[i===0?{act:"action"}:{},{}]);
    assert.equal(m.pin?.age,60);
    const idle=createMatch({seed:17}),called=at(createMatch({seed:17}),"rope-save");
    for(const [match,reduced,crouch] of [[idle,true,0],[idle,false,0],[m,false,0],[m,true,0],[called,false,.6]]) {
      ref.referee.position.set(-1,0,-1);ref.referee.rotation.y=Math.PI/2;ref.crouch=crouch;
      const before=structuredClone(match),b=refereeBeat(match,reduced,match.pin);
      followOfficial(ref,match,0,0,0,false,reduced);
      const d=match.players[match.pin?.defender];
      const tx=d?d.x-Math.sin(d.angle)*1.43:b?.watch?.x??0;
      const tz=d?d.z-Math.cos(d.angle)*1.43:b?.watch?.z??0;
      const gaze=Math.atan2(tx-ref.referee.position.x,tz-ref.referee.position.z)-ref.referee.rotation.y;
      const head=b?.call?Math.max(-.46,Math.min(.46,Math.atan2(Math.sin(gaze),Math.cos(gaze))))*(1-ref.crouch):0;
      const expected=Math.sin(gaze-head)*.86;
      for(const surface of ref.rig.surfaces)assert.ok(Math.abs(surface.look.value.x-expected)<1e-10,
        JSON.stringify({reduced,pin:!!match.pin,crouch,actual:surface.look.value.x,expected}));
      assert.deepEqual(match,before);
    }
  } finally {ref.release();}
});

test("the fitted official's exposed cuffs use neutral kit while Vex and live irises keep their own materials",async()=>{
  const bytes=await readFile(new URL("../public"+art.fighters.vex.model,import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),"");
  const athlete=buildActor("vex",scene),ref=fitOfficial(buildActor("vex",scene));
  const compile=surface=>{
    const shader={...ShaderLib.standard,uniforms:{}};
    surface.mesh.material.onBeforeCompile(shader);
    return shader;
  };
  try {
    const base=compile(athlete.surfaces[0]),surface=ref.rig.surfaces[0];
    const before=surface.mesh.geometry.attributes.position.array.slice();
    const fitted=compile(surface);
    // The original green/cyan sportswear must not leak below a striped cuff.
    for(const name of ["frTeam","frTrim"]){
      assert.ok(fitted.uniforms[name].value.toArray().every(value=>value<=.04),name+" stays charcoal");
      assert.notDeepEqual(fitted.uniforms[name].value.toArray(),base.uniforms[name].value.toArray());
    }
    assert.equal(fitted.uniforms.frLook,surface.look);
    assert.equal(fitted.uniforms.frIris,surface.iris);
    assert.match(fitted.fragmentShader,/stripe/);
    assert.match(fitted.fragmentShader,/frIris/);
    assert.deepEqual(surface.mesh.geometry.attributes.position.array,before);
    const again=compile(athlete.surfaces[0]);
    for(const name of ["frTeam","frTrim"])
      assert.deepEqual(again.uniforms[name].value.toArray(),base.uniforms[name].value.toArray());
    assert.ok(base.uniforms.frTeam.value.g>.9);
    assert.notEqual(athlete.surfaces[0].mesh.material,surface.mesh.material);
  } finally {ref.release();athlete.release();}
});
