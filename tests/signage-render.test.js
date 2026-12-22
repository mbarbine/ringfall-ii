// tests/signage-render.test.js
// Component raster scheduling uses an instrumented canvas. Actual glyphs and
// scene visibility are qualified separately in rendered browser evidence.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import {createMatch} from "../src/simulation.js";
import {venues} from "../src/league.js";
import {fitSignageLine} from "../src/signage-type.js";
import {liveVenue} from "../src/venue-live.js";
import {apronLights} from "../src/arena-dress.js";
import {giveSign,equipStands,playStands} from "../src/stands.js";
import {hangRig} from "../src/fight-night.js";
import {studio} from "../src/ultra.js";

function canvas(){
  const context={font:"10px sans-serif",calls:[],
    fillRect(){},save(){},restore(){},translate(){},rotate(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},fill(){},
    createRadialGradient(){return {addColorStop(){}};},
    createLinearGradient(){return {addColorStop(){}};},
    measureText(text){const size=Number(this.font.match(/([\d.]+)px/)?.[1]??10);return {width:Array.from(text).reduce((n,c)=>n+(c==="W"?1:.61)*size,0)};},
    fillText(text,x,y,...extra){this.calls.push({text,x,y,width:this.measureText(text).width,extra});}};
  return {width:0,height:0,getContext:()=>context};
}
function localDocument(fn){
  const saved=globalThis.document;globalThis.document={createElement:canvas};
  try{return fn();}finally{if(saved===undefined)delete globalThis.document;else globalThis.document=saved;}
}
const match=(extra={})=>createMatch({rules:39,ids:["chad","dale"],seed:17,...extra});
function boardArena(){
  const map={image:canvas()};
  return {venueId:"dome",houseBoard:{material:{map},userData:{}},key:{},rim:{},minimizeMotion:{matches:false}};
}

test("lettering remains inside its panel without horizontal fillText compression",()=>{
  const g=canvas().getContext("2d");
  const long="🦅 "+"W".repeat(80);
  const fitted=fitSignageLine(g,long,0,0,380,{size:82,minSize:40});
  assert.ok(fitted.width<=380);
  assert.equal(fitted.size,40);
  assert.match(fitted.text,/…$/);
  assert.ok(!fitted.text.includes("\ufffd"));
  assert.deepEqual(g.calls[0].extra,[],"No canvas maxWidth squashing is used");
  const small=fitSignageLine(g,"COUNT 2",0,0,800,{size:82,minSize:40});
  assert.equal(small.size,82);
});

test("house display uploads once for unchanged content, then exactly once for a registered count",()=>{
  const arena=boardArena(),m=match();
  for(let i=0;i<60;i++){m.tick=i;liveVenue(arena,m);}
  assert.equal(arena.houseBoard.userData.signagePaints,1);
  m.pin={attacker:0,defender:1,age:60};
  m.events=[{n:1,t:60,type:"count",slot:0,target:1,label:"1"}];
  m.tick=60;liveVenue(arena,m);
  assert.equal(arena.houseBoard.userData.cue.count,1);
  assert.equal(arena.houseBoard.userData.signagePaints,2);
  for(let i=0;i<50;i++){m.tick++;m.pin.age++;liveVenue(arena,m);}
  assert.equal(arena.houseBoard.userData.signagePaints,2);
  const before=arena.houseBoard.userData.line;
  arena.minimizeMotion.matches=true;liveVenue(arena,m);
  assert.equal(arena.houseBoard.userData.line,before);
  assert.equal(arena.houseBoard.userData.signagePaints,2);
});

test("the shared apron shows the same honest call with no per-frame scan animation uploads",()=>localDocument(()=>{
  const arena={mesh:(geometry,material)=>new T.Mesh(geometry,material)};
  const draw=apronLights(arena,venues.dome),m=match();
  const house=boardArena();
  m.tick=120;m.events=[{n:1,t:100,type:"signature",slot:0,target:1,attacker:0,defender:1,outcome:"miss"}];
  liveVenue(house,m);draw(m,false);
  assert.equal(arena.apronCue.kind,house.houseBoard.userData.cue.kind);
  assert.equal(arena.apronCue.short,"MISSED");
  for(let i=0;i<36;i++){m.tick++;draw(m,i%2===0);}
  assert.equal(arena.apronPaints,1);
  assert.ok(arena.apronLines.headline.width<=383);
  assert.ok(arena.apronLines.names.every(n=>n.width<=268));
}));

