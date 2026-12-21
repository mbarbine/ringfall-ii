// tools/aerial-report.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {calls,aliases,situations} from './aerial-sequence.js';
import {checkAerial} from './aerial-matrix.mjs';
import {fighters} from '../src/league.js';

const root='docs/evidence/',dir=root+'rendered/aerial/';
const read=p=>fs.readFileSync(dir+p,'utf8'),json=p=>JSON.parse(read(p));
const matrix=json('matrix.json'),rigs=json('rigs.json'),index=json('index.json');
const cases=Object.values(matrix).flatMap(Object.values);
const attempts=cases.reduce((n,r)=>n+r.attempts,0);
assert.equal(attempts,1452);
assert.ok(cases.every(r=>!r.failures.length&&r.attempts===44&&r.started===44&&r.recovered===44));
const views=index.map(({id,name,scenario,cinema,frames})=>{
 const raw=read(name),view=JSON.parse(raw.slice(raw.indexOf('(')+1,raw.lastIndexOf(')')));
 assert.equal(view.run.id,id);
 assert.equal(view.run.scenario,scenario);
 assert.equal(view.cinema,cinema);
 checkAerial(view.run);
 assert.equal(view.frames.length,frames);
 assert.ok(view.frames.every(f=>f.src.startsWith('data:image/jpeg')&&f.extent<=1));
 return view;
});
const notes={
 aerial:['Chest rolls across the defender, arms spread on descent','Watch the hip release and contact across the legs of the shortest defender.'],
 aerial_kick:['Boot drives into the chest, torso folds and the landing leg bends','Inspect the short boot-to-shin distance on low targets for overlap.'],
 aerial_elbow:['Shoulder and elbow lead, the receiver rolls and braces','Inspect the final elbow approach on the mat and the rope crossing after a guard.'],
 frog_splash:['Wide chest load with the largest forward fold','Check deep chest overlap on smaller standing receivers and verify arm clearance.']
};
const max=(rs,key)=>Math.max(...rs.map(r=>r[key]));
const span=(rs,key)=>Math.min(...rs.map(r=>r[key]))+'–'+max(rs,key)+' mm';
const percent=(n,d)=>n+'/'+d+' ('+(100*n/d).toFixed(1)+'%)';
const wear=v=>max(v.frames,'wear');
export function airRow(row){
 const id=row.ID,group=matrix[id],clean=group.standing;
 const clips=views.filter(v=>v.run.id===id);
 const normal=clips.filter(c=>!c.cinema);
 const sample=normal.find(c=>c.run.scenario==='standing'),run=sample.run;
 const worn=normal.find(v=>v.run.scenario==='worn');
 for(const s of situations){
  const v=normal.find(v=>v.run.scenario===s);
  assert.ok(v,id+' '+s);
  if(['guard','evade'].includes(s))assert.equal(wear(v),0);
 }
 assert.ok(wear(worn)>wear(sample)&&worn.run.damage>run.damage);
 assert.equal(clips.filter(c=>c.cinema).length,2);
 const standing=rigs.filter(r=>r.id===id&&r.scenario==='standing');
 const down=rigs.filter(r=>r.id===id&&r.scenario==='down');
 const low=['aerial','aerial_kick'].includes(id);
 for(const rs of [standing,down]){
  assert.equal(new Set(rs.map(r=>r.owner+'/'+r.receiver)).size,44);
  for(const k of ['owner','receiver'])assert.deepEqual(new Set(rs.map(r=>r[k])),new Set(Object.keys(fighters)));
  assert.ok(rs.every(r=>r.minClearance>=0&&r.peakStep<350&&
   (low&&rs===down?r.legGap<=325:r.gap<=400)),id);
 }
 const alias=aliases[id]?' or '+aliases[id]:'';
 return {...row,Status:'Aerial batch',Input:'Corner → '+calls[id]+alias+' at perch',
  Starts:percent(clean.started,clean.attempts),Impact:percent(clean.hits,clean.attempts),
  Defense:group.guard.blocks+' guards · '+group.guard.damageRange.join('–')+' chip HP · '+group.evade.misses+' clean evades, no defender damage',
  Timing:'Tick '+run.takeoff+' → '+run.hit+' · '+run.damage+' HP including landing',
  Recovery:'Ready ticks '+run.ready+' / '+run.recovered+' · both ready in '+clean.recovered+' standing runs',
  Position:'Standing torso '+span(standing,'gap')+' · down '+(low?'leg '+span(down,'legGap'):'torso '+span(down,'gap'))+' · center distances',
  Animation:clips.reduce((n,c)=>n+c.frames.length,0)+' stills and one continuous clip',
  Reactions:notes[id][0]+' · standing chest descends '+span(standing,'drop'),
  Diversity:'Standing, down, worn body, guard, evade and concrete · 44 pair directions · other injuries open',
  Physics:'Constrained limb response and light rig follow-through · peak pelvis step '+max([...standing,...down],'peakStep')+' mm',
  Injury:'Peak wear input '+wear(sample)+' → '+wear(worn)+' · fresh vs worn HP loss '+clean.damageRange.join('–')+' vs '+group.worn.damageRange.join('–'),
  Crowd:'Isolated heat '+run.heat+' · audience timing and audio open',
  SlowMotion:'Local contact '+run.rate+'× → 1× in eight ticks · source clip at fixed 60 Hz',
  Environment:'Canvas and concrete · '+group.floor.hits+' ringside hits · prop collisions open',
  Camera:'Auto plus Ringside and Hard cam · heads and pelvises in frame · rope occlusion open',
  Lighting:'Dome · Performance and Cinema sampled · second venue simulation only',
  Shading:'Wear shader sampled · skin, hair and shadow review open',
  Cinematic:'Review continuous descent, leg clearance and return to stance at 1× and ¼×',
  Sequences:'Perch → '+calls[id]+alias+' → '+id+' · direction + '+calls[id]+' → '+(id==='aerial'?'frog_splash':id)+' · shared contest and descent',
  Next:notes[id][1]};
}
export function buildAir(rows){
 const moves=rows.filter(r=>r.Status==='Aerial batch');
 assert.equal(moves.length,4);
 const files=['before.js','keyboard.js',...index.map(r=>r.name),...moves.map(r=>r.ID+'.js')];
 const data={moves,matrix,attempts,rigs:rigs.length,frames:index.reduce((n,r)=>n+r.frames,0)};
 const html=fs.readFileSync('tools/aerial.html','utf8')
  .replace('/*DATA*/',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
  .replace('<!--scripts-->',files.map(f=>'<script src="rendered/aerial/'+f+'"></script>').join('\n'));
 fs.writeFileSync(root+'aerial.html',html);
 console.log(data.attempts,'attempts',data.rigs,'rig samples',data.frames,'frames');
}
