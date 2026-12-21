// tools/roster-grips.mjs
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {carries} from "./grip-sequence.mjs";
import {trace,preload} from './grip-continuity.mjs';
import {fighters} from '../src/league.js';
const roster=Object.keys(fighters);
const pairs=new Map();
for(const id of roster){
 const rival=fighters[id].physics.standingHeightM<1.86?'wrecking_ball':'chelsea';
 const pair=[id,rival].sort();
 pairs.set(pair.join('/'),pair);
}
const peak=a=>a.length?Math.max(...a):null;
export function validate(row){
 const {collar,entry,loadHand,loadFoot,drive,support,samples,hip,head,foot,settle,down,damage,outcome,move}=row;
 const label=JSON.stringify(row);
 assert.ok([collar,entry,loadHand,loadFoot,drive,hip,head,foot,settle,damage].every(Number.isFinite),label);
 assert.ok(collar<=25 && entry<12 && loadHand<240 && drive>100,label);
 // The knee strike raises the striking foot while the other foot holds the base.
 assert.ok(loadFoot<(move==='v_trigger_knee'?165:105),label);
 if(carries[row.name]||['gorilla_press_slam','v_trigger_knee','bell_cutter','switch_side_toss'].includes(move)){
  assert.ok(samples===0 && support===null,label);
 }else assert.ok(samples>=4 && Number.isFinite(support) && support<30,label);
 assert.ok(outcome==='hit' && damage>0 && down===8,label);
 assert.ok(hip<15 && head<45 && foot<30 && settle<30,label);
}

export async function measure({light=true,exits=false}={}){
 const rows=[];
 const cards=exits?[['atlas','chelsea'],['chelsea','wrecking_ball']]:pairs.values();
 const inputs=exits?Object.keys(carries):['Slam','Throw','Lift → Slam'];
 for(const ids of cards){
  await preload(ids);
  for(const slot of [0,1])for(const name of inputs){
   const r=trace(name,{ids,slot,light}),start=r.findIndex(x=>x.mode==='throw'),end=r.findIndex(x=>x.move);
   if(start<1||end<=start)throw Error([ids,slot,name,'no landing']);
   const transitions=[...new Set([start,r.findIndex(x=>x.mode!=='grip')])];
   const load=transitions.flatMap(i=>r.slice(i,i+10));
   const h=r.slice(start,end).map(x=>x.height),landing=r[end];
   const support=r.flatMap(x=>x.support);
   const row={
    collar:r.find(x=>x.tick===20)?.collar,slot,owner:ids[slot],receiver:ids[1-slot],name,move:landing.move,
    outcome:landing.outcome,damage:+landing.damage.toFixed(3),entry:peak(transitions.flatMap(i=>[...r[i].hands,...r[i].feet])),
    loadFoot:peak(load.flatMap(x=>x.feet)),loadHand:peak(load.flatMap(x=>x.hands)),
    drive:peak(h)-Math.min(...h),support:peak(support),samples:support.length,
    tick:landing.tick,hip:landing.hipStep,head:landing.headStep,foot:peak(landing.feet),
    settle:peak(r.slice(end,end+8).map(x=>x.hipStep)),down:r.slice(end,end+8).filter(x=>x.receiver==='down').length
   };
   // Rotate the photographed input and retain the difficult folds and lifts.
   const preferred=['vex','britt'].includes(row.owner)||row.owner==='chelsea'&&row.receiver==='atlas'?1:
    row.owner==='chelsea'&&row.receiver==='wrecking_ball'?2:Math.floor(rows.length/3)%3;
   row.capture=exits||rows.length%3===preferred;
   if(exits)assert.equal(row.move,carries[name][2]);
   validate(row);
   rows.push(row);
  }
 }
 if(!exits)for(const role of ['owner','receiver'])assert.deepEqual(new Set(rows.map(r=>r[role])),new Set(roster));
 return rows;
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
 const exits=process.argv.includes('--exits');
 const rows=await measure({exits});
 writeFileSync('docs/evidence/rendered/'+(exits?'exits':'roster')+'.json',JSON.stringify(rows,null,1)+'\n');
}
