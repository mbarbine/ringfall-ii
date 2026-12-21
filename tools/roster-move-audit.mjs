import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {moves,roster} from '../src/league.js';
import {createMatch,step} from '../src/simulation.js';
import {actions as matActions} from '../src/mat-exchange.js';

// Mat actions have their own authority and are not necessarily league moves.
// The active span isn't declared for this family: don't infer one from a pose.
const registry={...moves};
for(const [id,m] of Object.entries(matActions)) if(!registry[id]) registry[id]={
  id,displayName:m.name,category:'mat',anticipationDuration:m.contact/60,
  maximumRange:m.range,staminaCost:m.cost,
};

const out=process.argv[2]??'test-results/roster-move-audit';
const revision=process.argv[3]??'working tree';
const ticks=3000;
const signature=id=>`signature_${id}`;
const families=['chain','kicks','powerMoves'];
const evidence=Object.fromEntries(roster.map(f=>[f.id,{}]));
const runs=[];
const bucket=(id,move)=>evidence[id][move]??={starts:0,hit:0,guarded:0,miss:0};
const covers=mode=>['attack','throw','grip','mat','taunt','pickup'].includes(mode);
const outcome=e=>e.outcome==='hit'?'hit':/block|guard|parry/.test(e.outcome)?'guarded':/miss|evad|short/.test(e.outcome)?'miss':null;
for(const [index,wrestler] of roster.entries()){
  const opponent=roster[(index+1)%roster.length];
  for(const seat of [0,1]){
    const ids=seat?[opponent.id,wrestler.id]:[wrestler.id,opponent.id];
    const seed=1700+index*2+seat, venue=seat?'turkey_dome':'dome';
    const m=createMatch({mode:'singles',ids,venue,seed,spacing:'footwork-v3',directRoutes:'ring-v1'});
    let active=null, serial=-1;
    for(let i=0;i<ticks&&!m.result;i++){
      step(m);
      const f=m.players[seat];
      const id=f.inside?.id??f.objectMove?.moveId??f.matPlay?.id??f.action;
      const key=covers(f.mode)&&registry[id]?[id,f.actionInstance,f.inside?.t].join('/'):null;
      if(key&&key!==active){
        const row=bucket(wrestler.id,id);
        row.starts++;
        row.exampleStart??={seed,venue,seat,tick:m.tick,opponent:opponent.id};
      }
      active=key;
      for(const e of m.events){
        if(e.n<=serial||e.slot!==seat)continue;
        const move=e.moveId??e.move, result=outcome(e);
        if(!registry[move]||!result)continue;
        const row=bucket(wrestler.id,move);
        row[result]++;
        row.exampleContact??={seed,venue,seat,tick:e.t,outcome:e.outcome,opponent:opponent.id};
      }
      serial=m.serial;
    }
    runs.push({wrestler:wrestler.id,opponent:opponent.id,seed,venue,seat,ticks:m.tick,finished:!!m.result});
  }
}
const ids=new Set(roster.map(f=>signature(f.id)));
const catalog=Object.values(registry).map(m=>({id:m.id,name:m.displayName,category:m.category,animation:m.animationKey??null,wind:m.anticipationDuration,active:m.activeDuration,recovery:m.recoveryDuration,range:m.maximumRange,stamina:m.staminaCost,owner:ids.has(m.id)?m.id.slice(10):null}));
const wrestlers=roster.map(f=>({id:f.id,name:f.name,signature:signature(f.id),style:Object.fromEntries(families.map(k=>[k,f.style?.[k]??[]]))}));
const bundle={revision,catalog,wrestlers,runs,evidence};
await mkdir(out,{recursive:true});
const json=JSON.stringify(bundle);
await writeFile(join(out,'move-evidence.json'),json+'\n');
const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Ringfall II | Roster move evidence</title><style>
body{font:16px/1.5 system-ui;margin:2rem auto;padding:0 1rem;max-width:100rem;color:#e5edf8;background:#111827} h1{margin-bottom:0} a{color:#93c5fd} label{display:inline-flex;flex-direction:column;margin:.6rem .8rem .7rem 0} input,select{padding:.5rem;background:#1e293b;color:#eef;border:1px solid #64748b;border-radius:.4rem;font:inherit} table{border-collapse:collapse;width:100%} th,td{padding:.5rem;text-align:left;border-bottom:1px solid #334155;vertical-align:top} th{background:#1e293b} .table{overflow:auto} code{color:#bae6fd} small{color:#bac7d5}
</style><h1>Ringfall II: roster move evidence</h1><p id="summary"></p><p>Pick a wrestler. Their named signature and style-selected moves are marked separately from catalog candidates. <strong>Catalog only</strong> means availability and presentation were not established by this run, not that the move is broken. CPU observations are simulation, not proof of player controls, rendered quality, or hardware latency. Timing is the catalog default, not a measured input window.</p><label>Wrestler<select id="fighter"></select></label><label>Find a move<input id="filter" type="search" placeholder="Name, ID, category"></label><label>Evidence<select id="mode"><option value="">All</option><option value="observed">Observed</option><option value="style">Signature and style</option><option value="gap">Catalog only</option></select></label><p id="count"></p><div class="table"><table><thead><tr><th>Move</th><th>Roster role / category</th><th>Wind / active / recovery (ms)</th><th>Range / stamina</th><th>Animation key</th><th>Simulation evidence</th><th>Still to verify</th></tr></thead><tbody id="entries"></tbody></table></div>
<script id="data" type="application/json">${json.replaceAll('<','\\u003c')}</script>
<script>
const d=JSON.parse(document.getElementById('data').textContent), f=document.getElementById('fighter'), q=document.getElementById('filter'), mode=document.getElementById('mode'), body=document.getElementById('entries');
document.getElementById('summary').textContent=d.wrestlers.length+' wrestlers · '+d.catalog.length+' registry entries · '+d.runs.length+' deterministic simulations · baseline '+d.revision;
for(const w of d.wrestlers){const o=document.createElement('option');o.value=w.id;o.textContent=w.name;f.append(o)}
const t=x=>Number.isFinite(x)?Math.round(x*1000):'—';
function render(){
 const w=d.wrestlers.find(x=>x.id===f.value), needle=q.value.toLowerCase().trim();
 const rows=d.catalog.flatMap(m=>{
  if(m.owner&&m.owner!==w.id)return [];
  if(needle&&!(m.name+' '+m.id+' '+m.category).toLowerCase().includes(needle))return [];
  const roles=Object.entries(w.style).filter(([,list])=>list.includes(m.id)).map(([k])=>k);
  const role=m.owner?'Own signature':roles.length?roles.join(', '):'Catalog candidate';
  const e=d.evidence[w.id][m.id], sample=e?.exampleContact??e?.exampleStart;
  if((mode.value==='observed'&&!e)||(mode.value==='gap'&&e)||(mode.value==='style'&&!m.owner&&!roles.length))return [];
  return [[m.name+' ('+m.id+')',role+' · '+m.category,[m.wind,m.active,m.recovery].map(t).join(' / '),(m.range??'—')+' / '+(m.stamina??'—'),m.animation??(m.category==='mat'?'Dedicated mat state':'No catalog key'),e?e.starts+' starts · '+e.hit+' hits · '+e.guarded+' guarded · '+e.miss+' misses'+(sample?' · seed '+sample.seed+', '+sample.venue+', seat '+(sample.seat+1)+', tick '+sample.tick:''):'Catalog only',e?'Player input, render/contact pose, cue sync, device timing':'Legal route, outcomes, presentation and timing']];
 });
 body.replaceChildren(...rows.map(cells=>{const tr=document.createElement('tr');for(const c of cells){const td=document.createElement('td');td.textContent=c;tr.append(td)}return tr}));
 document.getElementById('count').textContent=rows.length+' rows for '+w.name;
}
[f,q,mode].forEach(el=>el.addEventListener('input',render));render();
</script></html>`;
await writeFile(join(out,'Ringfall-Roster-Move-Evidence.html'),html);
console.log(JSON.stringify({wrestlers:roster.length,catalog:catalog.length,runs:runs.length,observedIds:new Set(Object.values(evidence).flatMap(v=>Object.keys(v))).size,observedPairs:Object.values(evidence).reduce((n,v)=>n+Object.keys(v).length,0),ticks:runs.reduce((n,r)=>n+r.ticks,0)}));

