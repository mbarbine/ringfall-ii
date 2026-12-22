// docs/research/combat-atlas/motion.js
// Render the archived coordinates directly. Keep each camera fixed across its sample window.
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
  const bytes = Uint8Array.from(atob(samples[row.key]), c => c.charCodeAt(0));
  const data = new DataView(bytes.buffer);
  if (bytes.length !== row.size * 180) throw Error('Truncated pose data for ' + row.id);
  const angle = {side:0, reverse:Math.PI, front:Math.PI/2, top:0, oblique:.53}[view];
  const c = Math.cos(angle), s = Math.sin(angle);
  const projected = Array.from({length:row.size * 30}, (_,i) => {
    const [x,y,z] = [0,2,4].map(off => data.getInt16(i*6 + off,true));
    return [x*c-z*s, view === 'top' ? z : -y + (view === 'oblique' ? .18*(x*s+z*c) : 0)];
  });
  const xs = projected.map(p => p[0]), ys = projected.map(p => p[1]);
  const cx = (Math.max(...xs)+Math.min(...xs))/2, cy = (Math.max(...ys)+Math.min(...ys))/2;
  const scale = Math.min(590/(Math.max(...xs)-Math.min(...xs)+370),275/(Math.max(...ys)-Math.min(...ys)+310));
  const svg = shape(null,'svg',{viewBox:'0 0 640 425',role:'img','aria-label':row.name + ' · ' + row.source + ' · sample ' + (at+1)});
  shape(svg,'title',{},row.id + ' / ' + row.source + ' / ' + row.key);
  shape(svg,'rect',{width:640,height:425,fill:'#09141d'});
  const label = (x,y,str,fill='#bbced9',size=13) => shape(svg,'text',{x,y,fill,'font-size':size,'font-family':'monospace'},str);
  label(14,21,row.id + '  /  ' + view + '  /  ' + row.source);
  label(14,321,'FRWF2   ·   ARCHIVE   /   ' + (row.ticks ? 'TICK ' + row.ticks[at] : 'SAMPLE ' + (at+1)) + '   /   NO CONTACT INFERENCE');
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

function inQueue(row,queue) {
  const finding=row.audit?.result;
  switch(queue){
    case '': return true;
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
    default: return finding===queue;
  }
}

function start() {
  const map = new Map(catalogRows.map(row => [row.id,row]));
  for (const [key,label] of [['entries','registry IDs'],['samples','paired poses'],['sequences','coordinate sequences'],
    ['sharedEntries','IDs sharing a sequence'],['routeUnclear','unclear routes']]) {
    const item = tag('span','');
    item.append(tag('strong',motionReview[key].toLocaleString('en-US')), ' '+label);
    byId('summary').append(item);
  }
  byId('scope').textContent = 'Rules ' + motionReview.rules + ' · Quality CSV ' + motionReview.source.revision.slice(0,12) +
    ' · Historical roster SHA-256 ' + motionReview.archiveSha256.slice(0,12);
  const option = row => new Option(row.name+' · '+row.id,row.id);
  const [a,b] = ['A · Filtered inventory','B · Full inventory'].map(title => {
    const card = byId('card').content.firstElementChild.cloneNode(true);
    card.querySelector('label span').textContent = title;
    byId('cards').append(card);
    const select = card.querySelector('select');
    select.onchange = render;
    card.querySelector('button').onclick = () => {
      const svg = card.querySelector('svg');
      const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));
      const link = document.createElement('a');
      link.href = url;
      link.download = select.value+'-'+byId('angle').value+'-'+svg.dataset.sample+'.svg';
      link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    };
    return select;
  });
  function paint(select, updateText) {
    const card = select.closest('article'), row = map.get(select.value);
    const at = Math.round(+byId('position').value*(row.size-1)/100);
    const svg = draw(row,at,byId('angle').value);
    svg.dataset.sample = at+1;
    card.querySelector('.stage').replaceChildren(svg);
    card.querySelector('small').textContent = 'Sample '+(at+1)+' / '+row.size+(row.ticks?' · tick '+row.ticks[at]:' · untimed');
    if (!updateText) return;
    card.querySelector('h2').textContent = row.name;
    card.querySelector('output').textContent = row.category+' / '+row.source+' / '+row.pair.join(' → ');
    card.querySelector('.sample').textContent = (row.seed !== undefined?'Seed '+row.seed+' · seat '+(row.slot+1)+' · ':'') +
      'Sampled action '+row.sampledAction+' · '+row.mode+(row.sampledAction!==row.id?' (different ID)':'');
    const shared = card.querySelector('.shared');
    shared.replaceChildren(row.shared.length?'Same coordinates as ':'No other identical sequence in this sample.');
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
      add('Route audit',audit.result.replaceAll('-',' '));
      add('Finding',audit.detail);
      if(audit.steps)add('Probe',audit.steps);
      if(audit.ticks)add('Event ticks',audit.ticks);
      if(audit.defense)add('Defense',audit.defense);
      if(audit.peers.length)add('Same component',audit.peers.join(', '));
      add('Next check',audit.task);
    }
    add('Registry',row.registry+' · '+row.binding);
    if (row.route) {
      const label = {
        held: 'Portable in ' + row.heldVenues.length + ' venues',
        impact: 'Scenery or break event on another action.',
        unmapped: 'Review thrust, drop or leap routing.',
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
    byId('notice').textContent = left===right?'Same registry entry':left.key===right.key?
      'Identical archived coordinates':'Different archived coordinates';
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
      (!text || [row.name,row.id,row.category,row.binding,row.audit?.steps,row.audit?.result,...row.references.flat()].join(' ').toLowerCase().includes(text)) &&
      inQueue(row,byId('queue').value));
    a.replaceChildren(...rows.map(option));
    if (rows.some(row=>row.id===value)) a.value = value;
    byId('count').textContent = rows.length+' / '+catalogRows.length+' entries';
    byId('empty').hidden = !!rows.length;
    byId('results').hidden = !rows.length;
    byId('compare').disabled = !rows.length;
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
  byId('compare').onclick = () => { b.value = map.get(a.value).shared[0]; render(); };
  slider.oninput = byId('angle').onchange = () => render(false);
  for (const [button,step] of [['back',-1],['next',1]]) byId(button).onclick = () => {
    const max = map.get(a.value).size-1;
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
