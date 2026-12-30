// docs/research/combat-atlas/motion.js
// Keep recorded command runs separate from archive groups. Keep each camera fixed across its sample window.
'use strict';
const byId = id => document.getElementById(id);
const tag = (name, text) => {
  const node = document.createElement(name);
  node.textContent = text;
  return node;
};
const ns = 'http://www.w3.org/2000/svg';
function shape(parent, name, attrs, text) {
  const node = document.createElementNS(ns, name);
  for (const [k,v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  parent?.append(node);
  return node;
}
function draw(row, at, view) {
  const angle = {side:0, reverse:Math.PI, front:Math.PI/2, top:0, oblique:.53}[view];
  const c = Math.cos(angle), s = Math.sin(angle);
  const project=encoded=>{
    const bytes=Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0)),data=new DataView(bytes.buffer);
    if(bytes.length!==row.size*180)throw Error('Truncated pose data for '+row.id);
    return Array.from({length:row.size*30},(_,i)=>{
      const [x,y,z]=[0,2,4].map(off=>data.getInt16(i*6+off,true));
      return [x*c-z*s,view==='top'?z:-y+(view==='oblique'?.18*(x*s+z*c):0)];
    });
  };
  const projected=project(row.data??samples[row.key]);
  // Both sides and the entire timeline use the same camera bounds.
  const bounds=row.otherFit?projected.concat(project(row.otherFit)):projected;
  const xs = bounds.map(p => p[0]), ys = bounds.map(p => p[1]);
  const cx = (Math.max(...xs)+Math.min(...xs))/2, cy = (Math.max(...ys)+Math.min(...ys))/2;
  const scale = Math.min(590/(Math.max(...xs)-Math.min(...xs)+370),275/(Math.max(...ys)-Math.min(...ys)+310));
  const svg = shape(null,'svg',{viewBox:'0 0 640 425',role:'img','aria-label':row.name + ' · ' + row.source + ' · sample ' + (at+1)});
  shape(svg,'title',{},row.id + ' / ' + row.source + ' / ' + row.key);
  shape(svg,'rect',{width:640,height:425,fill:'#09141d'});
  const label = (x,y,str,fill='#bbced9',size=13) => shape(svg,'text',{x,y,fill,'font-size':size,'font-family':'monospace'},str);
  label(14,21,row.id + '  /  ' + view + '  /  ' + row.source);
  label(14,321,'FRWF2   ·   ' + (row.data?'P'+(row.seat+1)+' RUN':'ARCHIVE')+'   /   ' + (row.ticks ? 'TICK ' + row.ticks[at] : 'SAMPLE ' + (at+1)) + '   /   NO CONTACT INFERENCE');
  const limbs = [[0,1],[1,2],[3,9],[6,12],[1,3],[1,9],[2,6],[2,12],[3,4],[4,5],[6,7],[7,8],[9,10],[10,11],[12,13],[13,14]];
  function frame(index,x,y,ratio) {
    const group = shape(svg,'g',{transform:'translate('+x+' '+y+') scale('+ratio+')'});
    const point = n => {
      const [px,py] = projected[n];
      return [(px-cx)*scale,(py-cy)*scale];
    };
    for (const seat of [1,0]) {
      const points = Array.from({length:15},(_,j)=>point(index*30+seat*15+j));
      const color = seat ? '#ffbd75' : '#71e3cc';
      // Outline each figure independently so overlapping hands and feet remain readable.
      for (const outline of [true,false]) {
        for (const [a,b] of limbs) {
          const [x1,y1] = points[a], [x2,y2] = points[b];
          const width = (a === 1 && b === 2 ? 15 : (a === 6 || a === 12 ? 10 : 7));
          shape(group,'line',{x1,y1,x2,y2,stroke:outline?'#09141d':color,
            'stroke-linecap':'round','stroke-width':width+(outline?4:0)});
        }
        for (const j of [0,4,5,7,8,10,11,13,14]) {
          const [cx,cy] = points[j];
          shape(group,'circle',{cx,cy,r:(j===0?14:5)+(outline?2:0),fill:outline?'#09141d':color});
        }
      }
    }
  }
  frame(at,320,163,1);
  for (let i=0;i<5;i++) {
    const n = Math.round(i*(row.size-1)/4);
    shape(svg,'rect',{x:128*i+3,y:334,width:122,height:86,rx:3,fill:'#112632',stroke:at===n?'#71e3cc':'#24424e'});
    frame(n,128*i+64,369,.19);
    label(128*i+12,410,row.ticks ? 't '+row.ticks[n] : '#'+(n+1),'#b4c7d3',12);
  }
  return svg;
}

