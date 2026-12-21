// tools/clinch-report.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {arcs} from '../src/infighting.js';
import {fighters} from '../src/league.js';
import {clinchSequence,calls} from './clinch-sequence.js';
import {matrix} from './clinch-matrix.mjs';

const root='docs/evidence/',dir=root+'rendered/clinch/';
const read=name=>fs.readFileSync(dir+name,'utf8');
const json=name=>JSON.parse(read(name));
const films=['tie_headbutt','clinching_knee','short_hook'];
const cue={
 tie_headbutt:'Watch the forehead advance from the collar. Compare the guarded contact with the unprotected head.',
 collar_slap:'Check the short backswing. Select Block → Escape and inspect tick 40 for the near rope.',
 clinching_knee:'Check the rising knee against the abdomen. In Cinema, compare the planted boot with the lifted boot.',
 short_hook:'Follow the elbow through the body shot. The longer sequence links a knee and headbutt into a powerslam.',
 tie_knee:'Compare Thomas attacking Chelsea in Auto. In Cinema, step between angles at tick 41 to see past the near shoulder.',
 gate_palm:'Look for an open palm at cheek height. Check whether the far arm stays on the collar.',
 lotus_knee:'Check the inward path of the knee, then the height of the receiver’s chest as it folds.',
 volta_hook:'Follow the outside arc of the fist and the direction of the receiver’s head turn.',
 meia_knee:'Follow the wide chamber and hip turn. The near arm can hide the knee at impact.',
 frame_cross:'Check that the hand crosses to the body and the receiver bends through the waist.',
 anchor_knee:'Look at the low chamber and the smaller body reaction after a block.',
 yard_upper:'Follow the taller fighter’s hand from below the shoulder to chin height. Inspect the guard in Cinema.',
 piston_knee:'Check the short receiver’s waist and the raised knee for overlap. The joint spacing is particularly tight here.'
};
const keys={kung:'Kung (Knee)',smack:'Smack',headbutt:'Headbutt'};
const command=id=>keys[calls[id]]??calls[id].replace(/^\w/,x=>x.toUpperCase());
const peak=(set,key)=>Math.max(...set.map(r=>r[key]));

