// tools/impact-report.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {scenes as dives,landingSequence} from './landing-sequence.js';
import {scenes as finishes,signatureSequence} from './signature-sequence.js';
import {signatureMatrix} from './signature-matrix.mjs';
import {landingMatrix} from './landing-matrix.mjs';

const root='docs/evidence/';
const read=path=>fs.readFileSync(path,'utf8');
const min=(a,k)=>Math.min(...a.map(r=>r[k]));
const max=(a,k)=>Math.max(...a.map(r=>r[k]));
const span=(a,k)=>[...new Set([min(a,k),max(a,k)])].join('–');
const key=r=>[r.id,...r.ids,r.slot,r.test].join('/');
const frameKey=f=>f.tick+'/'+f.angle;
const unique=(list,k)=>assert.equal(new Set(list.map(k)).size,list.length);

function validateRigs(rows,expected){
 assert.equal(rows.length,expected);
 unique(rows,key);
 assert.ok(rows.every(r=>r.impact>0&&Object.values(r).every(v=>v!==null)));
}

function updateFinish(row,tests,rigs,views){
 const hits=tests.filter(r=>r.result==='hit'),standing=hits.filter(r=>r.test==='standing');
 const cases=result=>tests.filter(r=>r.result===result).length;
 assert.equal(tests.length,52);
 assert.deepEqual(['hit','block','short','interrupt','reverse','denied'].map(cases),[24,4,4,4,4,12]);
 assert.equal(tests.filter(r=>r.start).length,40);
 assert.deepEqual(['canvas','concrete','rail'].map(k=>hits.filter(r=>r.surface===k).length),[16,4,4]);
 const r=rigs.find(r=>r.low===min(rigs,'low'));
 const landed=rigs.filter(r=>r.test!=='reverse');
 assert.equal(rigs.length,20);
 assert.ok(min(landed.filter(r=>r.test!=='rear'),'samples')>0);
 Object.assign(row,{
  Status:'Signature batch',Input:'Owner Action at 75 hype · both seats · front and rear grip at zero stamina',
  Starts:'40/40 eligible · 12/12 denied for hype, range or standing stamina',
  Impact:'24/24 undefended · '+span(hits,'damage')+' HP loss',
  Defense:'4 guards · '+span(tests.filter(r=>r.result==='block'),'damage')+' chip HP · 4 run-outs · 4 reversals · 4 punch interruptions',
  Timing:'Standing lift at '+span(standing,'lift')+' · impact at '+span(standing,'impact')+' · 60 Hz',
  Recovery:'Standing owner ready at '+span(standing,'ready')+' · both ready at '+span(standing,'done')+' · all starts tracked through recovery',
  Position:row.Position+' · 2 receivers · both seats · closest head bones '+r.low+' mm ('+r.test+')',
  Animation:views.length+' sequences · '+views.reduce((n,v)=>n+v.frames.length,0)+' WebGL stills · 20 joint traces',
  Reactions:'Landing force '+span(hits,'force')+' · receiver hip step from impact through +18 ≤ '+max(landed,'settle')+' mm',
  Diversity:'Canvas, rail, concrete, guarded chip, missed setup, punch interruption and reversal · distinct visible sells open',
  Physics:'Largest steps in mm · wrist '+max(rigs,'hand')+' · receiver hip '+max(rigs,'hip')+' · receiver head '+max(rigs,'head')+' · front support error '+max(rigs,'support'),
  Sequences:'Grab → switch at 25 → queue at 30 → rear finish at 44 · second Action during approach keeps original press',
  Injury:'One-sided body wear '+span(hits,'body')+' · visible marks and persistence open',
  Crowd:'Event heat '+span(hits,'heat')+' · audience and audio open',
  Lighting:'Dome · Performance preset · lighting transitions open',
  Shading:'Software WebGL · skin, hair and shadow review open',
  Camera:'Auto, Hard cam and Crane at lift and landing · head and pelvis framing sampled · occlusion open',
  SlowMotion:'Impact rate '+span(hits,'rate')+'× · real-time playback open',
  Cinematic:'Inspect pickup, rotation and settle at game speed',
  Environment:'16 canvas · 4 concrete · 4 single rail breaks',
  Next:'Inspect '+r.test+' vs '+r.ids[1-r.slot]+' in seat '+(r.slot+1)+' for head overlap. Check speed across release.'
 });
}

function updateDive(row,tests,rigs,views){
 const table=tests.filter(r=>r.test==='table'&&r.break==='table').length;
 assert.equal(tests.length,396);
 assert.equal(rigs.length,220);
 assert.equal(tests.filter(r=>r.outcome==='counter').length,44);
 assert.equal(tests.filter(r=>['rail','pallet','chair'].includes(r.break)).length,132);
 row.Animation+=' · '+views.length+' additional WebGL sequences';
 row.Defense+=' · 44 airborne interruptions with no second hit';
 row.Physics+=' · 220 new landing traces · minimum estimated sole '+min(rigs,'sole')+' mm · maximum wrist step '+max(rigs,'handStep')+' mm';
 row.Environment='44 concrete · 44 breaks each for rail, chair and pallet · '+table+'/44 table breaks · '+(44-table)+' concrete landings beyond table';
 row.Camera+=' · Crane at contact and follow-through';
 row.Next+=' Check prop alignment and limb overlap through recovery.';
}

