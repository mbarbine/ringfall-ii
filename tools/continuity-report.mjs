// tools/continuity-report.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {fighters} from '../src/league.js';
import {continuitySequence,returns,targets} from './continuity-sequence.js';
import {pairs} from './ground-matrix.mjs';

const root='docs/evidence/', dir=root+'rendered/continuity/';
const read=name=>fs.readFileSync(dir+name,'utf8'),json=name=>JSON.parse(read(name));
const films=['tide_side_toss','return_sweep_kick','table'];
const cues={
 tide_side_toss:'Watch the shoulders turn through the pickup and the last quarter turn before the mat.',
 return_sweep_kick:'Follow the interrupted boot. Compare the check with the worn runner’s reel.',
 check_hook:'Compare the short counter striker’s reach with the tall runner’s head height.',
 arm_drag:'Check the leading wrist, the far elbow and the shoulder roll.',
 eagle_suplex:'Check the arch and the inverted head path. The fastest hip travel in this batch still occurs here.',
 crater_spinebuster:'Watch the load pass from the hands to the shoulder and then the canvas.',
 table:'The board opens before ground contact. The receiver is still descending on the impact tick.',
 rail:'Watch the lower boot at ticks 58–66, then the release as the barricade folds.',
 chair:'Compare the first four lift samples and the chair’s position as the back lands.',
 steps:'Check the edge nearest the spine and the separation between the steps and the apron.',
 bin:'Follow the crushed bin beside the hip and check the hand clearance.',
 speakerLeft:'Watch the falling speaker and check the landing from the elevated angle.',
 pallet:'Check the plank split against the back and shoulder positions.'
};
function loadView({name,id,opts,cinema,frames}){
 const text=read(name);
 assert.ok(text.startsWith('continuityViews.push('));
 const view=JSON.parse(text.slice(text.indexOf('(')+1,text.lastIndexOf(')')));
 assert.deepEqual(view.run,continuitySequence(id,opts),name);
 assert.equal(view.cinema,cinema);
 assert.equal(view.frames.length,frames);
 assert.ok(view.frames.every(f=>f.extent<=1 && f.src.startsWith('data:image/jpeg;base64,')),name);
 return view;
}
const key=r=>[r.id,...r.ids,r.slot,r.light,r.reduced,r.worn].join('/');
const peak=(list,k)=>Math.max(...list.map(r=>r[k]));
export function buildContinuity(rows){
 const index=json('index.json'),history=json('before.json'),views=index.map(loadView);
 const current=json('rigs.json'),prior=json('prior.json');
 assert.equal(current.length,400);
 assert.deepEqual(current.map(key),prior.map(key));
 assert.equal(new Set(current.map(key)).size,400);
 assert.ok(current.every(r=>r.low>=-3 && r.peak<280 && r.landing<240));
 for(const [i,v] of history.map(loadView).entries()){
  assert.deepEqual(v.run,views[i].run);
  const ticks=u=>u.frames.map(f=>[f.tick,f.angle]);
  assert.deepEqual(ticks(v),ticks(views[i]));
 }
 const moves=[],links={};
 for(const id of [...returns,...targets]){
  const prop=targets.includes(id);
  const entry=views.find(v=>v.run.id===id).run;
  const broken=entry.events.find(e=>e.type==='break');
  const code=prop?broken.id:id;
  const row=rows.find(r=>r.ID===code);
  assert.ok(row,code);
  const group=m=>m.filter(r=>r.id===id&&!r.light&&!r.reduced&&!r.worn);
  const set=group(current),old=group(prior);
  assert.equal(set.length,prop?4:pairs.length*2);
  const hit=entry.events.find(e=>e.result==='hit');
  assert.ok(hit&&hit.loss>0);
  if(prop){
   assert.equal(broken.prop,id);
   assert.equal(hit.id,'crater_spinebuster');
   row.Status='Collision sample';
   row.Input='At ringside · Grab → Down + Slam into '+id+' · conditional landing';
   row.Starts='4/4 controlled throws · 2 size pairs × 2 seats';
   row.Impact='4/4 breaks at the fixture starting distance · no open-play rate';
   row.Timing='Break tick '+broken.t+' · throw receipt '+hit.t;
   row.Recovery='Both returned to ready in all four trials';
   row.Environment='Dome · '+id+' · matched break and throw events';
   row.Animation='Rendered from load through impact · inspect clearance';
   row.Reactions='Material response on full and light rigs · reduced-motion check';
   row.Next='Vary approach angle, miss distance and concurrent traffic';
  }
  row.Physics+=' · Batch 5 max hip '+peak(set,'peak')+' mm/tick · boot '+peak(set,'feet')+' mm/tick';
  row.Sequences+=' · continuity.html#'+id;
  row.Position+=' · '+set.length+' paired checks';
  const comparisons=['peak','head','turn','feet','landing',set[0].gap===null?'seam':'gap']
   .map(k=>[k,peak(old,k),peak(set,k)]);
  moves.push({id,name:prop?row.Move.replace(' Crash Through',''):row.Move,
   code,steps:row.Input,cue:cues[id],comparisons,checks:set.length});
  links[code]=id;
 }
 const people=Object.fromEntries([...new Set(current.flatMap(r=>r.ids))].map(id=>{
  const {name,physics}=fighters[id];
  return [id,{name,height:physics.standingHeightM,mass:Math.round(physics.massKg)}];
 }));
 const data={moves,people,current,views:index.length,history:history.length,films};
 const files=[...index,...history].map(r=>r.name).concat('slam.js','live.js',...films.map(id=>id+'.js'));
 fs.writeFileSync(root+'continuity.html',fs.readFileSync('tools/continuity.html','utf8')
  .replace('/*DATA*/',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
  .replace('<!--scripts-->',files.map(name=>'<script src="rendered/continuity/'+name+'"></script>').join('\n')));
 return links;
}
