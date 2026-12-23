// tools/build-quality.mjs
// Reconcile immutable prior observations with new command, rig and WebGL receipts.
import fs from 'node:fs';
import {buildImpactReviews} from './impact-report.mjs';
import {buildRopes} from './rope-report.mjs';
import {buildRear} from './rear-report.mjs';
import {buildClinch} from './clinch-report.mjs';
import {buildContinuity} from './continuity-report.mjs';
import {buildExchange} from './exchange-report.mjs';
import {buildFlight,flightRow} from './flight-report.mjs';
import {routes as flightRoutes} from './flight-sequence.js';
import {airRow,buildAir} from './aerial-report.mjs';
import assert from 'node:assert/strict';
import {moves} from '../src/league.js';
import {assertQualityInventory} from './quality-inventory.mjs';
import {standingAuditBatches} from './standing-strike-batch-index.mjs';
import {rushBook} from '../src/breakneck.js';
import {runningLine,risingKnee,flyingPunch} from '../src/drive-pose.js';
import {returnOptions} from '../src/parry.js';
import {recipesForMatch} from '../src/impact.js';
import {comboVariants} from '../src/modern-combo-catalog.js';
import {catalog} from './render-grips.js';
import {routes} from './ground-sequence.js';
import {groundMoves} from '../src/ground-move-catalog.js';
import {reconcileMoveRoutes,routeEvidencePaths} from './move-route-reconciliation.mjs';

