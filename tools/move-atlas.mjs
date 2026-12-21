// tools/move-atlas.mjs
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Vector3} from 'three';
import {buildActor} from '../src/actors.js';
import {poseCard} from '../src/ensemble.js';
import {createMatch} from '../src/simulation.js';
import {moves} from '../src/league.js';
import art from '../src/data/visuals.json' with {type:'json'};
const ids=['chad','dale'];
const actors=await Promise.all(ids.map(async id=>{
 const data=await readFile('public'+art.fighters[id].model);
 const model=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'');
 return buildActor(id,model.scene);
}));
import {step} from '../src/simulation.js';
import {throwTicks} from '../src/movebook.js';
import {insideTiming} from '../src/inside.js';
import {flightPlan,profiles} from '../src/breakaway.js';
import {lowThrow} from '../src/chain.js';
const bones=['head','chest','pelvis',...['left','right'].flatMap(s=>['UpperArm','Forearm','Hand','Thigh','Shin','Foot'].map(b=>s+b))];
const out=process.argv[2]||'test-results/move-atlas';
await mkdir(out,{recursive:true});
function sample(m){
 poseCard(actors,m);
 return actors.map(a=>bones.map(k=>{
  const xyz=a.bones[k].getWorldPosition(new Vector3()).toArray();
  if(!xyz.every(Number.isFinite))throw Error('Invalid joint '+k);
  return xyz.map(n=>Math.round(n*1000));
 }));
}
const fresh=()=>createMatch({mode:'singles',ids,venue:'dome',seed:17,spacing:'footwork-v3'});
function stage(move){
 for(const actor of actors)actor.transition.tick=-99;
 const {id,category}=move,m=fresh(),[a,b]=m.players;
 const [,kind,verb]=id.split('_');
 const env=id.startsWith('env_'),landing=env&&['slam','drop','leap','crash'].includes(verb);
 const paired=category==='finisher'||category==='grapple'&&id!=='whip'||landing;
 const inside=category==='clinch',ground=category==='ground';
 let action=landing?({slam:'slam',drop:'powerbomb',leap:'spinebuster',crash:'suplex'})[verb]:id;
 if(env&&verb==='hurl')action='prop_throw';
 let duration=Math.max(2,Math.round(60*(move.anticipationDuration+move.activeDuration+move.recoveryDuration)));
 if(paired)duration=lowThrow(action)?(id==='arm_drag'?56:59):Math.max(category==='finisher'?55:1,throwTicks(action));
 if(inside)duration=insideTiming[id].release;
 if(id==='taunt')duration=52;
 if(!Number.isFinite(duration))throw Error('Invalid duration');
 const mode=paired?'throw':inside?'grip':id==='taunt'?'taunt':id==='prop_pickup'?'pickup':id==='kick_up'?'down':id==='whip'?'grip':'attack';
 Object.assign(a,{x:-.46,z:0,angle:Math.PI/2,action,mode,target:1,duration,actionStartedAt:0,actionInstance:1,dragSide:1});
 Object.assign(b,{x:paired?.08:.46,z:0,angle:-Math.PI/2,mode:paired?'thrown':inside||id==='whip'?'held':ground?'down':'ready',target:0,duration,action:paired?action:null,dragSide:1,landed:ground});
 if(inside)a.inside={id,t:0,side:1};
 if(profiles[id])a.flight=flightPlan(a,b,{x:1,z:0},id);
 if(category==='prop'&&!landing||id.startsWith('prop_'))a.objectMove={kind:env?kind:'chair',style:verb==='overhead'?'bin_overhead':verb==='thrust'?'chair_thrust':'chair_sweep',side:1,x:0,z:0};
 const frames=[];
 for(let i=0;i<=10;i++){
  const age=Math.round((duration-1)*i/10);
  if(paired)while(m.tick<age)step(m,{0:{},1:{}});
  else{m.tick=a.age=age;b.age=ground?60:age;}
  frames.push(sample(m));
 }
 return {action,mode,duration,frames,context:landing?'Landing proxy':env||['prop','utility','aerial','flight'].includes(category)||id==='whip'?'Context required':'Staged'};
}
const rows=[];
for(const move of Object.values(moves)){
 const row={id:move.id,name:move.displayName,category:move.category,family:move.animationKey};
 try{
  Object.assign(row,stage(move));
  const local=p=>p.map(v=>v.map((n,i)=>n-p[2][i]));
  const ref=local(row.frames[0][0]);
  row.travel=Math.round(Math.max(...row.frames.flatMap(([p])=>local(p).map((v,k)=>Math.hypot(...v.map((n,i)=>n-ref[k][i]))))));
 }catch(e){row.error=e.message;console.error(row.id,e.message);}
 rows.push(row);
}
// Index continuous action instances, then replay only the selected ticks.
// A staged pose never counts as a move observed in a bout.
const runs=Number(process.env.ATLAS_BOUTS??24);
const bouts=seed=>createMatch({mode:'singles',ids,seed,venue:'dome',spacing:'footwork-v3'});
const observed=new Map();
const actionOf=f=>f.mode==='grip'?f.inside?.id:f.mode==='attack'?(f.objectMove?.moveId??f.action):f.action;
for(let seed=1;seed<=runs;seed++){
 const m=bouts(seed),active=[];
 for(let i=0;i<19000&&!m.result;i++){
  step(m);
  for(const f of m.players){
   const id=actionOf(f),slot=f.slot;
   if(!moves[id]||!['attack','throw','grip','mat','taunt','pickup'].includes(f.mode)){active[slot]=null;continue;}
   const key=[id,f.actionInstance,f.inside?.t,f.mode].join('/');
   if(active[slot]?.key!==key)active[slot]={key,slot,seed,start:m.tick,mode:f.mode,id};
   const clip=active[slot];
   clip.length=m.tick-clip.start+1;
   if(clip.length>=6 && clip.length>(observed.get(id)?.length??0))observed.set(id,clip);
  }
 }
}
for(let seed=1;seed<=runs;seed++){
 const jobs=new Map(),m=bouts(seed);
 for(const actor of actors)actor.transition.tick=-99;
 for(const row of rows){
  const clip=observed.get(row.id);
  if(clip?.seed!==seed)continue;
  row.clip={...clip,frames:[],ticks:[]};
  for(let j=0;j<Math.min(11,clip.length);j++){
   const tick=clip.start+Math.round(j*(clip.length-1)/Math.min(10,clip.length-1));
   if(!jobs.has(tick))jobs.set(tick,[]);
   jobs.get(tick).push(row.clip);
  }
 }
 while(jobs.size&&!m.result){
  step(m);
  const clips=jobs.get(m.tick);
  if(!clips)continue;
  const frame=sample(m);
  for(const clip of clips){
   if(actionOf(m.players[clip.slot])!==clip.id)throw Error('Replay drift '+clip.id);
   clip.frames.push(clip.slot?[frame[1],frame[0]]:frame);
   clip.ticks.push(m.tick);
  }
  jobs.delete(m.tick);
 }
 if(jobs.size)throw Error('Incomplete replay');
}
await writeFile(out+'/poses.json',JSON.stringify(rows));
console.log(rows.length,'entries',rows.filter(r=>r.error).length,'errors',observed.size,'observed');
if(rows.some(r=>r.error||r.travel<35))process.exitCode=1;
if(!process.exitCode){
 const template=await readFile(new URL('./move-atlas.html',import.meta.url),'utf8');
 await writeFile(out+'/FRWF2-Move-Atlas.html',template.replace('/*DATA*/',()=>JSON.stringify(rows).replaceAll('<','\\u003c')).replace('/*RUNS*/',String(runs)));
}
