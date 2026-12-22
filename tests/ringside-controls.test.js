// tests/ringside-controls.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {Input} from '../src/input.js';
import {attachCalls} from '../src/call-pad.js';
import {callPanel} from './call-pad-fixture.js';
import {createMatch,step} from '../src/simulation.js';
import {venues,moves} from '../src/league.js';
import {guardPolicy,defenseBadge} from '../src/guard-response.js';
import {exchangePaint,impactPaintGate} from '../src/combat-clock.js';
import {equipmentPolicy} from '../src/held-combat.js';
import {meshPolicy,fixtures} from '../src/support-map.js';

function controls(venue,seat){
 const m=createMatch({mode:'singles',ids:['chad','dale'],venue,seed:4096,guardPolicy,
   directRoutes:'ring-v2',equipmentPolicy,traversal:meshPolicy});
 const f=m.players[seat],p=m.players[1-seat],root=callPanel(true);
 const input=Object.assign(Object.create(Input.prototype),{active:()=>true,rules:()=>39,
   keys:{},held:new Set(),touches:new Map(),edges:[],guardTap:0,padButtons:[]});
 const paint=attachCalls(root,input);
 const tick=(other={})=>step(m,{[seat]:input.sample(f,39),[1-seat]:other});
 const show=()=>paint(m,f,p,{},null,false,true,true);
 const press=label=>{
   show();
   const index=root.buttons.findIndex(b=>!b.hidden && b.textContent===label);
   assert.ok(index>=0,label+' absent from '+root.buttons.filter(b=>!b.hidden).map(b=>b.textContent));
   assert.ok(root.buttons[index].hasAttribute('data-traversal'));
   input.push('call'+(index+1),performance.now());
   tick();
 };
 return {m,f,p,input,root,tick,show,press};
}

test('a short Guard survives queued input once, then releases before another unmodified action',()=>{
 for(const seat of [0,1]){
  const {m,f,p,input,tick}=controls('dome',seat);
  Object.assign(f,{x:0,z:0,angle:Math.PI/2});
  Object.assign(p,{x:1,z:0,angle:-Math.PI/2});
  input.captureGuard(10);
  assert.ok(input.pendingAction);
  for(let i=0;i<10;i++){
   tick(i===0?{act:'punch',pressId:1}:{});
   assert.ok(!input.pendingAction);
   if(i<6)assert.equal(defenseBadge(m,f),'Guard up');
  }
  assert.ok(m.events.some(e=>e.defender===seat&&['block','parry'].includes(e.outcome)));
  assert.ok(defenseBadge(m,f));
  for(let i=0;i<35;i++)tick();
  assert.equal(defenseBadge(m,f),'');
  input.push('punch',performance.now());
  input.captureGuard();
  assert.equal(input.sample(f,39).guard,false);
  assert.equal(input.sample(f,39).guard,true);
  input.push('kick',performance.now());
  assert.equal(input.sample(f,39).guard,false);
  assert.equal(input.sample(f,39).guard,false);
 }
});

test('local presentation retains the fist at contact or full reach without borrowing a room clock',()=>{
 for(const hit of [false,true]){
  const {m,f}=controls('dome',1);
  f.mode='attack';f.strikeKey='P';f.action='jab';f.hit=hit;
  f.age=Math.ceil(moves.jab.anticipationDuration*60);
  if(hit)m.events.push({attacker:1,t:m.tick,outcome:'block'});
  const pose=exchangePaint(m,null,null,moves,90,false,0,1/60);
  assert.equal(impactPaintGate(pose.hold,m,null,100,false,true,true),'wait');
  assert.equal(impactPaintGate(pose.hold,m,null,201,false,true,false),'clear');
  assert.equal(exchangePaint(m,{},null,moves,90,false,0,1/60),null);
  assert.equal(exchangePaint(m,null,{},moves,90,false,0,1/60),null);
  f.age++;m.tick++;
  assert.equal(exchangePaint(m,null,null,moves,90,false,0,1/60),null);
 }
});

test('the painted corner and ringside buttons launch one paid dive and land outside',()=>{
 const dives=['Elbow','Dive kick','Crossbody','Splash'];
 for(const venue of ['dome','turkey_dome'])for(const seat of [0,1])
 for(const [index,name] of dives.entries()){
  const {m,f,p,tick,press}=controls(venue,seat),v=venues[venue];
  const sx=seat?1:-1,sz=index%2?1:-1;
  Object.assign(f,{x:sx*(v.x-.35),z:sz*(v.z-.35)});
  Object.assign(p,{x:sx*(v.x+.9),z:f.z-sz*1.3,outside:true});
  press('Climb corner');
  assert.equal(f.mode,'perched');
  for(let i=0;i<20;i++)tick();
  const before=f.stamina;
  press('Ringside '+name.toLowerCase());
  assert.equal(f.airFrom?.toOutside,true);
  assert.equal(f.airFrom.fromOutside,false);
  assert.equal(f.stamina,before-moves[f.action].staminaCost);
  for(let i=0;i<140&&f.mode==='attack';i++)tick();
  assert.ok(f.outside);
  assert.equal(m.events.filter(e=>e.type==='dive-hit'&&e.slot===seat).length,1);
  assert.equal(m.events.filter(e=>e.type==='takeoff'&&e.slot===seat).length,1);
 }
});

test('named wall, cage and tree buttons climb only a free support on the reachable floor',()=>{
 for(const venue of ['yard','backstage','dome','turkey_dome','underground'])
 for(const site of fixtures(venue)){
  const {m,f,p,show,press,root,input}=controls(venue,0);
  Object.assign(f,{x:site.x,z:site.z+.72,outside:venues[venue].ring});
  show();
  const name='Climb '+site.kind;
  const idx=root.buttons.findIndex(b=>!b.hidden&&b.textContent===name);
  assert.ok(idx>=0,venue+' '+name);
  p.climb={kind:site.kind};
  assert.equal(input.resolveCall('call'+(idx+1)),undefined);
  delete p.climb;
  press(name);
  assert.equal(f.climb?.kind,site.kind);
  assert.equal(m.events.filter(e=>e.type==='climb').length,1);
 }
});

test('a painted dive cannot silently switch landing floors before a tap',()=>{
 const {f,p,show,press,tick,input,root}=controls('dome',0);
 Object.assign(f,{x:venues.dome.x-.35,z:venues.dome.z-.35});
 Object.assign(p,{x:f.x+1.35,z:f.z-1,outside:true});
 press('Climb corner');
 for(let i=0;i<20;i++)tick();
 show();
 assert.equal(root.buttons[0].textContent,'Ringside elbow');
 Object.assign(p,{x:f.x-1.35,outside:false});
 assert.equal(input.resolveCall('call1'),undefined);
 show();
 assert.equal(root.buttons[0].textContent,'Elbow');
 assert.equal(input.resolveCall('call1').act,'punch');
});

test('the highlighted contextual Action uses the revalidated climb command and clears on departure',()=>{
 const {f,input,root,show,tick}=controls('yard',1);
 const wall=fixtures('yard').find(s=>s.kind==='wall');
 Object.assign(f,{x:wall.x,z:wall.z+.71});
 show();
 assert.equal(root.buttons[0].textContent,'Climb wall');
 input.climbShortcut=()=>'call1';
 f.z+=2;
 input.push('action',performance.now());
 assert.equal(input.edges.length,0);
 f.z-=2;
 show();
 input.push('action',performance.now());
 tick();
 assert.equal(f.climb.kind,'wall');
});
