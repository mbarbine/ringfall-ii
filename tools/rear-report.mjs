// tools/rear-report.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {rearMoves,scenes,rearSequence,labelFor} from './rear-sequence.js';

const root='docs/evidence/',dir=root+'rendered/rear/';
const read=file=>fs.readFileSync(dir+file,'utf8');
const json=file=>JSON.parse(read(file));
const peak=(rows,k)=>Math.max(...rows.map(r=>r[k]));
const clips=[1,2,4,11,20];

export function buildRear(rows){
 const index=json('index.json'),before=json('before.json'),matrix=json('matrix.json');
 const rigs=json('rigs.json'),prior=json('previous.json');
 const entries=[...index,...before];
 assert.deepEqual(index.filter(x=>!x.cinema).map(x=>x.i),[...scenes.keys()]);
 assert.equal(index.filter(x=>x.cinema).length,11);
 assert.equal(before.length,9);
 assert.equal(matrix.outside.length,14);
 assert.equal(new Set(matrix.rows.flatMap(x=>x.ids)).size,23);
 assert.equal(new Set(matrix.rows.map(x=>[...x.ids,x.slot,x.id,x.route].join('/'))).size,396);
 for(const [n,{i,name,count,cinema}] of entries.entries()){
  const raw=read(name);
  assert.ok(raw.startsWith('rearViews.push('));
  const {run,frames}=JSON.parse(raw.slice(raw.indexOf('(')+1,raw.lastIndexOf(')')));
  const [,j,opts]=scenes[i];
  if(n<index.length){
   const now=rearSequence(rearMoves[j],{...opts,policy:'entry-only-v4'});
   assert.equal(JSON.stringify(run),JSON.stringify(now),name+' diverged from current simulation');
   if(i===19)assert.ok(run.events.some(e=>e.type==='buckles'));
   else if(i===6||i===7)assert.ok(!run.hit&&run.damage===0);
   else assert.ok(run.hit&&run.done>run.hit);
  }
  assert.equal(frames.length,count);
  assert.equal(new Set(frames.map(f=>f.tick+'/'+f.angle)).size,count);
  assert.ok(frames.every(f=>f.extent<1&&f.src.startsWith('data:image/jpeg;base64,')&&f.src.length>5000),name);
  if(cinema)assert.ok(frames.every((f,k)=>f.tick===frames[k^1].tick&&f.angle===(k%2?'Hard cam':'Ringside')));
 }
 for(const set of [rigs,prior]){
  assert.equal(new Set(set.map(r=>[r.i,r.slot,r.light].join('/'))).size,44);
  assert.ok(set.every(r=>Object.values(r).every(v=>typeof v!=='number'||Number.isFinite(v))));
 }
 for(const r of rigs){
  assert.ok(r.floor>=-2&&r.seam<45&&r.entry<25&&r.feet<390&&r.hands<260,JSON.stringify(r));
 }
 for(const i of clips){
  const raw=read('clip-'+i+'.js');
  const clip=JSON.parse(raw.slice(raw.indexOf('=')+1,raw.lastIndexOf(';')));
  const [,j,opts]=scenes[i];
  assert.equal(clip.start+clip.count-1,rearSequence(rearMoves[j],opts).hit+14);
  assert.ok(clip.src.startsWith('data:video/mp4;base64,')&&clip.src.length>10000);
 }
 const stats=[];
 for(const [j,id] of rearMoves.entries()){
  const row=rows.find(r=>r.ID===id),set=matrix.rows.filter(r=>r.id===id);
  const current=rigs.filter(r=>r.i===j),old=prior.filter(r=>r.i===j);
  assert.equal(set.length,132);
  assert.ok(set.every(x=>x.launch===44&&x.hit===set[0].hit&&x.ready===x.hit+168&&x.loss>0&&x.seam<=5));
  const direct=['Neutral or back','Forward','Left or right'][j];
  const check=['Check the bridge across the apron and the far boot on the rail','Check the far hand and shoulder separation on the taller receiver','Check the turning shoulder through the high rotation'][j];
  const time=set[0].hit-44;
  const move={id,name:labelFor(id),direct,check,time,loss:[Math.min(...set.map(x=>x.loss)),peak(set,'loss')]};
  stats.push(move);
  Object.assign(row,{Status:'Rear batch',Input:'Grab → Dodge → '+direct+' + Throw · or '+['Smack','Kung','Slam'][j],
   Starts:'132/132 at tick 44 · zero reserve after engagement',Impact:'132/132 hits · 22 pairs × both roles × 3 controls',
   Defense:'Reversal tested at release beside the table · no break',
   Timing:time+' flight ticks · 60 Hz',Recovery:'132/132 both ready at impact +168',
   Position:'19 switch ticks × both roles · button label matched every launch',
   Animation:'Dome · rendered Auto, Ringside and Hard cam',
   Reactions:'One fall per clean throw · '+move.loss.join('–')+' HP lost in open ring',
   Diversity:'Clean release, linked finish, interrupted follow-up and reversal',
   Physics:'Max wrist travel on entry '+peak(old,'entry')+' → '+peak(current,'entry')+' mm · four rig runs',
   Sequences:'Inside three → '+move.name+' · rear.html#'+id,
   Camera:'Three angles · check body overlap',SlowMotion:'60 Hz clip · quarter speed available',
   Cinematic:check,Environment:j?'Rope-side release · object landings open':'Seven object breaks × both roles · displaced bin miss',
   Next:check,Signoff:'Visual review open'});
 }
 const data={stats,scenes:scenes.map(([label,j])=>({label,j})),rigs,prior,index,before,clips,outside:matrix.outside};
 const scripts=[...entries.map(e=>e.name),'live.js',...clips.map(i=>'clip-'+i+'.js')];
 fs.writeFileSync(root+'rear.html',fs.readFileSync('tools/rear.html','utf8')
  .replace('/*DATA*/',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
  .replace('<!--scripts-->',scripts.map(name=>'<script src="rendered/rear/'+name+'"></script>').join('\n')));
}