const root='docs/evidence/',dir=root+'rendered/',g=dir+'ground/';
const read=p=>fs.readFileSync(p,'utf8'),json=p=>JSON.parse(read(p));
const atlas=JSON.parse(read(root+'FRWF2-Roster-Atlas.html').split('const rows=')[1].split(',runs=')[0]);
assertQualityInventory(atlas.map(r=>r.id));
const matrix=json(g+'matrix.json'),rigs=json(g+'rigs.json'),index=json(g+'index.json');
const views=index.map(({name,id,scenario,frames,quality})=>{
 const raw=read(g+name);
 const view=JSON.parse(raw.slice(raw.indexOf('(')+1,raw.lastIndexOf(')')));
 assert.equal(view.run.id,id);
 assert.equal(view.run.scenario,scenario);
 assert.equal(view.cinema,quality==='cinema');
 assert.equal(view.frames.length,frames);
 assert.ok(view.frames.every(f=>f.extent<=1&&f.src.startsWith('data:image/jpeg')));
 return view;
});
const allCases=Object.values(matrix).flatMap(Object.values);
assert.deepEqual(Object.keys(matrix).sort(),Object.keys(routes).sort());
assert.ok(allCases.every(r=>!r.failures.length&&r.started===r.attempts&&r.recovered===r.attempts));
const grapples=['roster','exits'].flatMap(key=>json(dir+key+'.json'));
const prior=new Map(),links=new Map(),recipes=new Map();
function add(map,id,value){
 if(!map.has(id))map.set(id,new Set());
 map.get(id).add(value);
}
for(const [batch,b] of Object.entries(standingAuditBatches)){
 for(const [id,hits] of Object.entries(b.hits))prior.set(id,{batch,hits,def:b.defense?.[id]});
 for(const c of [...Object.values(b.links??{}),...b.named??[]]){
  const path=c.code+' '+c.moves.map(e=>e.move).join(' → ')+(c.combo?' ('+c.combo+')':'');
  for(const e of c.moves)add(links,e.move,path);
 }
}
for(const [code,r] of Object.entries(recipesForMatch({version:39},true))){
 for(const id of new Set([r.move,...(comboVariants[code]??[])]))add(recipes,id,code+' '+r.name);
}
const returns=new Set(['counter']);
for(const [x,z] of [[0,0],[1,0],[0,1],[0,-1]]){
 for(const move of Object.values(returnOptions({version:39},{stamina:100},{x,z})))returns.add(move.id);
}
const notes={
 standing_stomp:['Torso folds first, short near-heel lift','Check boot sole and support foot during the step back.'],
 knee_drop:['Deep fold, near boot follows, forearm covers','Check knee compression and the height of the head rebound.'],
 seated_kick:['Shoulder turns away, far boot trails','Check heel clearance on the shortest kicker against Atlas.'],
 rolling_elbow:['Large shoulder roll with a delayed cover','Watch the trailing shoulder through the roll and guard.'],
 senton:['Broad compression, both boots lift','Check back contact and head clearance on the widest receiver.'],
 elbow_drop:['Near shoulder turns, forearm closes','Inspect the elbow against the ribs from the far side.'],
 leg_drop:['Shin load, longer far-heel rise','Check the calf across the ribs and the ankle beyond the torso.'],
 head_plunge:['Short neck turn, high protective arm','Check head and shoulder overlap from the opposite side.'],
 mount:['Low initial shock, distinct head and body folds on the follow-ups','Measure knee clearance and each wrist through the bridge.'],
 hair_drag:['Tension and lift without a damage reaction','Track the palm against the hair and inspect rope occlusion during the rear slam.'],
 pull_out:['Slide, short floor rebound and offset leg lift','Ropes can hide the grip. Track both ankles across the apron edge.']
};
const tasks={
 aerial:'Corner climb, contest, launch, hit or evade and safe descent',
 flight:'Entry speed, launch axis, air contact, miss and landing skid',
 quick:'Spacing, first active tick, guard fork and next input',
 heavy:'Weight shift, impact side, late evade and return to stance',
 grapple:'Grip under fatigue, support, release, landing and wake-up',
 clinch:'Inside hand, short strike, escape and next legal follow-up',
 finisher:'Owner, hype, range, interrupted setup and recovery',
 prop:'Pickup or collision, exact object identity, release and custody',
 ground:'Trace the original ID from an input through the resolver before grading',
 utility:'Trigger, interruption, exit and absence of unintended damage'
};
const tagsFor=r=>{
 const {id,category:c}=r;
 const tags=[({quick:'Sparring',heavy:'Sparring',aerial:'Aerial',flight:'Aerial',grapple:'Grapple',clinch:'Grapple',mat:'Ground',ground:'Ground',prop:'Objects',finisher:'Finisher',utility:'Utility'})[c]];
 if(c==='clinch')tags.push('Clinch');
 if(flightRoutes[id]?.run||Object.hasOwn(rushBook,id)||runningLine(id)||risingKnee(id)||flyingPunch(id)||id==='spear'||id==='running_powerslam')tags.push('Running');
 if(returns.has(id)||id==='mount')tags.push('Reversal');
 if(flightRoutes[id]?.rise)tags.push('Ground');
 if(id==='flying_clinch')tags.push('Grapple','Clinch');
 if(c==='mat'||c==='aerial'||Object.hasOwn(flightRoutes,id))tags.push('Outside');
 if(['mount','hair_drag','pull_out'].includes(id))tags.push('Grapple');
 if(['leg_drop','elbow_drop','head_plunge','senton'].includes(id))tags.push('Aerial');
 if(['mount','hair_drag','olympic_slam'].includes(id)||links.has(id)||recipes.has(id))tags.push('Combo');
 if(['whip','corner_smash','rebound','pull_out'].includes(id)||c==='aerial')tags.push('Ropes');
 if(c==='prop'||c==='mat'||c==='aerial'||id==='prop_pickup'||id==='prop_drop')tags.push('Environment');
 return tags.join(' · ');
};
const max=(rs,key)=>Math.max(...rs.map(r=>r[key]));
const percent=(n,d)=>n+'/'+d+' ('+(100*n/d).toFixed(1)+'%)';
function groundRow(row){
 const id=row.ID,drag=id==='hair_drag',group=matrix[id],clean=group.clean;
 const clips=views.filter(v=>v.run.id===id),sample=clips.find(v=>v.run.scenario==='clean'&&!v.cinema);
 const worn=clips.find(v=>v.run.scenario==='worn');
 const {run,frames}=sample,hit=run.events.at(-1),records=rigs.filter(r=>r.id===id);
 assert.equal(records.length,clean.attempts);
 assert.ok(records.every(r=>r.activeLimbs===(drag?0:3)));
 assert.ok(clips.some(c=>c.cinema&&c.frames[1].limbs===(drag?0:3)));
 if(!drag){
  assert.ok(worn.run.damage>run.damage&&max(worn.frames,'wear')>max(frames,'wear'),id);
  assert.ok(group.worn.damageRange[0]>clean.damageRange[1],id);
 }
 if(drag)assert.equal(max(frames,'wear'),0);
 for(const v of clips.filter(v=>['guard','escape'].includes(v.run.scenario)))assert.equal(max(v.frames,'wear'),0);
 const gap=records.every(r=>Number.isFinite(r.gap))?max(records,'gap')+' mm max':'No independent target';
 const cue=Object.hasOwn(groundMoves,id)?' · Roll clears at six ticks, fails at five':'';
 const cmd=routes[id];
 const input=[cmd.guard?'Guard':'',cmd.x?'Left':cmd.z===1?'Down':cmd.z===-1?'Up':'',cmd.act].filter(Boolean).join(' + ');
 return {...row,Status:'Ground batch',Input:(cue?'Open Rules · ':'')+input+' · '+(id==='pull_out'?'outside at apron':'beside downed opponent'),
  Starts:percent(clean.started,clean.attempts),Impact:drag?'Grip only · '+clean.attempts+' without damage':percent(clean.hits,clean.attempts),
  Defense:(group.guard?group.guard.attempts+' blocks, ':'')+group.escape.attempts+' escapes · zero HP lost'+cue,
  Timing:'Tick '+hit.t+' · '+(hit.zone??'grip')+' · '+run.damage+' HP',
  Recovery:'Ready ticks '+run.ready+' / '+run.recovered+' · both ready in '+clean.recovered+' runs',
  Position:gap+' · '+records.length+' pair directions',
  Animation:clips.reduce((n,c)=>n+c.frames.length,0)+' frames'+(['rolling_elbow','mount'].includes(id)?' + continuous clip':' · stills'),
  Reactions:notes[id][0]+' · max head rise '+max(records,'headRise')+' mm in 8 ticks',
  Diversity:drag?'Grip, escape, worn defender, lift into throw · other hair types open':'Clean, block, avoid, body injury · both sides and mass sampled · other injuries open',
  Physics:drag?'Grip retained, impulse suppressed':'Three free limbs simulated · Performance uses authored follow-through',
  Injury:drag?'No new damage or wear expected':hit.zone+' · wear '+max(frames,'wear')+' → '+max(worn.frames,'wear')+' · fresh vs worn HP loss '+clean.damageRange.join('–')+' vs '+group.worn.damageRange.join('–'),
  Crowd:'Isolated heat '+hit.heat+' · crowd response open',SlowMotion:'Contact rate '+hit.rate+'× · playback open',
  Environment:(hit.surface??'Grip on mat')+(hit.deck?' · deck event':' · no deck event')+(id==='pull_out'?' · both aprons and table obstruction': ' · 44 ringside runs, three ringless floors tested'),
  Camera:'Auto, Ringside and Hard cam · head and pelvis in frame · occlusion open',
  Lighting:'Dome · Performance and Cinema samples · other venues open',Shading:'Compare contact shadow, hair and wear across presets',
  Cinematic:id==='pull_out'||drag?'Check rope occlusion from the far side':id==='rolling_elbow'?'Hard Cam obscures part of the elbow · compare Ringside':'Check silhouette and uninterrupted weight transfer at live speed',
  Sequences:clips.filter(v=>!v.cinema).map(v=>v.run.scenario+' · '+v.run.events.map(e=>(e.id??e.type)+'@'+e.t+' '+(e.outcome??e.type)).join(' → ')).join(' | '),
  Next:notes[id][1]};
}
function describe(r){
 const {id,category:c}=r,m=moves[id],s=prior.get(id),throwRuns=grapples.filter(t=>t.move===id&&t.outcome==='hit');
 const corner=c==='aerial',portable=/^env_(chair|bin)_(sweep|overhead|hurl)$/.test(id);
 const unresolved=c==='ground'||/^env_.+_(thrust|drop|leap)$/.test(id);
 const status=unresolved?'Route unclear':s?'Standing fixture':throwRuns.length?'Grapple sample':corner?'Corner fixture':portable?'Prop fixture':id.startsWith('signature_')?'Signature fixture':r.clip?'CPU observation':r.context;
 const contexts=[...links.get(id)??[]];
 if(id==='olympic_slam')contexts.push('Ground batch · hair_drag → rear switch → olympic_slam · 44 hits');
 const hit=s?.hits[0];
 const row={ID:id,Move:r.name,Category:c,Groups:tagsFor(r),Status:status,
  Input:unresolved?'Unconfirmed':s?'Prior '+s.batch+' · seed '+hit[0]+', tick '+hit[1]+', seat '+hit[2]:throwRuns.length?throwRuns.length+' prior impact samples':corner?'Prior corner keyboard route':portable?'Prior pickup and attack':id.startsWith('signature_')?'Prior owner Action · both seats':r.context,
  Starts:'Unmeasured',Impact:'Unmeasured',Defense:s?.def?'Matched guard '+s.def.guard[8]+' and miss '+s.def.miss[8]:corner?'Earlier evade fixture':'Open',
  Timing:m?'Catalog seconds '+[m.anticipationDuration,m.activeDuration,m.recoveryDuration].join(' / '):'Open',
  Recovery:corner||portable||id.startsWith('signature_')?'Prior simulation · visual exit open':'Open',
  Position:m?'Catalog range '+m.minimumRange+' to '+m.maximumRange+' m':'Open',
  Animation:catalog.includes(id)?'Prior catalog frame':s||corner?'Prior Chromium sample':r.context,
  Reactions:s?[...new Set(s.hits.map(h=>h[3]+' '+h[4]))].join(', '):portable?'Prior paired rig articulation >40 mm':corner?'Prior hit vs evade':throwRuns.length?'Prior impact strip':'Open',
  Diversity:s?.def?'Hit, guard and miss fixtures · varied injury open':'Open',Physics:'Open',
  Sequences:contexts.join(' | ')||'Open',Recipes:[...recipes.get(id)??[]].join(' | ')||'None indexed',
  Injury:throwRuns.length?'Prior impact shader sample · visibility open':'Open',Crowd:'Open',Lighting:'Open',Shading:'Open',Camera:'Open',SlowMotion:'Open',
  Cinematic:'Open · anticipation, impact, settle and cut timing',Environment:c==='prop'?'Exact equipment contact open':'Open',
  Atlas:r.context+(r.clip?' · CPU seed '+r.clip.seed+' tick '+r.clip.start:''),
  Next:unresolved&&c==='prop'?'Trace exact move ID through selector and surface event':tasks[c],
  Signoff:'Open · live pacing, input, replay, audio, GPU and device review'};
 if(Object.hasOwn(flightRoutes,id))return flightRow(row);
 if(corner)return airRow(row);
 if(Object.hasOwn(matrix,id))return groundRow(row);
 if(returns.has(id))row.Next+=' · time parry and return separately';
 if(Object.hasOwn(rushBook,id))row.Next+=' · compare run and rebound';
 return row;
}
let rows=atlas.map(describe);
buildAir(rows);
buildFlight(rows);
const exchangeLinks=buildExchange(rows);
const continuityLinks=buildContinuity(rows);
buildClinch(rows);
buildRear(rows);
buildRopes(rows);
buildImpactReviews(rows);
// Route records do not upgrade the independent quality or user signoff columns.
rows=reconcileMoveRoutes(rows,read(routeEvidencePaths.ground),read(routeEvidencePaths.ringside));
const events={
 mat_left:'Mounted left',mat_right:'Mounted right',mat_body_hook:'Body hook',
 mat_smack:'Smack',mat_elbow:'Elbow',mat_headbutt:'Headbutt',bridge_escape:'Bridge escape'
};
const followups=Object.entries(events).map(([id,name])=>{
 const cases=Object.entries(matrix.mount).filter(([,r])=>Object.keys(r.outcomes).some(k=>k.startsWith(id+'/')));
 const samples=views.flatMap(v=>v.run.events.filter(e=>e.id===id).map(e=>({...e,scenario:v.run.scenario})));
 assert.ok(cases.length&&samples.length,id);
 return {id,name,cases:cases.map(([scenario,r])=>[scenario,Object.entries(r.outcomes).filter(([k])=>k.startsWith(id+'/')).map(([k,n])=>n+' '+k.split('/')[1]).join(', ')]),
  examples:samples.map(e=>[e.scenario,e.t,e.zone??'reversal',e.outcome??e.type,e.heat,+e.rate.toFixed(3),e.marked])};
});
const counts=key=>Object.fromEntries([...new Set(rows.flatMap(key))].map(tag=>[tag,rows.filter(r=>key(r).includes(tag)).length]));
const groups=counts(r=>r.Groups.split(' · ')),status=counts(r=>[r.Status]);
const data={groups,status,rows,exchangeLinks,continuityLinks,followups,attempts:allCases.reduce((n,s)=>n+s.attempts,0),frames:index.reduce((n,r)=>n+r.frames,0)};
console.log(groups,status,data.attempts,data.frames);
const fields=Object.keys(rows[0]);
const csv=v=>'"'+String(v).replaceAll('"','""')+'"';
fs.writeFileSync(root+'move-quality.csv',[fields,...rows.map(r=>fields.map(k=>r[k]))].map(r=>r.map(csv).join(',')).join('\r\n')+'\r\n');
const scripts=[...index.map(row=>row.name),'mount.js','rolling_elbow.js'];
fs.writeFileSync(root+'quality.html',read('tools/quality.html')
 .replace('/*DATA*/',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
 .replace('<!--scripts-->',scripts.map(name=>'<script src="rendered/ground/'+name+'"></script>').join('\n')));
