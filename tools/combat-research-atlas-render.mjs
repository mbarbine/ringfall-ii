// tools/combat-research-atlas-render.mjs
// Deterministic schematic storyboards. No runtime actions or technique instruction.
export const MOVES_PER_SHEET=10;
export const BLOCK={width:1520,height:1410};
const CELL={width:296,height:164,top:75,left:20};
export function metricsFor(spec){return {width:BLOCK.width,height:CELL.top+Math.ceil(spec.arenas.length*spec.pairs.length/5)*CELL.height+23,panels:spec.arenas.length*spec.pairs.length}}
const XML=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const num=x=>String(Math.round(x*10)/10);
const hash=s=>{let h=2166136261;for(const c of s){h=Math.imul(h^c.charCodeAt(0),16777619)}return h>>>0};
const cut=(s,n)=>s.length>n?s.slice(0,n-1)+'…':s;
const poseBook={
 stand:{lean:0,arms:[-36,105,37,-100],legs:[-16,7,19,-5]},
 hand:{lean:11,arms:[-48,99,104,100],legs:[-22,9,24,-5]},
 leg:{lean:-17,arms:[-45,110,58,-102],legs:[-7,3,99,83]},
 close:{lean:14,arms:[65,121,107,144],legs:[-18,8,20,4]},
 running:{lean:22,arms:[-65,-118,70,139],legs:[-40,-8,52,-24]},
 aerial:{lean:24,arms:[-58,-125,109,145],legs:[-45,-75,65,40],lift:28},
 grip:{lean:8,arms:[80,110,100,126],legs:[-22,7,25,-3]},
 rear:{lean:7,arms:[83,112,113,133],legs:[-17,9,23,8]},
 carry:{lean:-3,arms:[-118,-145,111,143],legs:[-22,5,23,-5]},
 throw:{lean:27,arms:[56,118,116,130],legs:[-28,6,30,6]},
 ground:{lean:35,arms:[45,61,80,100],legs:[-64,49,43,-28]},
 'ground-defense':{lean:-36,arms:[-105,-66,48,93],legs:[-53,46,68,-35]},
 counter:{lean:-20,arms:[-53,120,65,151],legs:[-27,-3,26,13]},
 pin:{lean:42,arms:[35,65,57,85],legs:[-70,60,54,-38]},
 rope:{lean:15,arms:[-110,-148,93,140],legs:[-30,10,48,-14]},
 climb:{lean:8,arms:[-128,-154,130,155],legs:[-24,50,65,-16],lift:20},
 object:{lean:6,arms:[-58,-110,85,145],legs:[-25,6,29,-3]},
 multi:{lean:8,arms:[-76,-128,77,128],legs:[-24,12,26,-8]},
 signature:{lean:-9,arms:[-112,-149,104,150],legs:[-27,10,24,-6]},
 movement:{lean:8,arms:[-48,-102,47,120],legs:[-35,9,43,-17]},
 guard:{lean:-5,arms:[-42,145,46,-150],legs:[-14,9,20,-7]},
 retreat:{lean:-16,arms:[-45,105,48,-111],legs:[-34,3,19,-4]},
 stagger:{lean:-32,arms:[-74,-121,89,126],legs:[-37,23,36,12]},
 down:{lean:5,arms:[-37,-70,38,76],legs:[-9,8,18,-2]},
 supported:{lean:56,arms:[-38,42,50,79],legs:[-58,42,42,-28]},
 suspended:{lean:8,arms:[-55,-84,53,87],legs:[-37,42,29,-26],lift:35}
};
function step(p,len,deg){const a=deg*Math.PI/180;return [p[0]+Math.sin(a)*len,p[1]+Math.cos(a)*len]}
function skeleton(body,key,variant){
 const pose=poseBook[key]??poseBook.stand,v=(variant-1.5)*3;
 const hip=[0,0],torso=27*body.height,lean=pose.lean+v;
 const neck=step(hip,torso,180-lean),head=step(neck,9*body.height,180-lean);
 const sh=5.5*body.shoulder,arm=15*body.arm,leg=19*body.leg;
 const ls=[neck[0]-sh,neck[1]+1.5],rs=[neck[0]+sh,neck[1]+1.5],lh=[-3.2*body.shoulder,0],rh=[3.2*body.shoulder,0];
 const le=step(ls,arm,pose.arms[0]-v),lw=step(le,arm*.89,pose.arms[1]+v),re=step(rs,arm,pose.arms[2]+v),rw=step(re,arm*.89,pose.arms[3]-v);
 const lk=step(lh,leg,pose.legs[0]-v),lf=step(lk,leg*.94,pose.legs[1]+v),rk=step(rh,leg,pose.legs[2]+v),rf=step(rk,leg*.94,pose.legs[3]-v);
 const radius=5.6*body.height,all=[hip,neck,head,ls,rs,lh,rh,le,lw,re,rw,lk,lf,rk,rf];
 let pts=all;
 if(key==='down'||key==='suspended'){const a=(key==='down'?-83:-65)*Math.PI/180;pts=all.map(([x,y])=>[x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)]);}
 const max=Math.max(...pts.map(p=>p[1]),pts[2][1]+radius);
 pts=pts.map(([x,y])=>[x,y-max-(pose.lift??0)]);
 const p=i=>pts[i].map(num).join(' '),path=(a,b,c)=>'M'+p(a)+' L'+p(b)+(c===undefined?'':' L'+p(c));
 return '<g fill="none" stroke="currentColor" stroke-width="'+num(2.5*Math.sqrt(body.mass))+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+[path(0,1),path(3,4),path(3,7,8),path(4,9,10),path(5,6),path(5,11,12),path(6,13,14)].join(' ')+'"/><circle cx="'+num(pts[2][0])+'" cy="'+num(pts[2][1])+'" r="'+num(radius)+'" fill="#fffaf3"/></g>';
}
const categoryPose={hand:'hand',leg:'leg',close:'close',running:'running',aerial:'aerial','front-grip':'grip','rear-grip':'rear',carry:'carry',throw:'throw','ground-offense':'ground','ground-defense':'ground-defense',counter:'counter','submission-pin':'pin',rope:'rope',climb:'climb',object:'object',multi:'multi',signature:'signature',movement:'movement'};
const colors={eligible:'#0f766e',guarded:'#94620c',miss:'#536579',interrupted:'#9b4b42',refused:'#76558a'};
function capability(move,arena){
 const c=move.category,t=move.title.toLowerCase();
 if(c==='rope'&&!arena.ring)return 'ring required';
 if(c==='climb'&&!arena.vertical)return 'vertical support required';
 if(c==='climb'&&/ladder|ledge|platform|wall/.test(t)&&arena.id!=='custom-vertical')return 'proposed vertical structure required';
 if(c==='aerial'&&/springboard|slingshot|tope|plancha|rope/.test(t)&&!arena.ring)return 'ring support required';
 if(c==='aerial'&&/diving|450|moonsault|shooting star/.test(t)&&!arena.vertical)return 'elevated support review';
 if(c==='object'&&!arena.prop)return 'prop affordance missing';
 if(c==='multi'&&!arena.multi)return 'multi-actor space missing';
 return null;
}
export function scenariosFor(spec,move,index){
 const rows=[];
 for(const [ai,arena] of spec.arenas.entries())for(const [pi,pair] of spec.pairs.entries()){
  const planned=spec.outcomes[(ai+pi+index)%spec.outcomes.length],situation=spec.situations[(2*ai+pi+index)%spec.situations.length];
  const contexts=spec.contextSets[move.category],context=contexts[(ai+2*pi+index)%contexts.length],blocked=capability(move,arena);
  const contextRefusal=['perched-eliminated','running-jump-expired'].includes(context)?'invalid fixture review':null;
  const reason=blocked??contextRefusal??(planned==='refused'?'planned refusal':null);
  const outcome=reason?'refused':planned;
  rows.push({id:move.id+'--'+arena.id+'--'+pair.id,moveId:move.id,arena:arena.id,pair:pair.id,actor:pair.actor,receiver:pair.receiver,planned,situation,context,outcome,reason,variant:(hash(move.id)+ai+2*pi)%4,status:'design-reference-only'});
 }
 return rows;
}
export function layoutFor(spec){
 return Array.from({length:Math.ceil(spec.moves.length/MOVES_PER_SHEET)},(_,i)=>({id:'sheet-'+String(i+1).padStart(3,'0'),start:i*MOVES_PER_SHEET,moves:spec.moves.slice(i*MOVES_PER_SHEET,(i+1)*MOVES_PER_SHEET)}));
}
function envMarkup(arena){
 const ring=arena.ring,custom=arena.custom;
 let s='<rect width="278" height="96" rx="4" fill="'+(arena.surface==='turf'?'#e0ead7':arena.surface==='concrete'?'#e6e5e1':arena.surface==='rubber'?'#e6e2ec':'#e5efeb')+'"/>';
 if(ring)s+='<path d="M8 84V10 M270 84V10 M8 26H270 M8 42H270 M8 58H270" fill="none" stroke="'+(arena.id==='turkey-dome'?'#c59a4d':'#a8bcb9')+'" stroke-width="1.6" opacity=".65"/>';
 if(arena.surface==='turf')s+='<path d="M10 87l6 -4m21 8 5 -5m25 4 7 -6m43 5 5 -4m59 6 6 -5m23 1 7 -4m29 6 5 -5" stroke="#9faf8e" fill="none"/>';
 if(arena.surface==='concrete')s+='<path d="M14 85L0 96M80 85L48 96M155 85L157 96M230 85L268 96" stroke="#a6aaa7" stroke-width="1" fill="none"/>';
 if(arena.surface==='rubber')s+='<path d="M0 80H278M24 80V96M88 80V96M152 80V96M216 80V96" stroke="#b0a6ba" fill="none"/>';
 if(custom)s+='<path d="M15 9V82M263 9V82M15 9H263" fill="none" stroke="#9da8a2" stroke-dasharray="3 4"/>';
 if(arena.id==='custom-vertical')s+='<path d="M240 86V22H274M241 32H260M241 45H260M241 58H260M241 71H260" stroke="#718785" fill="none" stroke-width="2"/>';
 if(arena.id==='custom-compact')s+='<path d="M25 10V88M253 10V88" stroke="#94620c" fill="none" stroke-dasharray="2 3"/>';
 if(arena.id==='custom-large')s+='<path d="M20 88H258" stroke="#76978e" stroke-dasharray="8 5"/>';
 if(arena.prop&&!ring)s+='<rect x="9" y="64" width="22" height="23" rx="2" stroke="#a0a59c" fill="#cfd2c9"/>';
 return s+'<path d="M6 88H272" stroke="#879b95" stroke-width="1.6"/>';
}
function rolePoses(move,caseRow){
 const outcome=caseRow.outcome,c=move.category;
 if(outcome==='refused')return ['stand','stand'];
 if(outcome==='interrupted')return ['stagger','guard'];
 if(outcome==='miss')return [categoryPose[c],'retreat'];
 if(outcome==='guarded')return [categoryPose[c],'guard'];
 const recv=c==='throw'?'suspended':c==='carry'?'suspended':c==='ground-offense'||c==='submission-pin'?'down':c==='ground-defense'?'supported':c==='front-grip'||c==='rear-grip'?'grip':c==='aerial'?'stand':c==='counter'?'stagger':'stand';
 return [categoryPose[c],recv];
}
const text=(x,y,s,style='')=>'<text x="'+x+'" y="'+y+'" '+style+'>'+XML(s)+'</text>';
function makePanel(spec,move,sc,x,y,def,lookup){
 const arena=lookup.arena[sc.arena],actor=lookup.body[sc.actor],receiver=lookup.body[sc.receiver],color=colors[sc.outcome];
 const [aPose,bPose]=rolePoses(move,sc);
 const idA=def.figure(actor,aPose,sc.variant),idB=def.figure(receiver,bPose,(sc.variant+1)%4);
 const env=def.env(arena);
 const paired=['front-grip','rear-grip','carry','throw','close','submission-pin','ground-offense','ground-defense'].includes(move.category);
 const ax=sc.outcome==='miss'?72:paired?111:96,bx=sc.outcome==='miss'?215:paired?168:188;
 const sceneY=44,sceneScale=['aerial','climb','suspended'].includes(aPose)||['aerial','climb','suspended'].includes(bPose)?.76:.96;
 const actorUse='<use href="#'+idA+'" transform="translate('+ax+' 132) scale('+sceneScale+')" color="#126b70"/>';
 const recvUse='<use href="#'+idB+'" transform="translate('+bx+' 132) scale('+(-sceneScale)+' '+sceneScale+')" color="#ba583c"/>';
 let extra='';
 if(move.category==='multi'&&sc.outcome!=='refused'){const third=def.figure(lookup.body.balanced,'stand',2);extra='<use href="#'+third+'" transform="translate(237 132) scale(.8)" color="#64748b" opacity=".85"/>'}
 if(move.category==='object'&&sc.outcome!=='refused')extra+='<rect x="135" y="109" width="19" height="22" rx="2" fill="#ddd4bc" stroke="#847c63"/>';
 if(move.category==='climb'&&sc.outcome!=='refused')extra+='<path d="M120 132V51H143M120 64H138M120 78H138M120 92H138M120 106H138" fill="none" stroke="#7e9894" stroke-width="2"/>';
 const label=arena.label+(arena.custom?'*':'');
 return '<g id="'+XML(sc.id)+'" data-case="1" transform="translate('+x+' '+y+')"><rect width="288" height="156" rx="5" fill="#fff" stroke="#cbd5d4"/><rect width="5" height="156" rx="2" fill="'+color+'"/>'+text(12,15,cut(label,34),'font-size="11" font-weight="700"')+text(12,29,sc.actor+' / '+sc.receiver,'font-size="9" fill="#53636b"')+'<use href="#'+env+'" x="6" y="'+sceneY+'"/>'+actorUse+recvUse+extra+text(12,145,sc.situation+' · '+sc.planned+' → '+sc.outcome,'font-size="9" fill="'+color+'" font-weight="700"')+text(12,154,cut(sc.context+(sc.reason?' · '+sc.reason:''),52),'font-size="7.5" fill="#53636b"')+'</g>';
}
export function renderSheet(spec,sheet){
 const metrics=metricsFor(spec);
 const defs=new Map(),lookup={arena:Object.fromEntries(spec.arenas.map(a=>[a.id,a])),body:Object.fromEntries(spec.bodies.map(b=>[b.id,b])),style:Object.fromEntries(spec.styles.map(s=>[s.id,s])),category:Object.fromEntries(spec.categories.map(c=>[c.id,c]))};
 const def={
  figure(body,pose,v){const id='fig-'+body.id+'-'+pose+'-'+v;if(!defs.has(id))defs.set(id,'<g id="'+id+'">'+skeleton(body,pose,v)+'</g>');return id},
  env(arena){const id='env-'+arena.id;if(!defs.has(id))defs.set(id,'<g id="'+id+'">'+envMarkup(arena)+'</g>');return id}
 };
 const blocks=[],views=[];
 for(const [i,m] of sheet.moves.entries()){
  const y=i*metrics.height,rows=scenariosFor(spec,m,sheet.start+i);
  views.push('<view id="view-'+XML(m.id)+'" viewBox="0 '+y+' '+metrics.width+' '+metrics.height+'"/>');
  const title=lookup.category[m.category].name+' / '+lookup.style[m.style].name;
  let block='<g transform="translate(0 '+y+')"><rect width="'+metrics.width+'" height="'+metrics.height+'" fill="#f5f7f4"/><rect width="'+BLOCK.width+'" height="65" fill="#132b34"/><rect width="8" height="65" fill="#126b70"/>'+text(20,25,cut(m.title,108),'font-size="23" fill="#fff" font-weight="700"')+text(20,48,cut(title,150)+' · '+(m.nameMatch.length?'EXACT NAME OVERLAP':'NO EXACT NAME MATCH')+' · RESEARCH ONLY','font-size="12" fill="#b9d9d4"')+text(1250,24,metrics.panels+' SCENARIOS / '+sheet.id,'font-size="12" fill="#fff" font-weight="700"')+text(1250,46,'TEAL ACTOR / RUST RECEIVER','font-size="10" fill="#b9d9d4"');
  for(const [j,sc] of rows.entries())block+=makePanel(spec,m,sc,CELL.left+(j%5)*CELL.width,CELL.top+Math.floor(j/5)*CELL.height,def,lookup);
  block+=text(20,metrics.height-10,'* Proposed custom layout. Schematic category poses, not technique instruction, authored clips, physical fit or executed tests.','font-size="11" fill="#53636b"')+'</g>';
  blocks.push(block);
 }
 const h=sheet.moves.length*metrics.height;
 return '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+BLOCK.width+'" height="'+h+'" viewBox="0 0 '+BLOCK.width+' '+h+'" font-family="system-ui, sans-serif" fill="#172e36"><title>FRWF2 combat research '+sheet.id+'</title><desc>Scenario design reference. Every candidate has 40 schematics, with body pair, arena and planned outcome. Not runtime qualification.</desc><defs>'+[...defs.values()].join('')+'</defs>'+views.join('')+blocks.join('')+'</svg>\n';
}
export function buildIndex(spec){
 const metrics=metricsFor(spec);
 return layoutFor(spec).flatMap(sheet=>sheet.moves.map((m,i)=>({id:m.id,title:m.title,category:m.category,style:m.style,classification:m.classification,nameMatch:m.nameMatch,panels:spec.arenas.length*spec.pairs.length,sheet:'sheets/'+sheet.id+'.svg',view:'view-'+m.id,viewBox:[0,i*metrics.height,metrics.width,metrics.height]})));
}
export function indexCSV(index){
 const q=x=>'"'+String(x).replace(/"/g,'""')+'"';
 return ['id,title,category,style,classification,existingNameMatches,panels,sheet,view',...index.map(m=>[m.id,m.title,m.category,m.style,m.classification,m.nameMatch.join('|'),m.panels,m.sheet,m.view].map(q).join(','))].join('\n')+'\n';
}
