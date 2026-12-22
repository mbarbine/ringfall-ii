// tools/combat-research-atlas-gallery.mjs
// Generate a local, dependency-free research viewer from the exact source model.
export function renderGallery(spec,rendererSource,review=null,provenance={styles:[],sources:[],terms:[],backlog:[]}){
 const payload=JSON.stringify(spec).replace(/</g,'\\u003c');
 const current=new Set(spec.moves.map(m=>m.id)),seen=new Set();
 const reviewItems=(review?.items??[]).filter(r=>current.has(r.id)).map(r=>{
  if(seen.has(r.id)||!['exact-name-reference','related-family-review','unresolved-semantic-gap'].includes(r.classification))throw Error('Invalid review row '+r.id);
  seen.add(r.id);
  return {id:r.id,review:r.review,classification:r.classification,exactNameReferences:r.exactNameReferences,relatedFamilyReferences:r.relatedFamilyReferences,relatedReason:r.relatedReason,next:r.next,existingEvidence:r.existingEvidence.map(e=>({id:e.id,status:e.status,animation:e.animation})),inspectionPaths:r.inspectionPaths};
 });
 const reviewPayload=JSON.stringify({source:review?.source??null,items:reviewItems,provenance}).replace(/</g,'\\u003c');
 const body=rendererSource.replace(/export (const|function)/g,'$1').replace(/<\/script/gi,'<\\/script');
 return '<!doctype html>\n'+
 `<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>FRWF2 / Global combat research atlas</title>
<style>
:root{color-scheme:light dark;--bg:#f4f6f2;--card:#fff;--ink:#172e36;--muted:#52676b;--line:#cbd5d4;--teal:#126b70;--orange:#a34e32}@media(prefers-color-scheme:dark){:root{--bg:#15232b;--card:#22353c;--ink:#edf4f1;--muted:#b7c9c7;--line:#435a5f;--teal:#8fd3cc;--orange:#efac91}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 system-ui,sans-serif}header{background:#132b34;color:#fff;padding:36px max(24px,calc((100% - 1400px)/2));border-left:8px solid #126b70}header p{max-width:820px;color:#b9d9d4}h1{font-size:clamp(1.7rem,3.8vw,3rem);line-height:1.12;margin:10px 0}h2{font-size:1.25rem;margin:.4rem 0}.eyebrow{text-transform:uppercase;font:600 .76rem ui-monospace,monospace;letter-spacing:.13em;color:#b9d9d4}main{max-width:1440px;margin:auto;padding:24px}a{color:var(--teal);text-underline-offset:3px}header a{color:#b9d9d4}.warning{border-left:4px solid var(--orange);padding:12px 16px;background:var(--card)}.stats{display:flex;flex-wrap:wrap;gap:10px;margin:20px 0}.stat{background:var(--card);padding:8px 13px;border:1px solid var(--line);border-radius:5px}.stat b{font-size:1.25rem}.controls{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin:18px 0}label{display:grid;gap:4px;font-size:.83rem;font-weight:650}input,select,button{font:inherit;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:5px;padding:9px;min-width:0}button{cursor:pointer}input:focus-visible,select:focus-visible,a:focus-visible,button:focus-visible{outline:3px solid var(--teal);outline-offset:3px}.workspace{display:grid;grid-template-columns:minmax(250px,330px) minmax(0,1fr);gap:18px;align-items:start}.panel{background:var(--card);border:1px solid var(--line);border-radius:7px;padding:16px}.panel select{width:100%}.panel h2{line-height:1.25}.muted{color:var(--muted);font-size:.87rem}.links{display:flex;flex-wrap:wrap;gap:14px;margin:8px 0}.viewer{min-width:0;overflow:auto;background:#e5efeb;padding:8px;border-radius:6px}.viewer svg{display:block;width:100%;height:auto}.viewer.single svg{max-width:850px;margin:auto}.detail{font-size:.9rem;margin:8px 0}.detail strong{color:var(--teal)}.legend{display:flex;gap:12px;flex-wrap:wrap;font-size:.82rem;color:var(--muted)}.dot{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:4px}.case-select{width:100%;margin:8px 0}#moveList{min-height:320px}footer{max-width:1440px;margin:auto;padding:24px;color:var(--muted);font-size:.85rem}@media(max-width:760px){.workspace{grid-template-columns:1fr}main{padding:12px}header{padding:24px}}
.panel,.controls label,.workspace select{min-width:0;overflow-wrap:anywhere}.panel{overflow-wrap:anywhere}#sources{border-left:3px solid var(--teal);padding-left:12px}#backlog summary{cursor:pointer;color:var(--teal);font-weight:650}#backlog li{margin:.35em 0}#backlog{margin:12px 0}.panel input,button,select{min-height:44px}a:focus-visible{outline-offset:2px}
</style></head><body><header><div class="eyebrow">FRWF2 / Ringfall — research annex</div><h1>Global combat research atlas</h1><p>Browse proposed game move families, style references, body-pair and arena scenarios. Every panel is an original schematic design reference; none is approved motion capture or a runtime test.</p><div class="links"><a href="motion.html">Compare archived motion</a><a href="README.md">Research guide</a><a href="provenance.json">Source ledger</a><a href="index.csv">Move index CSV</a><a href="manifest.json">Integrity manifest</a><a href="semantic-review.csv">Semantic gap ledger</a><a href="../../COMBAT-EXTENSIBILITY.md">Extensibility contract</a></div></header>
<main><p class="warning"><strong>Research only.</strong> The feature freeze is unchanged. No new action is callable through this atlas. A name absent from the existing register may still be an alias or an existing mechanic. Silhouettes describe broad virtual pose families, not instructions for performing real fighting techniques.</p><div id="stats" class="stats" aria-label="Atlas totals"></div><details id="backlog"><summary>Additional traditions awaiting a dedicated profile</summary><ul></ul></details><div class="controls"><label>Search<input id="query" type="search" placeholder="Move, term, style or ID"></label><label>Fighting style<select id="style"><option value="">All styles</option></select></label><label>Combat category<select id="category"><option value="">All categories</option></select></label><label>Existing name match<select id="overlap"><option value="all">All candidates</option><option value="absent">No exact match</option><option value="overlap">Exact overlaps</option></select></label><label>Terminology<select id="sourceFilter"><option value="">All source levels</option><option value="cited">Term reference</option><option value="pending">Term review pending</option><option value="fiction">FRWF original</option></select></label><label>Semantic review<select id="reviewStatus"><option value="all">All review statuses</option><option value="unresolved-semantic-gap">Unresolved semantic gaps</option><option value="related-family-review">Related-family review</option><option value="exact-name-reference">Exact name reference</option><option value="unreviewed">Not yet in ledger</option></select></label><label>Follow-up review<select id="work"><option value="">All candidates</option><option value="assigned">All assigned reviews</option><option value="family">Move family comparisons</option><option value="motion">Motion and support</option><option value="state">Control and recovery states</option><option value="scene">Arena and traversal</option><option value="roles">Multiple participants</option><option value="terminology">Terminology</option></select></label></div>
<div class="workspace"><section class="panel"><label>Research candidates<select id="moveList" size="14"></select></label><p id="count" role="status" class="muted"></p><p class="muted">Choose a move to show its scenario sheet. Styles are research associations, not certified practitioner attribution.</p></section>
<section class="panel"><h2 id="title">Select a move</h2><p id="meta" class="muted"></p><p id="match" class="detail"></p><div id="sources" class="detail"></div><div id="reviewDetails" class="detail" aria-live="polite"></div><div class="links"><a id="staticView" href="preview.svg">Open committed SVG view</a><a id="sheetLink" href="preview.svg">Open full sheet</a><button id="download" type="button">Save selected SVG</button></div>
<label>Scenario (arena / body pair / planned state)<select id="caseList" class="case-select"><option value="">All cases</option></select></label><p id="caseMeta" class="detail" aria-live="polite"></p><div class="legend"><span><i class="dot" style="background:#126b70"></i>Actor</span><span><i class="dot" style="background:#ba583c"></i>Receiver</span><span>Geometry and size are schematic</span></div><div id="viewer" class="viewer" aria-label="Scenario diagram"></div></section></div>
<noscript>JavaScript disabled. Open the <a href="index.csv">CSV</a> and linked SVG sheets directly.</noscript></main><footer>Generated offline from a pinned research specification. Custom layouts and proportions are proposed; no real-world likeness, licensed footage or private performer data is included. <a href="spec.json">Source JSON</a> · <a href="index.json">Move index</a>.</footer>
<script type="application/json" id="spec">`+payload+`</script><script type="application/json" id="review">`+reviewPayload+`</script><script>
'use strict';
const engine=(()=>{`+body+`\nreturn {renderSheet,scenariosFor,layoutFor,buildIndex,metricsFor};})();
const spec=JSON.parse(document.getElementById('spec').textContent),index=engine.buildIndex(spec),review=JSON.parse(document.getElementById('review').textContent),reviewById=new Map(review.items.map(r=>[r.id,r]));
const byStyle=Object.fromEntries(spec.styles.map(s=>[s.id,s])),byCategory=Object.fromEntries(spec.categories.map(c=>[c.id,c])),byArena=Object.fromEntries(spec.arenas.map(a=>[a.id,a])),byBody=Object.fromEntries(spec.bodies.map(b=>[b.id,b]));
const id=x=>document.getElementById(x),el=(tag,value)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=value;return n},opt=(value,label)=>{const o=el('option',label);o.value=value;return o};
const query=id('query'),style=id('style'),category=id('category'),overlap=id('overlap'),reviewStatus=id('reviewStatus'),list=id('moveList'),cases=id('caseList'),viewer=id('viewer');
const sourceData=review.provenance;
const citations=new Map([...sourceData.styles,...sourceData.sources].map(x=>[x.id,x]));
const terms=new Map(sourceData.terms.map(x=>[x.id,x]));
const lookupKey=str=>str.normalize('NFKD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().replace(/[\\s_-]/g,'');
function sourceLink(source){
 if(!source.url)return el('strong',source.publisher);
 const a=el('a',source.publisher);a.href=source.url;a.rel='noreferrer';a.target='_blank';return a;
}
for(const row of sourceData.backlog){
 const li=el('li');li.append(el('strong',row.name+' · '+row.region+' '),sourceLink(row),' — '+row.next);
 id('backlog').querySelector('ul').append(li);
}
function sourceLevel(m){
 return terms.has(m.id)?'cited':citations.get(m.style)?.scope==='fictional'?'fiction':'pending';
}
function showSource(m){
 const root=id('sources'),base=citations.get(m.style),term=terms.get(m.id);
 root.replaceChildren();
 if(!base)return;
 root.append(sourceLink(base),' · '+base.scope,el('p',base.note));
 if(term){
  const line=el('p');line.append(el('strong',term.term),' · '+term.kind+' · '+term.locator);
  if(term.source!==m.style)line.append(' · ',sourceLink(citations.get(term.source)));
  root.append(line);
 }else if(base.scope!=='fictional')root.append(el('p','No individual term citation yet.'));
}
let active=null,activeRows=[],svg=null;
for(const x of spec.styles)style.append(opt(x.id,x.name));for(const x of spec.categories)category.append(opt(x.id,x.name));
for(const [label,value] of [['Candidates',spec.moves.length],['Term references',terms.size],['No exact name match',spec.moves.filter(x=>!x.nameMatch.length).length],['Unresolved semantic gaps',review.items.filter(r=>r.classification==='unresolved-semantic-gap').length],['Related-family review',review.items.filter(r=>r.classification==='related-family-review').length],['Styles',spec.styles.length],['Scenario panels',spec.moves.length*spec.arenas.length*spec.pairs.length]]){const n=el('div');n.className='stat';n.append(el('b',value.toLocaleString()),document.createTextNode(' '+label));id('stats').append(n)}
function showReview(m){
 const panel=id('reviewDetails'),r=reviewById.get(m.id);panel.replaceChildren();
 if(!r){panel.append(el('p','Not yet reviewed in the semantic ledger. No implementation claim.'));return;}
 panel.append(el('strong',r.classification.replace(/-/g,' ')),el('p',r.next));
 if(r.review){
  const ref=el('a',r.review.source+' · '+r.review.symbol);
  ref.href='../../../'+r.review.source;
  const line=el('p');line.append(el('strong','Inspect '),ref);
  panel.append(line);
 }
 if(r.relatedReason)panel.append(el('p',r.relatedReason));
 if(r.existingEvidence.length){const ul=el('ul');for(const e of r.existingEvidence){
  const li=el('li'),link=el('a',e.id);
  const other=r.existingEvidence.find(o=>o.id!==e.id);
  link.href='motion.html#'+e.id+(other?','+other.id:'');
  li.append(link,' — '+e.status+' · '+e.animation);ul.append(li);
 }panel.append(ul);}
 if(r.inspectionPaths.length){const details=el('details'),summary=el('summary','Source and test inspection paths'),ul=el('ul');for(const path of r.inspectionPaths){const a=el('a',path);a.href='../../../'+path;const li=el('li');li.append(a);ul.append(li);}details.append(summary,ul);panel.append(details);}
 if(review.source?.revision)panel.append(el('small','Ledger revision '+review.source.revision.slice(0,12)+'; related references are not equivalent mechanics.'));
}
function selectMove(){const at=spec.moves.findIndex(m=>m.id===list.value);viewer.replaceChildren();svg=null;if(at<0){id('title').textContent='No matching candidates';id('meta').textContent='';id('match').textContent='';id('reviewDetails').replaceChildren();id('sources').replaceChildren();id('caseMeta').textContent='';cases.replaceChildren(opt('','No cases'));active=null;id('download').disabled=true;id('staticView').removeAttribute('href');id('sheetLink').removeAttribute('href');return}const m=spec.moves[at],row=index[at];active={m,at,row};id('download').disabled=false;id('title').textContent=m.title;id('meta').textContent=byStyle[m.style].name+' · '+byStyle[m.style].region+' · '+byCategory[m.category].name;id('match').textContent=(m.nameMatch.length?'Exact name/ID overlap: '+m.nameMatch.join(', '):'No exact name or ID match. Semantic overlap remains unreviewed.')+' Research only; no authored clip.';showSource(m);showReview(m);
 id('staticView').href=row.sheet+'#'+row.view;id('sheetLink').href=row.sheet;
 activeRows=engine.scenariosFor(spec,m,at);cases.replaceChildren(opt('','All '+activeRows.length+' cases'));activeRows.forEach((x,i)=>cases.append(opt(String(i),byArena[x.arena].label+' / '+x.actor+' vs '+x.receiver+' / '+x.planned+' → '+x.outcome)));
 const markup=engine.renderSheet(spec,{id:row.sheet.split('/').at(-1).replace('.svg',''),start:at,moves:[m]});const parsed=new DOMParser().parseFromString(markup,'image/svg+xml');if(parsed.querySelector('parsererror'))throw Error('Generated SVG could not be parsed');svg=document.importNode(parsed.documentElement,true);svg.setAttribute('role','img');svg.setAttribute('aria-label',m.title+' research scenario diagram');viewer.append(svg);showCase();}
function showCase(){if(!active||!svg)return;const full=engine.metricsFor(spec),selected=cases.value;if(selected===''){svg.setAttribute('viewBox','0 0 '+full.width+' '+full.height);svg.setAttribute('width',String(full.width));svg.setAttribute('height',String(full.height));viewer.className='viewer';id('caseMeta').textContent='All '+activeRows.length+' design cases: every arena × ordered body pairing.';return}const i=Number(selected),sc=activeRows[i];if(!sc)return;const x=20+(i%5)*296,y=75+Math.floor(i/5)*164;svg.setAttribute('viewBox',x+' '+y+' 288 156');svg.setAttribute('width','288');svg.setAttribute('height','156');viewer.className='viewer single';id('caseMeta').textContent=byArena[sc.arena].label+' · '+byBody[sc.actor].label+' versus '+byBody[sc.receiver].label+' · context '+sc.context+' · planned '+sc.planned+' · schematic '+sc.outcome+(sc.reason?' ('+sc.reason+')':'')+' · case '+sc.id;}
function matchesWork(m,filter){
 const task=reviewById.get(m.id)?.review;
 return !filter||(filter==='assigned'?!!task:task?.work===filter);
}
function filter(){const q=lookupKey(query.value),previous=list.value;const rows=index.filter(m=>matchesWork(m,id('work').value)&&(!id('sourceFilter').value||sourceLevel(m)===id('sourceFilter').value)&&(reviewStatus.value==='all'||(reviewById.get(m.id)?.classification??'unreviewed')===reviewStatus.value)&&(!style.value||m.style===style.value)&&(!category.value||m.category===category.value)&&(overlap.value==='all'||(overlap.value==='overlap'?m.nameMatch.length>0:m.nameMatch.length===0))&&(!q||lookupKey([m.title,m.id,reviewById.get(m.id)?.review?.symbol,reviewById.get(m.id)?.review?.source,terms.get(m.id)?.term??'',terms.get(m.id)?.locator??'',byStyle[m.style].name,byStyle[m.style].region,byCategory[m.category].name,...m.nameMatch,...(reviewById.get(m.id)?.relatedFamilyReferences??[])].join(' ')).includes(q)));list.replaceChildren(...rows.map(m=>opt(m.id,m.title+' — '+byStyle[m.style].name)));if(rows.some(m=>m.id===previous))list.value=previous;else if(rows.length)list.value=rows[0].id;id('count').textContent=rows.length+' / '+index.length+' candidates';selectMove();}
id('download').addEventListener('click',()=>{if(!active||!svg)return;const a=el('a'),url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));a.href=url;a.download=active.m.id+(cases.value===''?'':'-case-'+cases.value)+'.svg';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
id('work').addEventListener('change',filter);query.addEventListener('input',filter);style.addEventListener('change',filter);category.addEventListener('change',filter);overlap.addEventListener('change',filter);reviewStatus.addEventListener('change',filter);list.addEventListener('change',selectMove);cases.addEventListener('change',showCase);id('sourceFilter').addEventListener('change',filter);
function followReference(){
 const wanted=location.hash.slice(1);
 if(!spec.moves.some(m=>m.id===wanted))return;
 query.value=style.value=category.value=id('sourceFilter').value=id('work').value='';
 overlap.value=reviewStatus.value='all';
 filter();list.value=wanted;selectMove();
}
window.addEventListener('hashchange',followReference);filter();followReference();
</script></body></html>\n`;
}
