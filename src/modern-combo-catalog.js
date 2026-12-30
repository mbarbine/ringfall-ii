// src/modern-combo-catalog.js
// Opt-in Open Rules alternatives use existing authored moves and the real
// startup/contact engine. No extra button edges or guaranteed contacts.
export const comboVariants=Object.freeze(Object.fromEntries(Object.entries({
 PPPPPP:["uppercut","left_hook","heavy"],
 PPPPPK:["flying_knee_strike","jumping_knee","front_kick"],
 PPK:["front_kick","side_kick","roundhouse"],
 PKPP:["shovel_hook","low_punch","right_hook"],
 PKPK:["spinning_roundhouse","roundhouse","crescent_kick"],
 KPPK:["switch_kick","front_kick","side_kick"],
 PPPPK:["spin_side_kick","spinning_back_kick","side_kick"],
 PPPK:["shining_wizard_kick","jumping_knee","high_kick"],
 KPK:["question_mark_kick","crescent_kick","high_kick"],
 PKK:["jumping_front_kick","front_kick","spinning_back_kick"],
 KKP:["rail_cross","jab","left_hook"],
 KKKK:["tornado_heel_kick","spinning_heel_kick","axe_kick"],
 KPPP:["right_hook","left_hook","heavy"],
 KKKP:["uppercut","right_hook","heavy"]
}).map(([code,ids])=>[code,Object.freeze(ids)])));
const unique=(ids)=>[...new Set(ids.filter(Boolean))];
export function finishCandidates(code,base){
 if(!base?.move)return [];
 return unique([base.move,...(comboVariants[code]??[])]);
}
export function chooseComboFinish({code,base,f,p,input,moveFor,matchesButton,reachLimit,zoneFor}){
 if(!base||!f||!p||!input||!f.combo||f.combo.target!==p.slot||f.outside!==p.outside||
    !["ready","attack","stun","taunt"].includes(p.mode)||p.eliminated||input.guard||input.run||
    Math.max(Math.abs(input.x??0),Math.abs(input.z??0))>=.48)return;
 const key=code.at(-1)==="P"?"punch":"kick";
 if(input.act!==key)return;
 const gap=Math.hypot(p.x-f.x,p.z-f.z);
 if(!Number.isFinite(gap)||!Number.isFinite(f.stamina))return;
 const recent=f.recentStrikes??[];
 const choices=finishCandidates(code,base).flatMap((id,index)=>{
  const move=moveFor(id);
  if(!move||!matchesButton(id,key)||!["quick","heavy"].includes(move.category)||f.stamina<move.staminaCost)return [];
  if(gap<(move.minimumRange??0)||gap>Math.min(move.maximumRange,reachLimit(move)+(key==="kick"?.55:.38)))return [];
  if(/flying|jumping|spinning|tornado|wizard/.test(id)&&(gap<.95||f.stamina-move.staminaCost<6))return [];
  let score=id===base.move?1.8:1.2;
  score-=recent.reduce((sum,old,i)=>sum+(old===id?3+i:0),0);
  score-=Math.max(0,12-(f.stamina-move.staminaCost))*.13;
  const zone=zoneFor(id);
  if(p.guard)score+=zone==="leg"?2:zone==="body"?1.2:-.65;
  if(gap<1.04&&/hook|uppercut|jab|low_punch/.test(id))score+=1.4;
  if(gap>1.24&&key==="kick"&&/front|side/.test(id))score+=1.2;
  return [{id,score,index}];
 });
 return choices.sort((a,b)=>b.score-a.score||a.index-b.index)[0]?.id;
}
export function isComboFinish(code,base,id,modern){
 return modern?finishCandidates(code,base).includes(id):base?.move===id;
}

// Longer confirmed strings extend the existing catalog without replacing a
// published recipe. Each additional route has a dedicated authored finisher.
const recipe=(name,move)=>Object.freeze({name,move});
export const extensionRecipes=Object.freeze({
 PKPKK:recipe("Lightning Hook Kick","hook_kick"),
 PPPKK:recipe("Skyline Leaping Roundhouse","jumping_roundhouse"),
 PPKKK:recipe("Rolling Thunder Boot","rolling_thunder_kick"),
 PPPPKK:recipe("High Arc Roundhouse","roundhouse_high"),
 PKPPP:recipe("Railway Clothesline","stiff_arm"),
 PPKP:recipe("Cross the Bridge","rail_cross"),
 PPKK:recipe("Double Piston","step_kick"),
 PKPPK:recipe("Rib Rattle Return","switch_low_kick"),
 PKPKP:recipe("Cyclone Cross","check_hook"),
 PKKP:recipe("Piston Uppercut","corkscrew_uppercut"),
 PKKK:recipe("Piston Sweep","return_sweep_kick"),
 KPKP:recipe("Cyclone Reversal","shovel_hook"),
 KPKK:recipe("Cyclone Heel","heel_drop_kick"),
 KKPP:recipe("Chop and Hook","right_hook"),
 KKPK:recipe("Chop and Crescent","wheel_kick"),
 KPPKP:recipe("Switch Snap Cross","return_high_cross"),
 KPPKK:recipe("Switch Snap Sweep","inside_reap_kick"),
 KPPPK:recipe("Prism Piston","step_kick"),
 KKKPK:recipe("Halo Return","pendulum_high_kick"),
 KKKKP:recipe("Tornado Cross","rail_cross"),
 KKKKK:recipe("Tornado Reap","inside_reap_kick")
});
// The offline probe opts in on a fresh, process-local Exhibition object.
// No options, commands, serialized state or default recipes carry this book.
export const leadCrossVersion="lead-cross-v1";
const trialBooks=new WeakMap();
export function selectLeadCrossBook(m,version){
 if(version!==leadCrossVersion||m?.version!==39||m.options?.mode!=="singles"||
     m.players?.length!==2||m.tick!==0||m.serial!==0||trialBooks.has(m))
   throw new TypeError("Lead Cross requires its exact book version and a fresh local Exhibition");
 const extensions=Object.freeze({...extensionRecipes,PPKPP:recipe("Lead Cross","combo")});
 trialBooks.set(m,{cache:new WeakMap(),extensions});
 return m;
}
const ordinary={cache:new WeakMap(),extensions:extensionRecipes},indexes=new WeakMap();
export function expandedComboBook(base,m){
 const {cache,extensions}=trialBooks.get(m)??ordinary;
 let book=cache.get(base);
 if(book)return book;
 for(const key of Object.keys(extensions))if(Object.hasOwn(base,key))throw Error("Duplicate combo extension "+key);
 book=Object.freeze({...base,...extensions});
 const prefixes=new Set();
 for(const code of Object.keys(extensions))for(let i=1;i<code.length;i++)prefixes.add(code.slice(0,i));
 cache.set(base,book);indexes.set(book,{prefixes,extensions});return book;
}
export function comboMayContinue(book,code,next){
 if(!Object.hasOwn(book,code))return true;
 const index=indexes.get(book);
 if(!index||code.length>=6)return false;
 const {prefixes,extensions}=index;
 if(next==="P"||next==="K"){
   const route=code+next;
   return Object.hasOwn(extensions,route)||prefixes.has(route);
 }
 return prefixes.has(code);
}
export function confirmedComboPrefix(f,target,tick,book,next){
 const c=f?.combo;
 return c&&c.target===target&&tick<=c.until&&typeof c.code==="string"&&
   c.code.length<6&&comboMayContinue(book,c.code,next)?c.code:"";
}
