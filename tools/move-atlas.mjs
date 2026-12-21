// tools/move-atlas.mjs
import {standingStrikeBatches,standingDefenseBatches,standingLinkCases as linkedCases} from './standing-strike-batch-index.mjs';
const standingCases=Object.assign({},...Object.values(standingStrikeBatches));
const defensiveCases=Object.assign({},...Object.values(standingDefenseBatches));
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Vector3} from 'three';
import {buildActor} from '../src/actors.js';
import {poseCard} from '../src/ensemble.js';
import {createMatch,enableOpenRulesExhibition,stepOpenRulesExhibition} from '../src/simulation.js';
import {actions as matActions,matOption} from '../src/mat-exchange.js';
import {groundCalls,groundMoves} from '../src/ground-move-catalog.js';
import {moves,roster} from '../src/league.js';
import art from '../src/data/visuals.json' with {type:'json'};
const ids=['chad','dale'];
const fit=pair=>Promise.all(pair.map(async id=>{
 const data=await readFile('public'+art.fighters[id].model);
 const model=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'');
 return buildActor(id,model.scene);
}));
let actors=await fit(ids);
import {gripSequence,grips} from './grip-sequence.mjs';
import {mountSequence,scenarios} from './mount-sequence.mjs';
import {postSequence} from './post-sequence.mjs';
import {coverSequence} from './cover-sequence.mjs';
import {cornerSequence} from './corner-sequence.mjs';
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
const deckCommands={senton:{act:'fly'},elbow_drop:{act:'punch'},leg_drop:{act:'kick'},
 head_plunge:{act:'kick',guard:true},mount:{act:'punch',guard:true},hair_drag:{act:'grapple'},pull_out:{act:'grapple'}};
const cornerCommands={aerial_elbow:'punch',aerial_kick:'kick',frog_splash:'grapple',aerial:'jump'};
const registry={...moves,...Object.fromEntries(Object.entries(matActions).filter(([id])=>!moves[id]).map(([id,def])=>
 [id,{id,displayName:def.name,category:'mat',animationKey:'mat:'+id}]))};
