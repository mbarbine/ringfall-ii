import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {roster,fighters} from "../src/league.js";
import {design,attributes} from "../src/creations.js";
import {royals,royalPortraits} from "../src/royal-card.js";
import {arenaSeat,diagnosticReport,fallbackPortrait,fittedCast} from "../src/gpu-arena-cast.js";
import {mountArenaCast} from "../src/gpu-arena-cast-ui.js";
import {ArenaReview} from "../src/gpu-arena-review.js";
import {arenaSignage,signageText} from "../src/arena-signage.js";
import {createMatch,currentRules,step} from "../src/simulation.js";

const local={name:"  Violet    Comet  ",base:"chelsea",motion:"mondo",build:"ironman",color:"#BE1243",trim:"#C6E4FB"};
const second={name:"Orbit Seventeen",base:"chelsea",motion:"vex",build:"flyer",color:"#524773",trim:"#ffcb69"};
const book=(left,right)=>createMatch({ids:[left.id,right.id],designs:[left.design,right.design],
 rules:currentRules,venue:"dome",seed:418001,closeStart:true});
const actorsFor=m=>m.players.map(p=>({id:p.id,creation:structuredClone(p.design)}));

test("all original bookings, trusted local portraits and both touring designs remain distinct",()=>{
 for(const f of roster){
  const seat=arenaSeat(f.id,local);
  assert.deepEqual(seat,{id:f.id,name:f.name,design:null,local:false,url:f.portrait?.url??fallbackPortrait,
   position:f.portrait?.position??"center"});
  assert.match(seat.url,/^\/(?:portraits|assets\/roster|archive)\//);
 }
 for(const [key,d] of Object.entries(royals)){
  const seat=arenaSeat(key,local);
  assert.equal(seat.id,d.base);
  assert.equal(seat.local,false);
  assert.deepEqual(seat.design,d);assert.notEqual(seat.design,d);
  assert.equal(seat.url,royalPortraits[key].url);
  assert.equal(seat.position,royalPortraits[key].position);
  assert.equal(arenaSeat("custom",{...d,name:"Another Star"}).url,arenaSeat(d.base).url);
 }
 assert.equal(arenaSeat("custom",{...local,url:"https://invalid.example/",portrait:{url:"untrusted"}}).url,
  fighters.chelsea.portrait.url);
});

test("only canonical six-field creations cross this boundary, even for duplicate bases",()=>{
 const seat=arenaSeat("custom",{...local,url:"ignored",owner:"unused",stats:{power:500}});
 assert.equal(seat.name,"Violet Comet");assert.deepEqual(seat.design,design(local));
 assert.deepEqual(Object.keys(seat.design),["name","base","motion","build","color","trim"]);
 assert.equal(seat.design.trim,"#c6e4fb");
 for(const key of ["constructor","__proto__","toString","custom","missing",["king"],null])
  assert.equal(arenaSeat(key),null);
 for(const [k,value] of [["base","king"],["motion","constructor"],["trim","red"],["color","#123"],
  ["build","missing"],["name","<b>Tag</b>"],["name","A"],["name","A".repeat(31)]]){
  assert.equal(arenaSeat("custom",{...local,[k]:value}),null);
 }
 const match=book(seat,arenaSeat("custom",second));
 assert.deepEqual(match.options.ids,["chelsea","chelsea"]);
 assert.deepEqual(match.options.designs,[design(local),second]);
 assert.deepEqual(match.players[0].stats,attributes("chelsea",design(local)));
 assert.notDeepEqual(match.players[0].stats,match.players[1].stats);
 seat.design.name="Changed";assert.equal(match.players[0].design.name,"Violet Comet");
});

test("real input checkpoints preserve the exact fitted pairing in both directions",()=>{
 for(const [left,right,kinds] of [
  [arenaSeat("king"),arenaSeat("queen"),["king","queen"]],
  [arenaSeat("custom",local),arenaSeat("custom",second),["custom","custom"]],
  [arenaSeat("chad"),arenaSeat("custom",local),["roster","custom"]]
 ]){
  const m=book(left,right),actors=actorsFor(m),review=new ArenaReview();
  for(let i=0;i<68;i++){
   const command=i===0?{act:"kick",pressId:1}:{};
   review.capture(m,command);step(m,{0:command});
  }
  const live=structuredClone(m),cut=review.open(m);
  for(const tick of [0,30,67,3,68]){
   const copy=cut.seek(tick);
   const result=fittedCast(actors,copy);
   assert.deepEqual(result.map(s=>s.kind),kinds);
   assert(result.every(s=>s.matched));
   copy.players[1].design.color="#123456";
   assert.equal(fittedCast(actors,copy)[1].matched,false);
  }
  assert.deepEqual(m,live);
  actors[1].creation=null;
  assert.equal(fittedCast(actors,m)[1].matched,false);
 }
});

test("reports remove local designs, sign fragments and error text without changing live evidence",()=>{
 const m=book(arenaSeat("queen"),arenaSeat("custom",local));
 m.result={winner:1,tick:0,method:"Pin"};
 const board=arenaSignage(m),fragment=signageText(board.title,7).toUpperCase();
 assert.match(board.title,/Violet Comet/);assert.equal(fragment,"VIOLET…");
 const arena={camera:{actors:[{id:"chelsea"}]},render:{calls:5},board,boardLine:fragment,
  boardLines:[fragment],apron:{title:fragment},ribbons:[board],ribbonLines:[fragment],apronLines:[fragment],
  signs:[{text:"COMET",lines:[fragment]}],futureSignText:fragment};
 const data={card:m.options,events:m.events,fallback:fragment,error:"Comet",presentation:{arena,cast:fittedCast(actorsFor(m),m)}};
 const original=structuredClone(data);
 const exported=diagnosticReport(data,[false,true]);
 assert.deepEqual(exported.privateSeats,[false,true]);
 assert.deepEqual(exported.card.designs,[royals.queen,null]);
 assert.deepEqual(exported.presentation.arena,{camera:arena.camera,render:arena.render});
 assert.doesNotMatch(JSON.stringify(exported),/violet|comet|#be1243|#c6e4fb/i);
 assert.deepEqual(data,original);
 const failed=diagnosticReport({...data,presentation:{error:fragment,last:{tick:10}}});
 assert.doesNotMatch(JSON.stringify(failed),/violet|comet/i);
 const publicCard=book(arenaSeat("king"),arenaSeat("queen"));
 const normal={card:publicCard.options,presentation:{arena:{board:"public"}}};
 assert.equal(diagnosticReport(normal,[false,false]),normal);
 // A hand-entered exact match still belongs to the local seat for privacy.
 assert.deepEqual(diagnosticReport(normal,[true,false]).card.designs,[null,royals.queen]);
});

async function fixture(){
 const html=await readFile(new URL("../gpu-arena.html",import.meta.url),"utf8");
 const nodes=new Map();
 for(const [,id] of html.matchAll(/\bid="([^"]+)"/g)){
  assert(!nodes.has(id),"Duplicate control "+id);
  nodes.set(id,{value:"",options:new Map(),style:{},setAttribute(k,v){this[k]=v;},
   getAttribute(k){return this[k];},focus(){this.focused=true;}});
 }
 const $=id=>nodes.get(id);
 const cast=mountArenaCast($,(id,value,label)=>$(id).options.set(value,label));
 return {$,cast};
}

test("the actual desk exposes independent drafts, focuses a blocked name, and resets only the selected seat",async()=>{
 const {$,cast}=await fixture();
 assert.deepEqual(cast.booking(),{ids:["chad","dale"],designs:[null,null],localSeats:[false,false]});
 for(const [key,d] of [["player",local],["rival",second]]){
  const selector=$(key);
  assert.deepEqual([...selector.options.keys()],[...roster.map(f=>f.id),"king","queen","custom"]);
  selector.value="custom";selector.onchange();
  assert.equal($(key+"-custom").hidden,false);
  assert.equal(cast.booking(),null);assert.equal($(key+"-name").focused,true);
  for(const [field,value] of Object.entries(d))$(key+"-"+field).value=value;
  $(key+"-name").oninput();
  assert.equal($(key+"-error").hidden,true);
 }
 assert.deepEqual(cast.booking().designs,[design(local),second]);
 assert.equal($("p-name").textContent,"Violet Comet");
 assert.equal($("right-name").textContent,"Orbit Seventeen");
 $("rival").value="king";$("rival").onchange();
 assert.equal($("right-portrait").src,royalPortraits.king.url);
 $("right-portrait").onerror();assert.equal($("right-portrait").src,fallbackPortrait);
 $("right-portrait").onerror();assert($("right-portrait").hidden);
 $("rival").value="custom";$("rival").onchange();
 assert.deepEqual(cast.booking().designs,[design(local),second]);
 $("booking").disabled=true;$("player-clear").onclick();
 assert.equal($("player").value,"custom");
 $("booking").disabled=false;$("player-clear").onclick();
 assert.deepEqual(cast.booking().designs,[null,second]);
 assert.equal($("player-name").value,"");
 for(const base of ["beer_bandit_ted","beer_bandit_bill"]){
  $("rival-base").value=base;$("rival-base").onchange();
  assert.equal($("right-portrait").style.objectPosition,fighters[base].portrait.position);
 }
});