function build(rows,signature){
 const kind=signature?'signatures':'landings',dir=root+'rendered/'+kind+'/';
 const json=name=>JSON.parse(read(dir+name+'.json'));
 const unwrap=file=>{
  const raw=read(dir+file);
  return JSON.parse(raw.slice(raw.indexOf('(')+1,raw.lastIndexOf(')')));
 };
 const scenes=signature?finishes:dives,sequence=signature?signatureSequence:landingSequence;
 const index=json('index'),before=json('before'),scripts=[];
 assert.equal(index.length,scenes.length);
 assert.equal(before.length,signature?7:10);
 unique(before,x=>x.i);
 const parse=({file,count,i},old)=>{
  assert.equal(file,(old?'old-':'view-')+i+'.js');
  scripts.push(file);
  const view=unwrap(file);
  const {frames,run}=view;
  assert.equal(count,frames.length);
  unique(frames,frameKey);
  assert.ok(frames.every(f=>f.extent<1&&f.src.startsWith('data:image/jpeg;base64,')));
  if(!old){
   assert.deepEqual(run,JSON.parse(JSON.stringify(sequence(scenes[i]))));
   if(scenes[i].focus)assert.ok(scenes[i].inspect.includes(scenes[i].focus));
   for(const tick of [run.launch,run.impact,run.ready,run.done,...(scenes[i].inspect??[])])
    assert.ok(frames.some(f=>f.tick===tick&&f.angle==='Auto'),file+' · '+tick);
   for(const angle of ['Hard cam','Crane'])
    assert.ok(frames.some(f=>f.tick===run.impact&&f.angle===angle));
  }
  return view;
 };
 const current=index.map((entry,i)=>{assert.equal(entry.i,i);return parse(entry,false)});
 for(const entry of before){
  const old=parse(entry,true),view=current[entry.i];
  assert.deepEqual(view.run,old.run);
  const keys=new Set(view.frames.map(frameKey));
  assert.ok(old.frames.every(f=>keys.has(frameKey(f))));
 }
 if(!signature){
  const phones=[];
  for(let i=0;i<6;i++){
   const file='phone-'+i+'.js',p=unwrap(file);
   assert.equal(p.detail.started.move,p.detail.outcome.move);
   assert.ok(p.detail.frames>0&&p.detail.outcome.t>p.detail.started.tick&&p.src.startsWith('data:image/png;base64,'));
   phones.push(p);scripts.push(file);
  }
  assert.equal(new Set(phones.map(p=>p.detail.started.move)).size,4);
 }
 const measured=json('matrix');
 const fresh=signature?signatureMatrix():landingMatrix();
 assert.deepEqual(measured,JSON.parse(JSON.stringify(fresh)));
 const trials=signature?measured:measured.rows.map(values=>Object.fromEntries(measured.columns.map((k,i)=>[k,values[i]])));
 const rigs=json('rigs'),prior=json('before-rigs'),matched=signature?rigs:json('after-rigs');
 validateRigs(rigs,signature?460:880);
 validateRigs(prior,signature?460:80);
 validateRigs(matched,prior.length);
 assert.deepEqual(prior.map(key),matched.map(key));
 assert.deepEqual(prior.map(r=>r.impact),matched.map(r=>r.impact));
 const map=new Map(trials.map(t=>{
  const ids=signature?[t.id.slice('signature_'.length),t.target]:t.ids;
  if(signature&&t.slot)ids.reverse();
  return [key({...t,ids}),t];
 }));
 assert.equal(map.size,trials.length);
 for(const r of rigs)assert.equal(map.get(key(r))?.impact,r.impact,key(r));
 const metrics=signature?[['hand','Peak wrist step',max],['support','Front grip error',max],['low','Closest head bones',min]]:
  [['sole','Lowest sole estimate',min],['knee','Lowest knee',min],['heads','Closest head bones',min],['handStep','Peak wrist step',max]];
 const moves={};
 const ids=new Set(trials.map(t=>t.id));
 assert.equal(ids.size,signature?23:4);
 for(const id of ids){
  const take=list=>list.filter(r=>r.id===id);
  const records=rows.filter(r=>r.ID===id);
  assert.equal(records.length,1);
  const row=records[0],views=current.filter(v=>v.run.id===id);
  assert.ok(views.length);
  (signature?updateFinish:updateDive)(row,take(trials),take(rigs),views);
  moves[id]={name:row.Move,metrics:metrics.map(([k,label,fn])=>[label,fn(take(prior),k),fn(take(matched),k)]),
   notes:[row.Defense,row.Environment,row.Next]};
 }
 const data={kind,signature,moves,count:index.length,old:before.map(r=>r.i),
  focus:scenes.map(s=>s.focus??null),trials:trials.length,rigs:rigs.length,
  frames:index.reduce((n,r)=>n+r.count,0),baseline:before.reduce((n,r)=>n+r.count,0)};
 fs.writeFileSync(root+kind+'.html',read('tools/impact-review.html')
  .replace('/*DATA*/',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
  .replace('<!--scripts-->',scripts.map(file=>'<script src="rendered/'+kind+'/'+file+'"></script>').join('\n')));
 console.log(kind,data.count,data.frames,data.baseline);
}
export function buildImpactReviews(rows){
 build(rows,false);
 build(rows,true);
}