function inputJourney(id,m){
 const [a,b]=m.players, open=Object.hasOwn(groundMoves,id), corner=Object.hasOwn(cornerCommands,id);
 let input=deckCommands[id];
 const tick=(attack={})=>(open?stepOpenRulesExhibition:step)(m,{0:attack,1:{}});
 if(corner){
  Object.assign(a,{x:5.25,z:3.75});
  Object.assign(b,{x:2.2,z:1.4});
  tick({act:'action',x:-1,z:-1});
  if(a.mode!=='perched')throw Error('Climb input did not reach perch');
  for(let i=0;i<30;i++)tick();
  input={act:cornerCommands[id]};
 }else if(open){
  enableOpenRulesExhibition(m);
  Object.assign(a,{x:0,z:-1.35,angle:0,stamina:100});
  Object.assign(b,{mode:'down',age:30,duration:180,landed:true,x:0,z:.55,angle:0,stamina:90,hp:100});
  input=groundCalls(m,a,b,matOption(m,a,b),true).find(x=>x.id===id&&x.enabled)?.command;
 }else{
  const pull=id==='pull_out';
  Object.assign(a,{x:pull?-6.18:.28,z:pull?0:-1.25,angle:pull?Math.PI/2:0,
   outside:pull,stamina:100,mode:'ready',age:0});
  Object.assign(b,{x:pull?-5.43:-.9,z:0,angle:-Math.PI/2,outside:false,
   mode:'down',duration:300,age:26,landed:true,wake:null,matSafeUntil:0,stamina:100});
 }
 if(!input)throw Error('No legal input route for '+id);
 tick(input);
 if(a.action!==id)throw Error('Expected '+id+' but got '+a.action);
 const duration=a.duration, mode=a.mode, action=a.action, start=m.tick;
 if(!Number.isFinite(duration)||duration<=0)throw Error('Invalid action duration');
 const frames=[],ticks=[];
 const contact=corner?Math.ceil(moves[id].anticipationDuration*60):
   id==='pull_out'?matActions[id].end-9:matActions[id].contact;
 const checkpoints=new Set(Array.from({length:11},(_,i)=>Math.round(duration*i/10)));
 for(const offset of [-1,0,1])if(contact+offset>=0&&contact+offset<=duration)checkpoints.add(contact+offset);
 for(const age of [...checkpoints].sort((a,b)=>a-b)){
  const t=start+age;
  while(m.tick<t&&!m.result)tick();
  frames.push(sample(m));ticks.push(m.tick);
 }
 const impact=m.events.filter(e=>e.slot===0&&e.move===id&&(corner?e.contact?.kind==='aerial':e.outcome))
  .map(e=>({t:e.t,kind:e.type,outcome:e.contact?.outcome??e.outcome,loss:e.loss}));
 return {action,mode,duration,frames,ticks,impact,input,context:'Input fixture'};
}
function portableFixture(move,m){
 const [a,b]=m.players,{kind,verb}=move.environment,o=m.objects.find(obj=>obj.kind===kind);
 const run=(press={})=>step(m,{0:press,1:{}});
 Object.assign(a,{x:o.x,z:o.z-.5,outside:true,angle:0,stamina:100});
 Object.assign(b,{x:o.x,z:o.z+1,outside:true,angle:Math.PI,stamina:100});
 run({act:'prop'});for(let i=0;i<20;i++)run();
 if(o.owner!==0 && !m.objects.some(obj=>obj.kind===kind&&obj.owner===0))throw Error('Prop pickup did not complete');
 const input=verb==='hurl'?{act:'throw'}:{act:'punch',guard:verb==='overhead'};
 run(input);
 if(a.objectMove?.moveId!==move.id)throw Error('Held command did not select '+move.id);
 const duration=a.duration,start=m.tick,action=a.action,frames=[],ticks=[],objectStyle=a.objectMove.style;
 let presentationStyle;
 for(let i=0;i<=10;i++){
  const t=start+Math.round(duration*i/10);
  while(m.tick<t)run();
  frames.push(sample(m));ticks.push(m.tick);
  if(i===0)presentationStyle=actors[0].objectPose?.overhead?'named overhead':actors[0].objectPose?.style;
 }
 for(let i=0;i<100&&!m.events.some(e=>e.slot===0&&e.type==='gear-hit'&&(e.moveId??e.move)===move.id);i++)run();
 const impact=m.events.filter(e=>e.slot===0&&e.type==='gear-hit'&&(e.moveId??e.move)===move.id)
  .map(e=>({t:e.t,kind:e.type,outcome:e.outcome,loss:e.loss}));
 if(impact.length!==1)throw Error('Expected one matching prop contact');
 return {action,mode:'attack',duration,frames,ticks,impact,input,objectStyle,presentationStyle,context:'Input fixture'};
}
function stage(move){
 for(const actor of actors)actor.transition.tick=-99;
 const {id,category}=move,m=fresh(),[a,b]=m.players;
 if(id==='corner_smash')return cornerSequence({sample});
 if(['chair','bin'].includes(move.environment?.kind)&&['sweep','overhead','hurl'].includes(move.environment?.verb))return portableFixture(move,m);
 if(Object.hasOwn(matActions,id)||Object.hasOwn(cornerCommands,id))return inputJourney(id,m);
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
const browserMoves=new Set();
for(const file of (process.env.ATLAS_BROWSER_REPORTS??'').split(',').filter(Boolean)){
 const payload=JSON.parse(await readFile(file,'utf8'));
 const read=suite=>{
  for(const spec of suite.specs??[]){
   const id=/^corner aerial (\w+) reaches the screen/.exec(spec.title)?.[1];
   if(id&&spec.tests?.length&&spec.tests.every(t=>t.results?.some(r=>r.status==='passed'&&
      r.attachments?.some(a=>a.name==='03-recovered-telemetry'))))browserMoves.add(id);
  }
  for(const child of suite.suites??[])read(child);
 };
 for(const suite of payload.suites??[])read(suite);
}
const rows=[];
const length=(a,b)=>Math.hypot(...a.map((n,i)=>n-b[i]));
function poseMetrics(frames) {
 const links=[[0,2],[1,2],[3,5],[6,8],[9,11],[12,14],[5,8],[11,14],[5,11],[8,14],[0,5],[0,8],[5,2],[8,2]];
 return [0,1].map(i=>{
  const values=links.map(([j,k])=>frames.map(f=>length(f[i][j],f[i][k])));
  const poseChangeMm=Math.round(Math.max(...values.map(v=>Math.max(...v)-Math.min(...v))));
  const largestSampleMm=Math.round(Math.max(...frames.slice(1).flatMap((f,t)=>f[i].map((joint,j)=>length(joint,frames[t][i][j])))));
  return {poseChangeMm,largestSampleMm};
 });
}
async function writeSequenceAtlas(title){
 const template=await readFile(new URL('./move-atlas.html',import.meta.url),'utf8');
 const data=JSON.stringify(rows).replaceAll('<','\\u003c');
 await writeFile(out+'/FRWF2-'+title+'.html',template.replace('/*DATA*/',()=>data).replace('/*RUNS*/','0'));
}
if(process.argv.includes('--grips')){
 for(const name of Object.keys(grips)){
  actors=await fit(ids);
  const row=gripSequence(name,{sample});
  rows.push({...row,focus:row.impact.at(-1).t,review:poseMetrics(row.frames)});
 }
 await writeSequenceAtlas('Grapples');
 process.exit(0);
}
if(process.argv.includes('--mounts')){
 for(const kind of Object.keys(scenarios)){
  actors=await fit(ids);
  const row=mountSequence(kind,{sample});
  rows.push({...row,focus:row.impact.at(-1).t,review:poseMetrics(row.frames)});
 }
 await writeSequenceAtlas('Mounts');
 process.exit(0);
}
if(process.argv.includes('--posts')){
 for(const act of ['fly','jump','kung','smack']){
  for(const [variant,options] of [['Hit',{}],['Evaded',{evade:true}],['Ground twist',{down:true,twist:true}]]){
   actors=await fit(ids);
   const row=postSequence({act,...options,sample});
   rows.push({...row,variant,name:act.toUpperCase()+' · '+row.label+' · '+variant,review:poseMetrics(row.frames)});
  }
 }
 await writeSequenceAtlas('Top-Rope');
 process.exit(0);
}
if(process.argv.includes('--covers')){
 for(const [result,name] of [['escape','Early kick-out'],['reserve','Opening reserve'],['late escape','Shoulder up after two'],['pinfall','Three-count finish']]){
  actors=await fit(ids);
  const row=coverSequence(result,{sample});
  rows.push({...row,name,review:poseMetrics(row.frames)});
 }
 await writeSequenceAtlas('Covers');
 process.exit(0);
}
const cornersOnly=process.argv.includes('--corners');
if(cornersOnly){
 for(const [outcome,name] of [['hit','Splash lands'],['evade','Defender slips'],['miss','Attacker stops short']]){
  actors=await fit(ids);
  const row=cornerSequence({outcome,sample});
  rows.push({...row,id:'corner_smash',family:'Corner splash',name,review:poseMetrics(row.frames)});
 }
 await writeSequenceAtlas('Corners');
 process.exit(0);
}
for(const move of Object.values(registry)){
 const row={id:move.id,name:move.displayName,category:move.category,family:move.animationKey,browserSample:browserMoves.has(move.id)};
 try{
  Object.assign(row,stage(move));
  const local=p=>p.map(v=>v.map((n,i)=>n-p[2][i]));
  const ref=local(row.frames[0][0]);
  row.review=poseMetrics(row.frames);
  row.travel=Math.round(Math.max(...row.frames.flatMap(([p])=>local(p).map((v,k)=>Math.hypot(...v.map((n,i)=>n-ref[k][i]))))));
 }catch(e){row.error=e.message;console.error(row.id,e.message);}
 rows.push(row);
}
// Index continuous action instances, then replay only the selected ticks.
// A staged pose never counts as a move observed in a bout.
const runs=Number(process.env.ATLAS_BOUTS??24);
// Keep the original evidence seeds reproducible. Rotate both seats thereafter.
const pairFor=seed=>seed<=24?ids:[0,1].map(offset=>roster[(seed-25+offset)%roster.length].id);
const bouts=seed=>createMatch({mode:'singles',ids:pairFor(seed),seed,venue:'dome',spacing:'footwork-v3'});
const observed=new Map();
const actionOf=f=>f.mode==='grip'?f.inside?.id:f.mode==='attack'?(f.objectMove?.moveId??f.action):f.matPlay?.id??f.action;
for(let seed=1;seed<=runs;seed++){
 const m=bouts(seed),active=[];
 for(let i=0;i<19000&&!m.result;i++){
  step(m);
  for(const f of m.players){
   const id=actionOf(f),slot=f.slot;
   if(!registry[id]||!['attack','throw','grip','mat','taunt','pickup'].includes(f.mode)){active[slot]=null;continue;}
   const key=[id,f.actionInstance,f.inside?.t,f.mode].join('/');
   if(active[slot]?.key!==key)active[slot]={key,slot,seed,ids:pairFor(seed),start:m.tick,mode:f.mode,id};
   const clip=active[slot];
   clip.length=m.tick-clip.start+1;
   if(clip.length>=6 && clip.length>(observed.get(id)?.length??0))observed.set(id,clip);
  }
 }
}
for(let seed=1;seed<=runs;seed++){
 const jobs=new Map(),m=bouts(seed);
 if(seed>24)actors=await fit(pairFor(seed));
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
const csv=value=>'"'+String(value??'').replaceAll('"','""')+'"';
const standingReport=(await Promise.all((process.env.ATLAS_STANDING_REPORT??'').split(',').filter(Boolean)
 .map(async p=>JSON.parse(await readFile(p,'utf8'))))).flat();
const standingBrowser=new Map(standingReport.filter(r=>standingCases[r.move]?.some(
 ([seed,tick,slot,zone,mode])=>r.seed===seed&&r.tick===tick&&r.actor===slot&&r.zone===zone&&r.receiverMode===mode)&&
 r.frames?.length===3&&r.frames.every(f=>f.jpeg?.startsWith('data:image/jpeg;base64,'))&&
 r.attackMm>=55&&r.receiveMm>=45&&(r.receiverMode!=='down'||r.fittedOnHit)).map(r=>[r.move,r]));
const defenseReport=process.env.ATLAS_DEFENSE_REPORT?
 JSON.parse(await readFile(process.env.ATLAS_DEFENSE_REPORT,'utf8')):[];
const defenseBrowser=new Map(defenseReport.filter(r=>{
 const c=defensiveCases[r.move]?.[r.kind];
 return c?.[0]===r.seed&&c?.[2]===r.slot&&c?.[3]===r.start&&c?.[7]===r.type&&c?.[8]===r.outcome&&
  r.jpeg?.startsWith('data:image/jpeg;base64,')&&r.attackMm>=45&&r.receiveMm>=45;
}).map(r=>[r.move+':'+r.kind,r]));
function defenseStatus(id,kind){
 const c=defensiveCases[id]?.[kind];if(!c)return 'Not verified';
 const proof=defenseBrowser.get(id+':'+kind);
 const outcome=c[7]==='miss'?c[8]:c[7];
 return proof?outcome+' · fitted rigs + Chromium · tick '+proof.tick:outcome+' · fitted rig fixture';
}
const defenderPass=id=>/^env_(chair|bin)_(sweep|overhead|hurl)$/.test(id);
const table=[['Move ID','Move','Category','First pose pass','Input','Recorded prop style','Rendered rig style','Resolved event','CPU observed','Game browser pass','Separate browser replay proof','Opponent reaction evidence','Guard verification','Miss verification','Confirmed linked chain','Outstanding']];
for(const r of rows)table.push([r.id,r.name,r.category,r.error?'Blocked: '+r.error:r.context,
 r.input?[r.input.act,r.input.guard?'Guard':''].filter(Boolean).join(' + '):'', r.objectStyle, r.presentationStyle,
 r.impact?.map(e=>e.kind+' '+e.outcome+' @'+e.t).join('; '), r.clip?'Yes':'Not in sample',
 r.browserSample?'Yes: Chad vs Dale, keyboard':'Not verified',
 standingBrowser.has(r.id)?'Windup, hit and receiver reaction: Chad vs Dale, seeded CPU match':'Not verified',
 Object.hasOwn(cornerCommands,r.id)?'Standing hit and movement evade: fitted receiver rigs, both seats, four corners, two venues':
 defenderPass(r.id)?'Clean hit: fitted receiver rig vs no-hit control, both seats':
 standingCases[r.id]?'Clean standing hit: fitted receiver articulation, '+(standingCases[r.id].length===2?'both seats':'seat '+(standingCases[r.id][0][2]+1)):'Not verified',
 defenseStatus(r.id,'guard'),defenseStatus(r.id,'miss'),
 linkedCases[r.id]?linkedCases[r.id].moves.map(p=>p.move+' @'+p.t).join(' → ')+' · seed '+linkedCases[r.id].seed:'Not verified',
 r.id==='env_chair_overhead'&&r.presentationStyle!=='named overhead'?'Gameplay ID says overhead; visual model requires review':
 Object.hasOwn(cornerCommands,r.id)?'Guarded and grounded responses, other rigs, physical device':
 r.browserSample?'Opponent reaction, other rigs, physical device':
 defenderPass(r.id)?'Real match controls, guarded and missed variants, physical device':
 defensiveCases[r.id]?'Other guard/miss contexts, human controls, other cast, exact skin contact, physical device':
 standingCases[r.id]?'Human controls, other cast, guarded and missed variants, exact skin contact, physical device':
 r.context==='Landing proxy'?'Replace proxy with real prop contact and visible recovery':'Real match rendering, controls and physical device']);
await writeFile(out+'/Ringfall-Move-Status.csv',table.map(row=>row.map(csv).join(',')).join('\r\n')+'\r\n');
console.log(rows.length,'entries',rows.filter(r=>r.error).length,'errors',observed.size,'observed');
if(rows.some(r=>r.error))process.exitCode=1;
{
 const template=await readFile(new URL('./move-atlas.html',import.meta.url),'utf8');
 await writeFile(out+'/FRWF2-Move-Atlas.html',template.replace('/*DATA*/',()=>JSON.stringify(rows).replaceAll('<','\\u003c')).replace('/*RUNS*/',String(runs)));
}

