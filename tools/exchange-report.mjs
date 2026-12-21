// tools/exchange-report.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {fighters} from '../src/league.js';
import {paths,counters,exchangeSequence} from './exchange-sequence.js';
import {checkExchange,variants} from './exchange-matrix.mjs';
const root='docs/evidence/',dir=root+'rendered/exchange/';
const read=p=>fs.readFileSync(dir+p,'utf8'),json=p=>JSON.parse(read(p));
const matrix=json('matrix.json'),rigs=json('rigs.json'),index=json('index.json'),before=json('before.json');
const films=['punchKick','step_kick','eagle_suplex'];
const views=index.map(({id,name,opts,cinema,frames})=>{
 const s=read(name),v=JSON.parse(s.slice(s.indexOf('(')+1,s.lastIndexOf(')')));
 assert.equal(v.run.id,id);
 assert.equal(v.cinema,cinema);
 assert.equal(v.frames.length,frames);
 assert.deepEqual(v.run,exchangeSequence(id,opts));
 checkExchange(v.run);
 assert.ok(v.frames.every(f=>f.extent<1&&f.src.startsWith('data:image/jpeg;base64,')),name);
 for(const t of cinema?[v.run.events.at(-1).t]:v.run.events.map(e=>e.t))
  assert.ok(v.frames.some(f=>f.tick===t),name);
 if(!cinema&&v.run.ropes.length)assert.ok(v.frames.some(f=>f.tick===v.run.ropes[0]&&f.ropes>0),name);
 return v;
});
const names={
 punchKick:'Rope return · Punch → Kick',kickPunch:'Rope return · Kick → Punch',hookPunch:'Diagonal hook → Punch',
 sweepPunch:'Diagonal sweep → Punch',punchBrow:'Punch → Headbutt',clothesline:'Running clothesline',knee:'Jumping knee',
 forearm:'Diving forearm',longKick:'Runway kick',drive:'Spear',brake:'Guard cancels launch',
 interceptHand:'Intercept · Punch',interceptFoot:'Intercept · Kick',cutAcross:'Lateral escape',
 retreat:'Retreat out of reach',heldGuard:'Held guard',slip:'Weave away',parry:'Timed guard'
};
const cue={return_high_cross:'Punch',corkscrew_uppercut:'Up + Punch',check_hook:'Across + Punch',
 shovel_hook:'Down + Punch',return_sweep_kick:'Kick',wheel_kick:'Up + Kick',step_kick:'Toward + Kick',
 arm_drag:'Grab',crater_spinebuster:'Slam',eagle_suplex:'Up + Slam',tide_side_toss:'Left + Slam'};
