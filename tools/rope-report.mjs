// tools/rope-report.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {ropeScenes,ropeSequence} from './rope-sequence.js';
import {rideScenes,rideSequence} from './ride-sequence.js';
import {matrix} from './rope-matrix.mjs';
import {rides} from './ride-matrix.mjs';

const root='docs/evidence/';
const template=fs.readFileSync('tools/ropes.html','utf8');
function rigSummary(){
 const rows=JSON.parse(fs.readFileSync(root+'rendered/ride/rigs.json','utf8'));
 assert.equal(new Set(rows.map(r=>[...r.ids,r.slot,r.type].join('/'))).size,176);
 const summary={};
 for(const type of ['splash','slip','hold','guard']){
  const set=rows.filter(r=>r.type===type),mounted=type==='hold'||type==='guard';
  assert.equal(set.length,44);
  assert.equal(new Set(set.flatMap(r=>r.ids)).size,23);
  for(const r of set){
   assert.ok(r.frames===(mounted?46:42));
   assert.ok(r.heads>=250&&r.chests>=300&&r.hips>=250&&r.wrist<=350&&r.step<=225,JSON.stringify(r));
   if(mounted)assert.ok(r.load>0&&r.wrist<110);
   if(type==='hold'){
    const guard=rows.find(g=>g.type==='guard'&&g.slot===r.slot&&g.ids.join('/')===r.ids.join('/'));
    assert.ok(guard.load<r.load&&guard.load>0);
   }
  }
  summary[type]={heads:Math.min(...set.map(r=>r.heads)),wrist:Math.max(...set.map(r=>r.wrist)),
   load:[Math.min(...set.map(r=>r.load)),Math.max(...set.map(r=>r.load))]};
 }
 return summary;
}
function gallery(kind,scenes,sequence,trials,previous){
 const ride=kind==='ride',dir=root+'rendered/'+kind+'/';
 const read=p=>fs.readFileSync(dir+p,'utf8'),json=p=>JSON.parse(read(p));
 const index=json('index.json'),before=json('before.json');
 assert.deepEqual(index.map(e=>e.i),[...scenes.keys()]);
 assert.deepEqual(before.map(e=>e.i),previous);
 assert.equal(new Set(trials.flatMap(x=>x.ids)).size,23);
 assert.deepEqual(json('matrix.json'),JSON.parse(JSON.stringify(trials)));
 const entries=[...index,...before];
 for(const {i,file,count} of entries){
  const raw=read(file);
  assert.match(raw,/^ropeViews\.push\(/);
  const {run,frames}=JSON.parse(raw.slice(raw.indexOf('(')+1,raw.lastIndexOf(')')));
  assert.equal(count,frames.length);
  assert.ok(count>0&&run.done&&frames.at(-1).t===run.done);
  assert.equal(new Set(frames.map(f=>f.t+'-'+f.angle)).size,count);
  const auto=frames.filter(f=>f.angle==='Auto');
  for(const f of frames){
   assert.ok(f.src.startsWith('data:image/jpeg;base64,')&&f.src.length>1500);
   assert.ok(f.extent>=0&&f.extent<1&&Number.isFinite(f.gap));
   assert.ok(auto.some(a=>a.t===f.t));
  }
  if(file.startsWith('old-'))continue;
  const opts=scenes[i][1];
  const expected=sequence(ride?opts:{...opts,policy:'entry-only-v5'});
  assert.equal(JSON.stringify(run),JSON.stringify(expected),file);
  for(const e of [...run.events,...run.pressure??[]]){
   if(e.tick>25)assert.ok(auto.some(f=>f.t===e.tick),file+' at '+e.tick);
  }
 }
 if(!ride){
  const js=read('live.js'),live=JSON.parse(js.slice(js.indexOf('=')+1,js.lastIndexOf(';')));
  assert.ok(live.frames.length>=3&&live.travel>1&&live.press.tick<live.contact&&live.src.startsWith('data:image/png;base64,'));
  entries.push({file:'live.js'});
 }
 const scripts=entries.map(({file})=>'<script src="rendered/'+kind+'/'+file+'"></script>').join('\n');
 const data={ride,index,before,rigs:rigSummary(),trials:trials.length,names:scenes.map(([name])=>name)};
 fs.writeFileSync(root+kind+'.html',template.replace('/*DATA*/',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
  .replace('<!--scripts-->',scripts));
 console.log(kind,trials.length,'runs',index.reduce((n,e)=>n+e.count,0),'current',before.reduce((n,e)=>n+e.count,0),'baseline');
}
export function buildRopes(rows){
 const runs=matrix(),mounted=rides();
 gallery('ropes',ropeScenes,ropeSequence,runs,[0,4,6,9]);
 gallery('ride',rideScenes,rideSequence,mounted,[2,3,5]);
 const row=id=>rows.find(r=>r.ID===id);
 const shared={Status:'Rope batch',Animation:'Dome · Auto, Corner and Crane contact samples',
  Camera:'Check post occlusion and the recovery from overhead',SlowMotion:'Stepped samples · gaps between captures',
  Cinematic:'Inspect shoulder contact and landing from both sides',Signoff:'Visual review open'};
 Object.assign(row('whip'),shared,{Input:'Front grip → Run + Grab or guarded shortcut 1',
  Starts:'352/352 releases · tick 30',Impact:'176/176 rope contacts · 176/176 corner arrivals · no whip damage',
  Defense:'Return with Punch or Kick · Guard cancels a pending return',
  Timing:'Long side 82 · short side 72 · pads 95',Recovery:'Both ready 146 on no return · 175 after early Kick',
  Position:'22 contrast pairs × two seats × eight outcomes',Reactions:'Rope compression, spring, arm spread',
  Diversity:'Unanswered, hit, guarded, canceled and exhausted returns',Physics:'5.8 m/s travel · one movement step per tick',
  Sequences:'Whip → rebound · whip → charge · ropes.html#whip',Environment:'Rope or pads · Dome',
  Next:'Check moving targets and oblique rebounds'});
 Object.assign(row('corner_smash'),shared,{Input:'Corner whip → Punch or Kick at the pads',
  Starts:'176/176 charges · tick 112',Impact:'88/88 clean hits · 44 slips · 44 checks',
  Defense:'Dodge to stop short at 119–165 or slip at 166–185 in the long fixture',
  Timing:'76 ticks to impact · 12 ticks to brake',Recovery:'Ready 371 clean · 236 slip · 233 check',
  Position:'Separate rope lanes · pin in range after clean recovery',Reactions:'Landing, attacker recoil, post crash, check',
  Diversity:'Both strikes and both defensive branches in 44 orders',Physics:'28 tick descent · 18 tick recoil',
  Sequences:'Front or rear → pads → splash · ropes.html#corner_smash',Environment:'Slip costs attacker 4 HP · check costs neither',
  Next:'Review late slip arm clearance, side cameras and a moving referee'});
 row('rebound').Sequences+=' | Whipped return · 44 hits, 44 blocks, 44 cancellations, 44 exhausted · ropes.html#rebound';
 row('mount').Sequences+=' | Open Rules · 528 runs across 12 situations · ride.html#mount';
 row('mount').Diversity+=' · Clean, covered, pressure, release, reversal and four-tick follow-up';
}