test("the apron identifies third and fourth-seat winners, actual tag teams, draws and practice",()=>localDocument(()=>{
  const ids=["chad","dale","mondo","thomas"];
  const cases=[
    {mode:"tag",ids,winner:2,team:0,title:"TEAM 1 WINS",short:"WINNER"},
    {mode:"tag",ids,winner:3,team:1,title:"TEAM 2 WINS",short:"WINNER"},
    {mode:"royale",ids,winner:2,title:"NORTH BANK WINS",short:"WINNER"},
    {mode:"royale",ids,winner:3,title:"RIVER BEND WINS",short:"WINNER"},
    {mode:"singles",winner:null,title:"MATCH DRAWN",short:"DRAW"},
    {mode:"training",winner:0,title:"CLEARED",short:"PRACTICE"},
  ];
  for(const example of cases){
    const arena={mesh:(geometry,material)=>new T.Mesh(geometry,material)};
    const draw=apronLights(arena,venues.dome);
    const m=match({mode:example.mode,...(example.ids?{ids:example.ids}:{})});
    if(m.players[2])m.players[2].design={name:"North Bank"};
    if(m.players[3])m.players[3].design={name:"River Bend"};
    m.tick=200;m.result={winner:example.winner,team:example.team,tick:180,
      method:example.mode==="training"?"Cleared":"Pinfall"};
    draw(m,false);
    assert.equal(arena.apronLines.headline.text,example.short);
    assert.equal(arena.apronLines.caption.text,example.title);
    assert.equal(arena.apronCue.slot,example.winner);
    assert.ok(arena.apronLines.caption.width<=381);
    draw(m,true);
    assert.equal(arena.apronPaints,1,"Reduced motion preserves the readable result without another upload");
  }
}));

test("a long winning name cannot displace the apron result or contract score",()=>localDocument(()=>{
  const arena={mesh:(geometry,material)=>new T.Mesh(geometry,material)};
  const draw=apronLights(arena,venues.dome),m=match({closeStart:true,contract:"flight"});
  m.players[1].design={name:"W".repeat(80)};
  m.race.scores=[1,2];m.tick=200;m.result={winner:1,tick:180,method:"Air show"};
  draw(m,false);
  assert.equal(arena.apronLines.headline.text,"WINNER");
  assert.match(arena.apronLines.caption.text,/^W+…$/);
  assert.match(arena.apronLines.score.text,/AIR SHOW.*1 – 2/);
  assert.ok(arena.apronLines.caption.width<=381);
  assert.ok(arena.apronLines.score.width<=381);
  assert.match(arena.apronCue.score,/Air show.*1 – 2/);
  assert.equal(arena.apronPaints,1);
}));

test("five actual sign meshes preserve text while reduced motion holds pose and disables the bulb",()=>localDocument(()=>{
  const group=new T.Group(),fans=[];
  for(let index=0;index<5;index++){
    const person=new T.Group(),mount=new T.Group();mount.name="held-sign";person.add(mount);
    const sign=giveSign(person,index);
    fans.push({group:person,sign,signAction:{time:0},signMixer:{update(){}}});group.add(person);
  }
  const stands=equipStands(group,fans),set={fans,stands},m=match();
  m.tick=140;m.events=[{n:1,t:100,type:"break",slot:0,target:1,prop:"table",label:"Through the table"}];
  playStands(set,m,.8,false);
  const first=fans.map(f=>({key:f.sign.panel.userData.key,paint:f.sign.panel.userData.signagePaints}));
  playStands(set,m,.8,true);
  assert.equal(stands.bulb.visible,false);
  for(const [i,f] of fans.entries()){
    assert.equal(f.signAction.time,.375);
    assert.equal(f.sign.panel.rotation.z,0);
    assert.equal(f.sign.panel.userData.key,first[i].key);
    assert.equal(f.sign.panel.userData.signagePaints,first[i].paint);
    assert.ok(f.sign.panel.userData.signageLines.heading.width<=451);
    assert.ok(f.sign.panel.userData.signageLines.slogan.width<=462);
    assert.ok(!Object.values(f.sign.panel.userData.cue).some(value=>value&&typeof value==="object"));
  }
  const energy=studio.crowd;
  try{
    studio.crowd=0;playStands(set,m,.8,false);
    assert.equal(stands.bulb.visible,false);
    assert.ok(fans.every(f=>f.signAction.time===.375&&f.sign.panel.rotation.z===0));
  }finally{studio.crowd=energy;}
  stands.release();
}));

test("all ribbon screens share the official model and their rear housing clears the crowd and main board",()=>localDocument(()=>{
  const meshes=[],boxes=[];
  const arena={bar(){},box(...args){boxes.push(args);},mesh(geometry,material,x,y,z){
    const item=new T.Mesh(geometry,material);item.position.set(x,y,z);meshes.push(item);return item;
  }};
  const draw=hangRig(arena,venues.dome,"dome"),m=match();
  const rear=meshes.filter(mesh=>mesh.geometry.parameters.width===3.66);
  assert.equal(rear.length,2);
  for(const mesh of rear){
    assert.equal(mesh.position.y,3.05);
    assert.ok(Math.abs(mesh.position.x)-mesh.geometry.parameters.width/2>3.95);
    assert.ok(mesh.position.y-.91/2>2.5);
  }
  m.tick=120;m.events=[{n:1,t:100,type:"throw",slot:0,target:1,attacker:0,defender:1,outcome:"block"}];
  draw(m,false);
  assert.equal(arena.ribbonCue.short,"BLOCKED");
  for(let i=0;i<36;i++){m.tick++;draw(m,!!(i%2));}
  assert.equal(arena.ribbonPaints,1);
  assert.ok(arena.ribbonLines.headline.width<=718);
  assert.ok(arena.ribbonLines.subtitle.width<=704);
}));
