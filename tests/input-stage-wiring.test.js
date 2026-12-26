// tests/input-stage-wiring.test.js
// Execute the actual main.js command fragments with controlled dependencies.
// This is not a simulation or browser journey.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCombatLiveness} from '../src/combat-liveness.js';
import {createRuntimeBoundary} from '../src/runtime-fault.js';

const source=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
const marker='cmd=releaseRopeFollowup(match,player,target,cmd,noteReservation);';
const start=source.lastIndexOf('          if(!gym){',source.indexOf(marker));
const end=source.indexOf('          // Keep the opponent at the bell',start);
assert.ok(start>=0&&end>start&&source.includes(marker));
const exhibitionStart=source.indexOf('            const player=match.players[0];',source.indexOf('          if(gym.openRulesCard) {'));
const exhibitionEnd=source.indexOf('            if(match.tick===0)syncCombatLiveness(true);',exhibitionStart);
assert.ok(exhibitionStart>=0&&exhibitionEnd>exhibitionStart);
const dependencies='const {gym,match,nearest,releaseRopeFollowup,noteReservation,localCombatCommand,venues,earlyRunRoute,canCover,legalLocalSenton,ws,replay,input,releaseLocalLandingCall,surgeInput,studio,runtimeBoundary,sampleControls}=env;';
const routes={ordinary:new Function('env','initial',dependencies+'\nlet cmd=initial;\n'+source.slice(start,end)+'\nreturn cmd;'),
 exhibition:new Function('env','initial',dependencies+'\n'+source.slice(exhibitionStart,exhibitionEnd)+'\nreturn cmd;')};

function exercise(route,opening,operation,fail=false){
 let clock=0;
 const liveness=createCombatLiveness({now:()=>clock}),faults=[],calls=[],receipts=[];
 const match={tick:opening?0:10,version:39,players:[{slot:0}],options:{venue:'dome'}};
 const boundary=createRuntimeBoundary(f=>faults.push(f),liveness.measureStage);
 const initial={act:'kick',pressId:71,history:[]};
 const visit=(name,cmd)=>{calls.push(name);if(name===operation){clock+=5000;if(fail)throw Error('controlled fault');}return cmd&&{...cmd,history:[...cmd.history,name]};};
 const env={gym:route==='exhibition'?{openRulesCard:true}:null,match,runtimeBoundary:boundary,ws:null,replay:null,
  nearest:()=>{visit('nearest');return {slot:1};},sampleControls:()=>boundary.stage('input',()=>visit('sample',initial)),
  releaseRopeFollowup:(_m,_p,_t,c)=>visit('rope',c),noteReservation:()=>{},
  localCombatCommand:(_m,_p,_t,c)=>visit('translation',c),venues:{dome:{}},earlyRunRoute:null,canCover:null,legalLocalSenton:null,
  input:{noteTranslation:(before,after)=>{visit('receipt');receipts.push([before.pressId,after.pressId,after.act]);}},
  releaseLocalLandingCall:(_m,_p,_t,c)=>visit('landing',c),surgeInput:(_m,c)=>visit('surge',c),studio:{surge:false}};
 liveness.matchActivity(match,true,clock);
 let output;
 const ok=boundary.run('animation-frame',()=>match,()=>{output=routes[route](env,initial);});
 return {ok,output,calls,receipts,faults,report:liveness.report(clock)};
}
for(const [route,operations,expected] of [['ordinary',['nearest','rope','translation','receipt','landing','surge'],['nearest','rope','translation','receipt','landing','surge']],['exhibition',['nearest','translation','receipt'],['sample','nearest','translation','receipt']]]){
 for(const opening of [true,false]){
  for(const operation of operations)test(`${route} ${opening?'opening':'active'} attributes ${operation} without changing ownership`,()=>{
   const r=exercise(route,opening,operation);
   assert.equal(r.ok,true);assert.deepEqual(r.calls,expected);assert.deepEqual(r.receipts,[[71,71,'kick']]);
   assert.equal(r.output.pressId,71);assert.equal(r.output.act,'kick');
   assert.deepEqual(r.output.history,route==='ordinary'?['rope','translation','landing','surge']:['sample','translation']);
   assert.equal(r.report[opening?'openingStages':'stages'].input.maxSelfMs,5000);
   assert.equal(r.report[opening?'openingStages':'stages'].other.maxSelfMs,0);
  });
  test(`${route} ${opening?'opening':'active'} translation faults retain input attribution`,()=>{
   const r=exercise(route,opening,'translation',true);
   assert.equal(r.ok,false);assert.equal(r.faults[0].stage,'input');assert.equal(r.faults[0].message,'controlled fault');
   assert.deepEqual(r.receipts,[]);
  });
 }
}
