// tests/combo-coach-selector.test.js — component fixtures, not native gameplay.
import test from 'node:test';
import assert from 'node:assert/strict';
import {expandedComboBook,extensionRecipes,chooseComboFinish} from '../src/modern-combo-catalog.js';
import {playableComboRoutes} from '../src/combo-routes.js';
// Current modernRecipes from impact.js ea00927b7a8530826f100a1e9f943aebed99cb15.
const base={PPPPPP:{name:'SIX PACK',move:'uppercut'},PPPPPK:{name:'SKYLINE FLYING KNEE',move:'flying_knee_strike'},PPK:{name:'ONE-TWO BOOT',move:'front_kick'},PKPP:{name:'RIB RATTLE',move:'shovel_hook'},PKPK:{name:'CYCLONE ROUNDHOUSE',move:'spinning_roundhouse'},KPPK:{name:'SWITCH SNAP BOOT',move:'switch_kick'},PPPPK:{name:'FIVE STAR',move:'spin_side_kick'},PPPK:{name:'SHINING WIZARD RUSH',move:'shining_wizard_kick'},KPK:{name:'CYCLONE COMBO',move:'question_mark_kick'},PKK:{name:'LEAPING PISTON BOOT',move:'jumping_front_kick'},KKP:{name:'CHOP AND CROSS',move:'rail_cross'},KKKK:{name:'TORNADO HEEL SPLIT',move:'tornado_heel_kick'},KPPP:{name:'PRISM DRIVE',move:'right_hook'},KKKP:{name:'HALO UPPERCUT',move:'uppercut'}};
const book=expandedComboBook(base);
// Costs read from current catalog.json da5ba4b4cce9e5df5c84c65db5187141c47c9081 and league.js 89249c94b30c34db699e30c7dd96de0fc22fc000.
const costs={uppercut:15,flying_knee_strike:20,front_kick:14,shovel_hook:8,spinning_roundhouse:20,switch_kick:16,spin_side_kick:19,shining_wizard_kick:20,question_mark_kick:17,jumping_front_kick:19,rail_cross:7,tornado_heel_kick:19,right_hook:9,hook_kick:16,jumping_roundhouse:20,rolling_thunder_kick:20,roundhouse_high:20,stiff_arm:13,step_kick:9,switch_low_kick:9,check_hook:8,corkscrew_uppercut:11,return_sweep_kick:10,heel_drop_kick:17,wheel_kick:14,return_high_cross:5,inside_reap_kick:15,pendulum_high_kick:13};
const moves=Object.fromEntries(Object.entries(costs).map(([id,staminaCost])=>[id,{id,staminaCost}]));
// Actual catalog fields for four retained kick finishers. These four follow the
// source reachLimit branches in exchange.js b74b1d0549318d7a2b9f5cbe4de20539ee6b7a06.
for(const [id,minimumRange,maximumRange] of [['hook_kick',.25,2.2],['jumping_roundhouse',.4,2.55],['rolling_thunder_kick',.3,2.4],['roundhouse_high',.4,2.55]])Object.assign(moves[id],{minimumRange,maximumRange,category:'heavy',animationKey:'kick'});
Object.assign(moves.stiff_arm,{minimumRange:0,maximumRange:2.3,category:'heavy',animationKey:'jab'});
const reachLimit=move=>move.animationKey!=='kick'?move.maximumRange:/high|roundhouse|hook/.test(move.id)?.97:1.12;
const cases=[['PKPKK','hook_kick',16],['PPPKK','jumping_roundhouse',26],['PPKKK','rolling_thunder_kick',20],['PPPPKK','roundhouse_high',20]];
const make=(code,seat,stamina,range)=>({m:{version:39,tick:90},f:{slot:seat,x:0,z:0,mode:'ready',stamina,outside:false,combo:{code:code.slice(0,-1),target:1-seat,until:100}},p:{slot:1-seat,x:range,z:0,mode:'ready',outside:false}});
const result=(code,recipe,f,p)=>chooseComboFinish({code,base:recipe,f,p,input:{act:code.endsWith('K')?'kick':'punch'},moveFor:id=>moves[id],matchesButton:(id,button)=>button==='kick'?moves[id]?.animationKey==='kick':['jab','heavyStrike'].includes(moves[id]?.animationKey),reachLimit,zoneFor:()=> 'head'});
const offered=(m,f,p,code,recipes=book,check=true)=>playableComboRoutes(m,f,p,recipes,moves,()=>false,check?((c,r)=>result(c,r,f,p)):undefined)?.choices.some(c=>c.code===code)??false;
for(const [code,id,reserve] of cases)for(const seat of [0,1]){
 for(const [label,stamina,range] of [['eligible',reserve,1.2],['range',100,3.0],['nominal cost or reserve below eligibility',reserve-.01,1.2],['below minimum range',100,.1]])test(`${id} seat ${seat} ${label}`,()=>{
  const {m,f,p}=make(code,seat,stamina,range);
  const authority=result(code,extensionRecipes[code],f,p)===id;
  assert.equal(authority,label==='eligible');
  assert.equal(offered(m,f,p,code),authority,'coach must agree with shared immediate selector');
 });
}
for(const seat of [0,1])test(`jumping reserve and short-gap boundaries seat ${seat}`,()=>{
 for(const [stamina,range,expected] of [[20,1.2,false],[25.99,1.2,false],[26,1.2,true],[100,.94,false],[100,.95,true],[100,1.52,true],[100,1.521,false]]){
  const code='PPPKK',{m,f,p}=make(code,seat,stamina,range);
  assert.equal(result(code,extensionRecipes[code],f,p)===extensionRecipes[code].move,expected);
  assert.equal(offered(m,f,p,code),expected);
 }
});
// Scope protection: ordinary recipes never invoke the new callback; longer
// prospective routes are still suggestions and the old no-callback API is intact.
test('ordinary guidance unaffected by local immediate selector',()=>{
 const {m,f,p}=make('KPK',0,100,1.1);let calls=0;
 const before=playableComboRoutes(m,f,p,base,moves,()=>false);
 const after=playableComboRoutes(m,f,p,base,moves,()=>false,()=>{calls++;return false});
 assert.deepEqual(after,before);assert.equal(calls,0);
});
test('multi-step suggestions and old callers keep existing behavior',()=>{
 const {m,f,p}=make('PPPKK',0,100,3.0);const prefix={...f,combo:{...f.combo,code:'PPP'}};
 const before=playableComboRoutes(m,prefix,p,book,moves,()=>false);
 const after=playableComboRoutes(m,prefix,p,book,moves,()=>false,()=>false);
 assert.deepEqual(after,before);assert.equal(offered(m,f,p,'PPPKK',book,false),true);
});

// The fifth retained route ends with Punch rather than Kick.
for(const seat of [0,1])test(`Railway Clothesline reserve and range seat ${seat}`,()=>{
 for(const [stamina,range,expected] of [[12.99,1.2,false],[13,1.2,true],[100,2.3,true],[100,2.301,false]]){
  const code='PKPPP',{m,f,p}=make(code,seat,stamina,range);
  assert.equal(result(code,extensionRecipes[code],f,p)==='stiff_arm',expected);
  assert.equal(offered(m,f,p,code),expected);
 }
});
