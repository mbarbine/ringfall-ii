// tests/contextual-motion-input.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {simpleCombatInput,simpleCombatControlAdvice} from '../src/simple-combat-input.js';
import {rushBook,rushRoute} from '../src/breakneck.js';
const m={version:39,tick:100,options:{mode:'singles'},objects:[]};
const f={slot:0,mode:'ready',x:0,z:0,angle:Math.PI/2,outside:false,stamina:100,hype:0,age:8,runTicks:0};
const p={slot:1,mode:'ready',x:1.3,z:0,outside:false,age:30};
const v={ring:true,x:5.75,z:4.25};
const dispatch=(a,b,edge,match=m,venue=v)=>simpleCombatInput(match,a,b,edge,venue,rushRoute);
const aliases={kung:'kick',smack:'punch',headbutt:'punch',fly:'jump',slam:'grapple',throw:'grapple'};
const diag=Math.SQRT1_2;

test('straight and diagonal deliberate strikes reach distinct authored sprint and airborne routes',()=>{
  for(const [actor,run,expected] of [
    [{...f,runTicks:12},true,['ridge_high_punch','canyon_hook','stampede_kick','scythe_sweep']],
    [{...f,mode:'jump',jumpRun:true},false,['thunder_high_punch','hawk_hook','switchback_kick','skyline_high_kick']],
  ]){
    let i=0;
    for(const act of ['punch','kick'])for(const [x,z] of [[1,0],[diag,diag]]){
      const raw=Object.freeze({act,x,z,run,pressId:++i});
      const cmd=dispatch(actor,p,raw);
      assert.equal(rushRoute(m,actor,p,cmd),expected[i-1]);
      assert.equal(cmd.pressId,raw.pressId);assert.equal(cmd.x,x);assert.equal(cmd.z,z);
      assert.ok(rushBook[expected[i-1]]);
    }
    for(const [x,z] of [[0,1],[-1,0],[-diag,diag]]){
      const raw={act:'kick',run,x,z,pressId:10};assert.equal(dispatch(actor,p,raw),raw);
    }
  }
});

test('perched aliases enter existing dives without stealing native controls or explicit guard',()=>{
  const actor={...f,mode:'perched'};
  for(const [act,alias] of Object.entries(aliases)){
    const raw=Object.freeze({act,x:diag,z:diag,pressId:12});
    assert.deepEqual(dispatch(actor,p,raw),{...raw,act:alias});
    for(const target of [{...p,outside:true},{...p,x:4.6},{...p,mode:'held'},{...p,eliminated:true}])
      assert.equal(dispatch(actor,target,raw),raw);
    assert.equal(dispatch(actor,p,raw,m,{ring:false}),raw);
    const guarded={...raw,guard:true};assert.equal(dispatch(actor,p,guarded),guarded);
    assert.equal(dispatch(actor,p,raw,{...m,objects:[{owner:0}]}),raw);
  }
  const catchEdge={act:'slam',pressId:15};
  assert.equal(dispatch({...actor,guardContact:{parry:true,t:95}},{...p,flight:{}},catchEdge),catchEdge);
  for(const act of ['punch','kick','grapple','jump','action','drag','prop','dodge','taunt']){
    const raw={act,pressId:7};assert.equal(dispatch(actor,p,raw),raw);
  }
  assert.deepEqual(simpleCombatControlAdvice(m,actor,p,{},v,undefined,undefined,rushRoute),
    {headbutt:'Elbow dive',smack:'Elbow dive',kung:'Diving kick',fly:'Dive',slam:'Splash',throw:'Splash'});
});

test('all twenty authored rush routes remain reachable through explicit commands',()=>{
  const moves=new Set();
  for(const airborne of [false,true])for(const cross of [false,true])for(const act of ['smack','kung','headbutt','fly'])for(const hype of [0,100]){
    const actor={...f,runTicks:12,mode:airborne?'jump':'ready',jumpRun:airborne,hype};
    const raw={act,run:true,x:cross?diag:1,z:cross?diag:0};
    assert.equal(dispatch(actor,p,raw),raw);
    const move=rushRoute(m,actor,p,raw);assert.ok(rushBook[move]);moves.add(move);
  }
  assert.equal(moves.size,Object.keys(rushBook).length);
});

test('26 player contexts x 16 actions x 9 directions x 8 opponent states preserve legal routing and physical identity',()=>{
  const contexts=[{}, {runTicks:12,run:true},{runTicks:12,run:true,stamina:0},
    {runTicks:12,run:true,guardContact:{t:95}},{rebound:12,run:true},{coast:12,speed:2},
    {mode:'jump',jumpRun:true},{mode:'jump',jumpRun:true,age:28},{mode:'jump',jumpRun:true,age:29},
    {mode:'jump',jumpRun:false},{mode:'perched'},{mode:'perched',outside:true},{mode:'perched',eliminated:true},
    {mode:'attack',target:1,hit:true,age:20,duration:40},{mode:'attack',target:1,hit:false},
    {mode:'grip',target:1},{mode:'held',target:1},{mode:'throw',target:1,age:43,duration:55},
    {mode:'thrown',target:1},{mode:'down'},{mode:'stun'},{mode:'dodge'},{mode:'ring-in'},
    {mode:'ring-out'},{mode:'caught'},{mode:'taunt'}];
  const actions=['punch','kick','grapple','headbutt','kung','smack','slam','drag','fly','throw','jump','action','dodge','corner','prop','taunt'];
  const directions=[[0,0],[1,0],[-1,0],[0,1],[0,-1],[diag,diag],[diag,-diag],[-diag,diag],[-diag,-diag]];
  const opponents=['ready','stun','attack','taunt','dodge','jump','down','held'];
  let count=0;
  for(const c of contexts)for(const act of actions)for(const [x,z] of directions)for(const mode of opponents){
    const actor=Object.freeze({...f,...c}),target=Object.freeze({...p,mode,target:0});
    const raw=Object.freeze({act,x,z,run:!!c.run,pressId:++count});
    const cmd=dispatch(actor,target,raw);
    assert.equal(cmd.pressId,raw.pressId);assert.ok(actions.includes(cmd.act));
    assert.ok(Number.isFinite(cmd.x)&&Number.isFinite(cmd.z));
    assert.deepEqual(dispatch(actor,target,raw),cmd);
    if(['kung','smack'].includes(cmd.act)&&cmd.act!==act&&actor.mode!=='throw')assert.ok(rushRoute(m,actor,target,cmd));
    if(actor.mode==='perched'&&Object.hasOwn(aliases,act)){
      const eligible=!actor.eliminated&&actor.outside===target.outside&&mode!=='held';
      assert.equal(cmd.act,eligible?aliases[act]:act);
    }
    if(actor.mode==='ready'&&actor.guardContact&&['kick','punch'].includes(act))assert.equal(cmd.act,act);
    const guarded=Object.freeze({...raw,guard:true});assert.equal(dispatch(actor,target,guarded),guarded);
  }
  assert.equal(count,29952);
});
