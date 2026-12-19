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