const currentRuns=typeof ringsideRuns==='undefined'?[]:ringsideRuns.map(r=>({...r,ringside:true}));
const runs=[...(typeof fittedRuns==='undefined'?[]:fittedRuns),...currentRuns];
const comparisonAvailable=typeof fittedComparison!=='undefined'&&typeof comparisonFit==='function'&&
 typeof fittedRuns!=='undefined'&&typeof ringsideRuns!=='undefined'&&
 fittedComparison.groups[0].length===fittedRuns.length&&fittedComparison.groups[1].length===ringsideRuns.length;
const fittedViews=new Map();
if(comparisonAvailable){
  for(const [groupIndex,group] of fittedComparison.groups.entries()){
    for(const change of group.changes){
      const index=change.index+(groupIndex?fittedRuns.length:0);
      const original=runs[index],engine=comparisonFit(original,change);
      fittedViews.set(index,{original,engine,change});
    }
  }
}
function inQueue(row,queue) {
  const finding=row.audit?.result;
  switch(queue){
    case '': return true;
    case 'fitted': return runs.some(r=>r.id===row.id);
    case 'ringside': return currentRuns.some(r=>r.id===row.id);
    case 'gaps': return !!row.audit?.disposition;
    case 'nearby': return !!row.audit?.comparisons?.length;
    case 'blocked': return row.audit?.comparisons?.length===0;
    case 'audited': return !!finding;
    case 'component': return !!row.audit?.peers.length;
    case 'unseen': return ['no-impact-fixture','impact-unobserved'].includes(finding);
    case 'unmapped': return row.route==='unmapped';
    case 'absent': return row.route==='no-portable-fixture';
    case 'held': case 'impact': return row.route===queue;
    case 'shared': return row.shared.length>0;
    case 'unclear': return row.status==='Route unclear';
    case 'proxy': return row.sampledAction!==row.id;
    case 'name': return row.references.some(r=>r[2]==='name');
    default: return finding===queue || row.audit?.disposition===queue;
  }
}