const span=(rs,k)=>Math.min(...rs.map(r=>r[k]))+'–'+Math.max(...rs.map(r=>r[k]));
const counts=obj=>Object.entries(obj).map(([k,n])=>n+' '+k).join(', ');
const add=(row,key,str)=>{if(!row[key].split(' · ').includes(str))row[key]+=' · '+str};
export function buildExchange(rows){
 const moves=[],links={};
 for(const id of Object.keys({...paths,...counters})){
  const groups=Object.values(matrix[id]);
  assert.equal(groups.length,variants(id).length);
  for(const g of groups)assert.equal(g.runs,44);
  const clips=views.filter(v=>v.run.id===id),{run:r}=clips[0],primary=groups[0];
  const last=r.events.at(-1),rs=rigs.filter(v=>v.id===id),counter=counters[id];
  const entry=rows.find(v=>v.ID===id);
  const inputs=r.presses.map(p=>p.act).join(' → ');
  for(const k of new Set(groups.flatMap(g=>Object.keys(g.outcomes).map(s=>s.split('/')[0])))){
   (links[k]??=[]).push(id);
  }
  const timing=r.events.map(e=>e.id+' '+e.result+' @ '+e.t).join(' → ')||'Brake @ '+r.brake;
  const slam=counter?.[0]==='slam',cinema=clips.some(v=>v.cinema);
  const row={ID:id,Move:counter?entry.Move:names[id],
   Groups:counter?'Reversal':r.ropes.length?'Rope return':'Moving defense',
   Input:counter?'Parry the incoming kick → '+cue[id]+(slam?' within 16 ticks':' within 26 ticks'):
    r.brake?'Sprint into ropes → hold Guard on release':
    (r.ropes.length?'Sprint into ropes → ':'Sprint → ')+inputs+' · '+(paths[id]?.z?'diagonal':paths[id]?.x===.36?'light forward stick':'forward'),
   Timing:timing,Recovery:'Both ready at tick '+r.done+' · '+Math.min(...groups.map(g=>g.recovery[0]))+'–'+Math.max(...groups.map(g=>g.recovery[1]))+' ticks from last outcome across all setups',
   Animation:clips.reduce((n,v)=>n+v.frames.length,0)+' frames · '+clips.length+' recordings',
   Reactions:counts(primary.reactions)+(counter?' · worn target '+counts(matrix[id].worn.reactions):''),
   Physics:counter?'Peak hip travel per tick '+span(rs,'peak')+' mm · lowest clearance '+Math.min(...rs.map(x=>x.low))+' mm':
    r.ropes.length?'Rebound event and visible rope under load':'Motion and outcome sampled',
   Environment:r.ropes.length?'44 real rebounds on the Dome ropes':last.type==='throw'?'44 canvas and deck events per setup':'Dome · inside ring',
   Crowd:'Peak heat '+r.heat+' on reference run · sound open',
   Camera:'Auto'+(cinema?' + Ringside and Hard cam':'')+' · sampled head and pelvis inside frame',
   SlowMotion:r.minRate+'× minimum local rate · review films use fixed time',
   Cinematic:films.includes(id)?'Continuous film · review cut and pace':'Selected frames · continuous pacing open',
   Next:counter?last.type==='throw'?'Inspect hands, weight transfer, rotation and separation through the landing.':
    'Check visible contact, recoil and return to stance with both defender heights.':'Review timing with a human opponent and unplanned direction changes.'};
  if(counter){
   assert.equal(rs.length,44);
   for(const slot of [0,1])assert.deepEqual(new Set(rs.map(v=>v.ids[slot?v.slot:1-v.slot])),new Set(Object.keys(fighters)));
   assert.ok(rs.every(v=>v.low>=-2&&(last.type==='throw'?v.seam!=null&&v.seam<=10:v.gap>0&&v.gap<=240)),id);
   for(const g of groups)assert.equal(g.outcomes[id+'/hit'],44);
   const n=groups.length*44;
   Object.assign(row,{Status:'Reversal batch',Starts:n+'/'+n+' replies after successful defense',
    Impact:n+'/'+n+' (100%) in scripted windows · reference event loss '+last.loss,
    Defense:slam?'Timed parry only · late Slam can fall back to arm drag':'Parry and successful weave tested',
    Position:last.type==='throw'?'Handoff to down pose '+span(rs,'seam')+' mm':'Limb tip to '+last.zone+' joint '+span(rs,'gap')+' mm',
    Diversity:groups.length+' setups · fresh and worn targets · 44 directions each',
    Injury:n+' damage map updates · visible severity open',Lighting:cinema?'Cinema and Performance · native GPU open':'Performance sample · Cinema open',
    Shading:'Shader and skin review open'});
   const tags=entry.Groups;
   Object.assign(entry,row,{Groups:tags});
   add(entry,'Groups','Reversal');
   add(entry,'Sequences',timing);
  }
  moves.push(row);
 }
 for(const row of rows)if(links[row.ID]){
  for(const key of links[row.ID])if(!counters[key]){
   add(row,'Sequences','Exchange · '+names[key]);
   if(paths[key]?.chain)add(row,'Groups','Combo');
  }
 }
 assert.equal(rows.filter(r=>r.Status==='Reversal batch').length,11);
 const files=[...index,...before].map(v=>v.name).concat('keyboard.js','slam.js',...films.map(id=>id+'.js'));
 const data={moves,matrix,attempts:Object.values(matrix).flatMap(Object.values).reduce((n,g)=>n+g.runs,0),
  rigs:rigs.length,current:index.length,frames:index.reduce((n,v)=>n+v.frames,0)};
 assert.equal(data.attempts,2112);
 fs.writeFileSync(root+'exchange.html',fs.readFileSync('tools/exchange.html','utf8')
  .replace('/*DATA*/',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
  .replace('<!--scripts-->',files.map(file=>'<script src="rendered/exchange/'+file+'"></script>').join('\n')));
 console.log('Running exchanges and counters',data.attempts,data.rigs,data.frames);
 return links;
}
