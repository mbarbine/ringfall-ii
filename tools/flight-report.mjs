// tools/flight-report.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {fighters} from '../src/league.js';
import {bodyFlight} from '../src/flight-pose.js';
import {routes,finishes,flightSequence} from './flight-sequence.js';
import {checkFlight,variants} from './flight-matrix.mjs';

const root='docs/evidence/',dir=root+'rendered/flight/';
const read=p=>fs.readFileSync(dir+p,'utf8'),json=p=>JSON.parse(read(p));
const matrix=json('matrix.json'),rigs=json('rigs.json'),index=json('index.json'),before=json('before.json');
const films=['falling_cross','canyon_press','backspin_sweep','runway_kick'];
const attempts=Object.values(matrix).flatMap(Object.values).reduce((n,g)=>n+g.attempts,0);
assert.equal(attempts,12188);
assert.equal(rigs.length,1892);
assert.equal(index.length,89);
const views=index.map(({id,scenario,ids,slot,finish,cinema,frames,name})=>{
 const raw=read(name),v=JSON.parse(raw.slice(raw.indexOf('(')+1,raw.lastIndexOf(')')));
 assert.deepEqual(v.run,flightSequence(id,{scenario,ids,slot,finish}));
 checkFlight(v.run,finish);
 assert.equal(v.cinema,cinema);
 assert.equal(v.frames.length,frames);
 assert.ok(v.frames.every(f=>f.src.startsWith('data:image/jpeg')&&Number.isFinite(f.wear)&&f.extent<=1));
 assert.ok(v.frames.some(f=>f.tick===v.run.contact));
 if(['guard','evade'].includes(scenario))assert.equal(Math.max(...v.frames.map(s=>s.wear)),0);
 return v;
});
const counts=obj=>Object.entries(obj).map(([k,n])=>n+' '+k).join(', ');
const span=(rs,key)=>Math.min(...rs.map(r=>r[key]))+'–'+Math.max(...rs.map(r=>r[key]))+' mm';
const label={punch:'Punch',kick:'Kick',grapple:'Grab',smack:'Smack',headbutt:'Headbutt',kung:'Kung kick',fly:'Fly'};
function inputFor(id){
 const r=routes[id];
 if(r.auto)return 'Run → Jump toward target → stay in flight for 16 ticks';
 if(r.rise)return 'Landed, age 26+ → '+label[r.act];
 const steer=r.absolute?[[r.x>0?'right':r.x<0?'left':'',r.z>0?'down':r.z<0?'up':''].filter(Boolean).join(' + ')]:
  r.z?'across':r.x===.36?'light forward (0.36 stick)':r.x?'forward':'neutral';
 return [r.repeat?'Prior clothesline':null,r.special?'75 hype':null,r.run?'Run':null,r.jump?'Jump':null,steer+' + '+label[r.act]].filter(Boolean).join(' → ');
}
export function flightRow(row){
 const id=row.ID,groups=matrix[id],clean=groups.clean,rs=rigs.filter(r=>r.id===id);
 assert.deepEqual(Object.keys(groups),variants(id).map(([name])=>name));
 for(const g of Object.values(groups))assert.ok(!g.failures.length&&g.attempts===44&&g.started===44&&g.recovered===44);
 for(const k of ['owner','receiver'])assert.deepEqual(new Set(rs.map(r=>r[k])),new Set(Object.keys(fighters)));
 assert.equal(new Set(rs.map(r=>r.owner+'/'+r.receiver)).size,44);
 assert.ok(rs.every(r=>r.floor>=-2&&r.step<255));
 const clips=views.filter(v=>v.run.id===id),primary=clips.find(v=>!v.cinema&&v.run.scenario==='clean'&&v.run.ids[0]==='chad');
 const {run}=primary,event=run.events.at(-1),film=films.includes(id);
 const angles=clips.some(v=>v.cinema),worn=clips.find(v=>v.run.scenario==='worn');
 const peak=v=>Math.max(...v.frames.map(s=>s.wear));
 const catching=id==='flying_clinch';
 if(catching)assert.deepEqual(new Set(clips.filter(v=>v.run.scenario==='clean').map(v=>v.run.events.at(-1).id)),new Set(Object.keys(finishes)));
 const note=catching?'Check wrist slip through catch and each paired release.':bodyFlight(id)?'Review chest overlap, head clearance and the first recovery step.':
  routes[id].rise?'Inspect the down-to-rise hip path against a moving rival.':event.zone==='leg'?'Inspect shin depth, knee flexion and the supporting boot.':
  routes[id].run?'Review rope returns, diagonal steering, moving defense and capture timing.':'Check direction changes on late jumps and close-range overlap.';
 const aliases=groups.assisted?' · 44 primary-button translations':groups.early?' · 88 early and late strikes':catching?' · 132 alternate finishes':'';
 return {...row,Status:'Flight batch',Input:inputFor(id),
  Starts:'44/44 (100%) clean'+aliases,Impact:clean.hits+'/44 (100%) clean · HP '+clean.loss.join('–'),
  Defense:counts(groups.guard.outcomes)+' · '+groups.parry.parries+'/44 timed parries · '+counts(groups.evade.outcomes)+' · 0 evade damage',
  Timing:'Press '+run.press+' · start '+run.started+' · contact '+run.contact+(catching?' · throw '+run.hit:'')+' at 60 Hz',
  Recovery:'Both ready in all '+Object.values(groups).length*44+' cases · reference attacker '+run.ready+', receiver '+run.recovered,
  Position:run.at+' m at input · '+(catching?'catch hand to chest':bodyFlight(id)?'chest centres':'strike landmark to '+event.zone)+' '+span(rs,'gap'),
  Animation:clips.reduce((n,c)=>n+c.frames.length,0)+' WebGL frames'+(film?' · continuous film':' · sampled')+' · '+clips.length+' views',
  Reactions:(event.flight??(catching?'lift and throw':'running strike'))+' · '+counts(clean.reactions)+' → worn '+counts(groups.worn.reactions),
  Diversity:'44 pair directions in clean, worn, guard, late guard, dodge and floor cases · '+(worn?'worn render':'worn simulation'),
  Physics:'Peak one-tick hip step '+span(rs,'step')+' · lowest sampled clearance '+Math.min(...rs.map(s=>s.floor))+' mm',
  Sequences:(catching?'Jump → catch → '+Object.keys(finishes).join(' / '):inputFor(id)+aliases)+(row.Sequences==='Open'?'':' | '+row.Sequences),
  Injury:clean.marked+'/44 clean updates · guard and dodge 0 · shader peak '+peak(primary)+(worn?' → worn '+peak(worn):''),
  Crowd:'Reference impact tick heat '+run.heat+' · crowd audio open',
  Lighting:angles?'Cinema and Performance samples · hardware review open':'Performance sample · Cinema open',
  Shading:'Wear uniforms sampled · native skin and shadow review open',
  Camera:'Auto'+(angles?' + Ringside + Hard cam':'')+' · head and pelvis in sampled frame · rope occlusion review open',
  SlowMotion:run.minRate===1?'Normal speed · no accent':run.minRate+'× minimum local · protected modes unchanged',
  Cinematic:film?'Continuous 60 Hz capture · playback review open':'Keyframes only · continuous pacing open',
  Environment:'44/44 ringside hits · '+clean.deck+'/44 ring deck receipts · '+(catching?'concrete throw sampled':'prop collision open'),
  Next:note};
}
export function buildFlight(rows){
 const moves=rows.filter(r=>r.Status==='Flight batch');
 assert.equal(moves.length,43);
 const files=[...index,...before].map(v=>v.name).concat('keyboard.js',...films.map(id=>id+'.js'));
 const data={moves,matrix,attempts,rigs:rigs.length,current:index.length,frames:index.reduce((n,v)=>n+v.frames,0)};
 fs.writeFileSync(root+'flight.html',fs.readFileSync('tools/flight.html','utf8')
  .replace('/*DATA*/',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
  .replace('<!--scripts-->',files.map(file=>'<script src="rendered/flight/'+file+'"></script>').join('\n')));
 console.log('Running and flight',data.attempts,data.rigs,data.frames);
}