function start() {
  const map = new Map(catalogRows.map(row => [row.id,row]));
  for (const [key,label] of [['entries','registry IDs'],['samples','archived poses'],['sequences','archive sequences'],
    ['sharedEntries','sharing an archive sequence'],['routeUnclear','disputed routes']]) {
    const item = tag('span','');
    item.append(tag('strong',motionReview[key].toLocaleString('en-US')), ' '+label);
    byId('summary').append(item);
  }
  byId('summary').append(tag('span',runs.length ? runs.length+' fitted command runs' : 'Archive only · fitted-data.js unavailable'));
  byId('scope').textContent = 'Rules ' + motionReview.rules + ' · Quality CSV ' + motionReview.source.revision.slice(0,12) +
    ' · Historical roster SHA-256 ' + motionReview.archiveSha256.slice(0,12);
  const option = row => new Option(row.name+' · '+row.id,row.id);
  const [a,b] = ['A · Filtered inventory','B · Full inventory'].map(title => {
    const card = byId('card').content.firstElementChild.cloneNode(true);
    card.querySelector('label span').textContent = title;
    byId('cards').append(card);
    const select = card.querySelector('select');
    select.onchange = render;
    card.querySelector('.track').onchange = render;
    card.querySelector('.engine-fit').onchange=()=>render();
    card.querySelector('.save').onclick = () => {
      const svg = card.querySelector('svg');
      const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));
      const link = document.createElement('a');
      link.href = url;
      const sample=current(select);
      link.download = sample.id+'-'+card.querySelector('.track').value+(sample.engine?'-884073e':'')+'-'+byId('angle').value+'-'+svg.dataset.sample+'.svg';
      link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    };
    return select;
  });
  function current(select) {
    const row = map.get(select.value), track = select.closest('article').querySelector('.track');
    const focus=byId('queue').value==='ringside';
    const trackId=row.id+(focus?':ringside':'');
    if (track.dataset.id!==trackId) {
      track.dataset.id=trackId;
      const options=[];
      for(const [index,run] of runs.entries()){
        const comparison=row.audit?.comparisons?.includes(run.id);
        if(run.id!==row.id && (!comparison || run.ringside))continue;
        const label=(comparison?'Comparison · ':run.ringside?'Ringside · ':'')+'P'+(run.seat+1)+' · '+run.id+' · '+run.command;
        options.push(new Option(label,'run-'+index));
      }
      if(focus || row.audit?.disposition){
        options.sort((a,b)=>Number(b.text.startsWith('Ringside · '))-Number(a.text.startsWith('Ringside · ')));
      }
      track.replaceChildren(...options,new Option('Archive · '+row.source,'archive'));
      track.disabled=!options.length;
    }
    if(track.value==='archive')return row;
    const index=Number(track.value.slice(4)),fit=fittedViews.get(index);
    const engine=comparisonAvailable&&select.closest('article').querySelector('.engine-fit').checked;
    const run=fit&&engine?fit.engine:runs[index];
    const kind=run.outcome==='block'?'Blocked':run.outcome==='evade'?'Evaded':run.type==='impact'?'Surface event':'Command run';
    return {...run,name:map.get(run.id)?.name??run.id,engine,source:kind+(engine?' · 884073e':''),
      change:fit?.change,otherFit:fit&&(engine?fit.original:fit.engine).data};
  }
  function paint(select, updateText) {
    const card = select.closest('article'), row = map.get(select.value), sample=current(select);
    const at = Math.round(+byId('position').value*(sample.size-1)/100);
    const svg = draw(sample,at,byId('angle').value);
    svg.dataset.sample = at+1;
    card.querySelector('.stage').replaceChildren(svg);
    card.querySelector('small').textContent = 'Sample '+(at+1)+' / '+sample.size+(sample.ticks?' · tick '+sample.ticks[at]:' · untimed');
    if (!updateText) return;
    const toggle=card.querySelector('.fit-toggle'),details=card.querySelector('.fit-delta');
    toggle.hidden=details.hidden=!comparisonAvailable||!sample.data;
    if(!details.hidden){
      const change=sample.change;
      const side=change?.at%90>=45?'receiver':'initiator';
      details.textContent=change?'Largest axis change · '+change.peak+' mm · '+side+' · tick '+
        sample.ticks[Math.floor(change.at/90)]:'Same fitted coordinates on both revisions';
    }
    card.querySelector('h2').textContent = row.name;
    card.querySelector('.restriction').textContent = row.audit?.disposition ?
      (sample.ringside?'Ringside run for catalog ID '+row.id+'.':sample.data?
        'Showing a separate comparison for catalog ID '+row.id+'.':'Archive pose for catalog ID '+row.id+'.') : '';
    card.querySelector('output').textContent = sample.source+' / '+sample.pair.join(' → ');
    const events=card.querySelector('.events');
    events.replaceChildren();
    if(sample.data){
      card.querySelector('.sample').textContent = sample.command+' · '+sample.action+' · recorded '+sample.id;
      const jump=(label,tick)=>{
        const button=tag('button',label+' · '+tick);
        button.onclick=()=>{
          slider.value=Math.round(sample.ticks.indexOf(tick)*100/(sample.size-1));
          render(false);
        };
        events.append(button);
      };
      if(sample.inputTick)jump(sample.outcome==='block'?'Guard':'Roll',sample.inputTick);
      const eventLabel=sample.outcome==='block'?'Blocked':sample.outcome==='evade'?'Evaded':
        sample.id==='event:pressure'?'Hold':sample.id==='event:drag'?'Drag':
        sample.type==='impact'?'Surface':sample.type==='grip'?'Grip':sample.type==='squeeze'?'Squeeze':'Hit';
      jump(eventLabel,sample.tick);
      if(sample.contact!==sample.tick)jump('Landing',sample.contact);
      jump('Ready',sample.ready);
    }else{
      card.querySelector('.sample').textContent = (row.seed !== undefined?'Seed '+row.seed+' · seat '+(row.slot+1)+' · ':'') +
        'Sampled action '+row.sampledAction+' · '+row.mode+(row.sampledAction!==row.id?' (different ID)':'');
    }
    const shared = card.querySelector('.shared');
    shared.replaceChildren(row.shared.length?'Archive coordinates shared with ':'Unique coordinates in the archive.');
    for (const id of row.shared) {
      const link = tag('a',id);
      link.href = '#'+row.id+','+id;
      shared.append(link,' ');
    }
    const info = card.querySelector('dl');
    info.replaceChildren();
    function add(label,value) { info.append(tag('dt',label),tag('dd',value)); }
    if(row.audit){
      const audit=row.audit;
      if(sample.ringside)add('Local singles',sample.command);
      add('Baseline audit',audit.result.replaceAll('-',' '));
      if(audit.disposition)add('Baseline gap',audit.disposition.replaceAll('-',' '));
      add('Baseline finding',audit.detail);
      if(audit.steps)add(audit.disposition?'Comparison':'Probe',audit.steps);
      if(audit.ticks)add('Event ticks',audit.ticks);
      if(audit.defense)add('Defense',audit.defense);
      if(audit.peers.length)add('Same component',audit.peers.join(', '));
      add('Baseline task',audit.task);
    }
    add('Registry',row.registry+' · '+row.binding);
    if (row.route) {
      const label = {
        held: 'Portable in ' + row.heldVenues.length + ' venues',
        impact: 'Scenery or break event on another action.',
        unmapped: 'Unavailable from held and impact selectors.',
        'no-portable-fixture': 'No matching portable preset and held profile'
      }[row.route];
      add('Selector', row.selector + ' · ' + label);
    }
    if (row.throwFamily) add('Throw lookup',row.throwFamily+' · '+row.throwTicks+' ticks');
    if (row.contact !== undefined) add('Mat definition','Contact '+row.contact+' · end '+row.end+' ticks');
    if (row.fixtureEvents?.length) add('Fixture events',row.fixtureEvents.map(e=>[e.kind,e.outcome,'@'+e.t].filter(Boolean).join(' ')).join(' · '));
    add('Register',row.status);
    add('Input record',row.input);
    add('Register task',row.next);
    add('Signoff',row.signoff);
    card.querySelector('summary').textContent = row.references.length+' atlas references';
    const refs = card.querySelector('.refs');
    refs.replaceChildren();
    for (const [id,name,kind] of row.references) {
      const link = tag('a',name+' · '+kind);
      link.href = 'index.html#'+id;
      refs.append(link,document.createElement('br'));
    }
  }
  const slider = byId('position');
  function render(updateText=true) {
    if (!a.value || !b.value) return;
    const left = map.get(a.value), right = map.get(b.value);
    byId('compare').disabled = !left.shared.length;
    const x=current(a),y=current(b);
    byId('compare-fit').disabled=!comparisonAvailable||!x.data;
    byId('notice').textContent = x.key===y.key?'Identical displayed coordinates':
      left.key===right.key?'Shared archive · displayed samples differ':'Different displayed coordinates';
    byId('fraction').textContent = slider.value+'%';
    byId('back').disabled = +slider.value===0;
    byId('next').disabled = +slider.value===100;
    paint(a,updateText);
    paint(b,updateText);
    if (updateText) history.replaceState(null,'','#'+left.id+','+right.id);
  }
  function filter(preferred) {
    const value = preferred ?? a.value;
    const text = byId('search').value.trim().toLowerCase(), origin = byId('origin').value;
    const rows = catalogRows.filter(row => (!origin || row.source===origin) &&
      (!text || [row.name,row.id,row.category,row.binding,row.audit?.steps,row.audit?.result,row.audit?.disposition,row.audit?.task,...row.references.flat()].join(' ').toLowerCase().includes(text)) &&
      inQueue(row,byId('queue').value));
    a.replaceChildren(...rows.map(option));
    if (rows.some(row=>row.id===value)) a.value = value;
    byId('count').textContent = rows.length+' / '+catalogRows.length+' entries';
    byId('empty').hidden = !!rows.length;
    byId('results').hidden = !rows.length;
    byId('compare').disabled = !rows.length;
    byId('compare-fit').disabled = !rows.length;
    if (rows.length) render();
  }
  function reset(id) {
    for (const name of ['search','origin','queue']) byId(name).value = '';
    filter(id);
  }
  function restore() {
    const [x,y] = location.hash.slice(1).split(',');
    const first = map.get(x) ?? map.get('exploder_suplex') ?? catalogRows[0];
    b.value = map.has(y) ? y : first.shared[0] ?? catalogRows.find(r=>r.id!==first.id).id;
    reset(first.id);
  }
  b.replaceChildren(...catalogRows.map(option));
  for (const [source,n] of Object.entries(motionReview.sources)) byId('origin').add(new Option(source+' · '+n,source));
  for (const name of ['search','origin','queue']) byId(name).oninput = () => filter();
  byId('reset').onclick = () => reset();
  byId('compare-fit').onclick=()=>{
    const x=current(a);
    if(!x.data||!comparisonAvailable)return;
    b.value=a.value;
    current(b);
    const left=a.closest('article'),right=b.closest('article');
    right.querySelector('.track').value=left.querySelector('.track').value;
    left.querySelector('.engine-fit').checked=false;
    right.querySelector('.engine-fit').checked=true;
    if(x.change)slider.value=Math.round(Math.floor(x.change.at/90)*100/(x.size-1));
    render();
  };
  byId('compare').onclick = () => {
    b.value = map.get(a.value).shared[0];
    for(const select of [a,b]){
      current(select);
      select.closest('article').querySelector('.track').value='archive';
    }
    render();
  };
  slider.oninput = byId('angle').onchange = () => render(false);
  for (const [button,step] of [['back',-1],['next',1]]) byId(button).onclick = () => {
    const max = current(a).size-1;
    slider.value = Math.round((Math.round(+slider.value*max/100)+step)*100/max);
    render(false);
  };
  window.addEventListener('hashchange',restore);
  restore();
}
if (typeof motionReview === 'undefined') {
  byId('summary').textContent = 'Keep motion-data.js alongside this page to load the archive.';
  byId('results').hidden = true;
} else start();
