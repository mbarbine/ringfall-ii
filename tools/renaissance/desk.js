// This function is serialized into a CSP-hashed script in a local report.
// All data cells use textContent. No network, local storage or URL parameters.
export function install(data){
  const $=id=>document.getElementById(id);
  const el=(tag,t,cls)=>{
    const e=document.createElement(tag);
    if(t!==undefined)e.textContent=t;
    if(cls)e.className=cls;
    return e;
  };
  const {revision,qualified,stabilization:f,observations,inventory,gates,expiresAt}=data;
  $('commit').textContent=revision;
  $('build').textContent='Rules '+data.rules+'   /   Three '+data.three+'   /   '+data.node;
  const counters=[[qualified+'/14','R gates qualified'],[f.acceptedBatches+'/11','F batches accepted'],
    [f.completeMoves+'/539','Moves accepted'],[f.passedStages+'/16','Stages recorded']];
  for(const [value,name] of counters){
    const cell=el('div');
    cell.append(el('strong',value),el('span',name));$('counters').append(cell);
  }
  const rows=[
    ...gates.map(g=>({group:'Qualification',gate:g.id,subject:g.scope,state:g.status,metrics:{
      Entry:g.entry,Checks:g.checks.join(' · '),Exit:g.exit,Review:g.review,
      'Evidence coverage':g.supplied+' of '+g.checks.length,
      ...Object.fromEntries(g.records.map(r=>[r.check,r.outcome+' · '+r.sha256]))}})),
    ...observations,
    ...inventory.map(id=>({group:'Move inventory',subject:id,state:'Inventory only',gate:'F07',
      metrics:{Scope:'Pinned move identity. Check its individual route, start, defense, reaction and recovery receipt.'}}))
  ];
  function options(id,values){
    for(const v of new Set(values))$(id).add(new Option(v,v));
  }
  options('group',rows.map(r=>r.group));options('state',rows.map(r=>r.state));
  let page=0;
  const size=40;
  function render(){
    const words=$('query').value.toLowerCase().split(/\s+/).filter(Boolean);
    const matches=rows.filter(r=>(!$('group').value||r.group===$('group').value)&&
      (!$('state').value||r.state===$('state').value)&&
      words.every(w=>JSON.stringify(r).toLowerCase().includes(w)));
    const start=page*size;
    $('count').textContent=matches.length?(start+1)+'–'+Math.min(matches.length,start+size)+' of '+matches.length:'No matching records';
    $('prev').disabled=!page;$('next').disabled=(start+size)>=matches.length;
    $('list').replaceChildren();
    for(const r of matches.slice(start,start+size)){
      const item=el('details'),row=el('summary');
      const warning=['BLOCKED','Review hold'].includes(r.state);
      row.append(el('code',r.gate),el('strong',r.subject),el('span',r.group),
        el('span',r.state,warning?'warn':'status'));
      const dl=el('dl');
      for(const [k,v] of Object.entries(r.metrics))dl.append(el('dt',k),el('dd',String(v)));
      if(r.artifact)dl.append(el('dt','Artifact SHA-256'),el('dd',r.artifact));
      item.append(row,dl);$('list').append(item);
    }
  }
  for(const id of ['query','group','state'])$(id).oninput=()=>{page=0;render();};
  $('prev').onclick=()=>{page--;render();};
  $('next').onclick=()=>{page++;render();};
  $('clear').onclick=()=>{
    for(const id of ['query','group','state'])$(id).value='';
    page=0;render();$('query').focus();
  };
  $('group').value='Qualification';
  render();
  if(expiresAt){
    const until=Date.parse(expiresAt);
    $('expiry').textContent='Review until '+new Date(until).toLocaleString()+'. Remove this local report at expiry.';
    const expire=()=>{
      if(Date.now()<until)return;
      document.body.replaceChildren(el('main','Review window closed. Remove this private report and its expired inputs.'));
    };
    expire();setInterval(expire,1000);document.addEventListener('visibilitychange',expire);
  }
}