export function buildClinch(rows){
 const index=json('index.json'),history=json('before.json'),current=json('rigs.json'),before=json('previous.json');
 const {examples,roster}=json('matrix.json');
 assert.equal(examples.length,104);
 assert.equal(roster.length,484);
 for(const role of [0,1]){
  const participants=new Set(roster.map(r=>r.ids[role===0?r.slot:1-r.slot]));
  assert.equal(participants.size,23);
 }
 assert.deepEqual({examples,roster},matrix());
 assert.equal(index.length,45);assert.equal(history.length,13);
 assert.equal(current.length,roster.length+4*Object.keys(arcs).length);
 assert.equal(before.length,current.length);
 const samples=[];
 for(const [i,r] of current.entries()){
  const old=before[i];
  for(const key of ['move','ids','slot','light','reduced','block','call'])assert.deepEqual(old[key],r[key]);
  for(const k of ['gap','hip','travel','hand','rest','entry','recoil'])
   assert.ok(Number.isFinite(r[k])&&Number.isFinite(old[k]),JSON.stringify(r));
  assert.ok(r.entry<12 && r.rest<15 && r.hip<90 && r.travel<110 && r.hand<210,r.move);
  if(!r.block&&arcs[r.move].knee)assert.ok(r.gap>=145&&r.gap<=215,JSON.stringify(r));
  const fixedCount=current.length-roster.length;
  if(i>=fixedCount){
   const s=roster[i-fixedCount];
   assert.deepEqual([s.ids,s.slot,s.move,s.input],[r.ids,r.slot,r.move,calls[r.call]]);
  }
 }
 const prior={};
 for(const [i,item] of [...index,...history].entries()){
  const raw=read(item.name);
  const view=JSON.parse(raw.slice(raw.indexOf('(')+1,raw.lastIndexOf(')')));
  const {run,frames}=view;
  assert.deepEqual(run,clinchSequence(item.id,item.opts));
  assert.equal(run.beats[0].move,item.id);
  assert.equal(view.cinema,item.cinema);
  assert.equal(frames.length,item.frames);
  assert.ok(frames.every(f=>f.src.startsWith('data:image/jpeg;base64,')&&f.extent<1&&f.src.length>5000));
  assert.ok(frames.some(f=>f.tick===run.events[0].t));
  const ticks=frames.map(f=>[f.angle,f.tick]);
  if(item.cinema){
   const angles=['Ringside','Hard cam'];
   if(item.opts.slot===1)angles.push('Corner','Apron','Crane');
   assert.deepEqual(ticks,[0,4].flatMap(d=>angles.map(a=>[a,run.events[0].t+d])));
  }
  if(i<index.length)samples.push(ticks);
  else{
   const match=index.findIndex(x=>x.id===item.id&&x.cinema===item.cinema&&JSON.stringify(x.opts)===JSON.stringify(item.opts));
   assert.ok(match>=0);assert.deepEqual(ticks,samples[match]);
   prior[match]=i;
  }
 }
 const moves=[];
 for(const [id,arc] of Object.entries(arcs)){
  const row=rows.find(r=>r.ID===id);
  const trials=roster.filter(s=>s.move===id),set=current.filter(s=>s.move===id),old=before.filter(s=>s.move===id);
  const clean=set.find(x=>!x.block),guard=set.find(x=>x.block);
  const fixed=examples.filter(x=>x.id===id);
  assert.equal(fixed.length,8);assert.ok(trials.length>0);
  assert.ok(clean.recoil>guard.recoil);
  const cinema=index.filter(x=>x.id===id&&x.cinema);
  assert.ok(cinema.some(x=>!x.opts.block),id+' needs a clean Cinema sample');
  const landed=trials.filter(t=>t.loss>0&&t.slam==='dockyard_powerslam'&&t.recovered>t.release).length;
  assert.equal(landed,trials.length);
  const coverage=landed+'/'+trials.length;
  const steps='Grab → '+command(id)+' → Slam';
  const comparison=['entry','travel','hip','hand','rest'].map(k=>[k,peak(old,k),peak(set,k)]);
  const position=arc.knee?'Knee to torso axis':id==='tie_headbutt'?'Head to head':arc.zone==='head'?'Wrist to head':'Wrist to torso axis';
  const detail=position+' in the first pairing · '+clean.gap+' mm free · '+guard.gap+' mm to guard wrist';
  Object.assign(row,{Status:'Clinch batch',Input:steps+' · facing relative · '+fighters[clean.ids[clean.slot]].name,
   Starts:coverage+' roster selections · 2 early inputs start at tick 11',
   Impact:coverage+' clean contacts · 4/4 guarded samples blocked',
   Defense:'Both seats · Guard then Guard + Grab at +1, Grab at +16 · no HP loss',
   Timing:arc.contact+' ticks to '+arc.zone+' · next command at +'+arc.release+' · blocked recovery ends at +'+(arc.contact+17),
   Recovery:coverage+' zero-reserve slams reached both ready · post-block counter ends at +16',
   Position:detail,Animation:'Playwright · windup, contact, reaction and release',
   Reactions:'Head travel through +6 · '+clean.recoil+' mm hit / '+guard.recoil+' mm guard',
   Diversity:'Hit, caught-arm escape and rear reversal · '+trials.length+' directional matchups',
   Physics:'Largest entry step '+peak(set,'entry')+' mm · wrist '+peak(set,'hand')+' mm/tick',
   Sequences:'Clean hit → Slam · Block → Reverse or Escape · clinch.html#'+id,
   Injury:arc.zone==='head'?'Head wear signal captured · visible marks need repeated contact':'Body response captured · visible injury review open',
   Camera:id==='tie_knee'?'Auto · Ringside · Hard cam · Corner · Apron · Crane':'Auto · Ringside and Hard cam samples',
   SlowMotion:films.includes(id)?'Quarter-speed review film · live timing open':'Sampled ticks · live timing open',
   Cinematic:'Review overlap and clearance',Environment:'Dome · center ring only',
   Next:cue[id],Signoff:'Visual review open'});
  moves.push({id,name:row.Move,steps,cue:cue[id],comparison,detail,contact:arc.contact,release:arc.release,
    count:trials.length,hit:clean.recoil,guard:guard.recoil});
 }
 const people=Object.fromEntries(Object.entries(fighters).map(([id,{name,physics}])=>
  [id,{name,height:physics.standingHeightM,mass:Math.round(physics.massKg)}]));
 const data={moves,people,current,views:index.length,prior,films};
 const scripts=[...index,...history].map(x=>x.name).concat('live.js',...films.map(id=>id+'.js'));
 for(const file of scripts)assert.ok(fs.statSync(dir+file).size>1000);
 fs.writeFileSync(root+'clinch.html',fs.readFileSync('tools/clinch.html','utf8')
  .replace('/*DATA*/',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
  .replace('<!--scripts-->',scripts.map(name=>'<script src="rendered/clinch/'+name+'"></script>').join('\n')));
}
