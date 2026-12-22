// src/board-footing.js
import {Quaternion,Vector3} from 'three';
import {boardHeight} from './table.js';
import {venues} from './league.js';
import {solveChain} from './contact.js';

const ankle=new Vector3(),hip=new Vector3(),pole=new Vector3(),point=new Vector3();
const rotation=new Quaternion(),sole=new Quaternion();
const offsets=[-.055,.04,.156],lifts=new Float64Array(2);

// Support heels and toes on the settled leaves, retaining the fitted knee
// bend and ankle angle. Do not alter the simulated path or plant history.
export function supportBrokenTable(a,f,m,reduced){
  if(!['down','ready','grounded'].includes(f.mode)||f.outside!==venues[m.options.venue].ring)return;
  const {table}=m;
  const age=reduced?1.2:(m.tick-table.brokeAt)/60;
  if(!Number.isFinite(age)||age<.22||Math.abs(f.x-table.x)>3||Math.abs(f.z-table.z)>2.4)return;
  const floor=a.root.position.y;
  for(let i=0;i<a.contacts.length;i++){
    const c=a.contacts[i];
    lifts[i]=0;
    const {leg}=c;
    if(!leg||!c.footRest)continue;
    leg.tip.getWorldPosition(ankle);
    if(ankle.y>floor+.36)continue;
    leg.tip.getWorldQuaternion(rotation);
    sole.copy(c.footRest).invert().premultiply(rotation);
    let lift=0;
    for(const z of offsets){
      point.set(0,-c.ankle.y,z).applyQuaternion(sole).add(ankle);
      const h=boardHeight(table,point.x,point.z,age);
      if(h>0)lift=Math.max(lift,Math.min(h,floor+h-point.y));
    }
    lifts[i]=lift;
  }
  if(!lifts[0]&&!lifts[1])return;
  // Let the pelvis follow the changing support plane as the wrestler sits
  // up. Forcing the entire height difference into one knee can jam the
  // thigh through the waist. Keep the far boot on its own support.
  const weight=f.mode==='ready'?1:(a.mat?.sit??0);
  // A kneeling rise puts the load on one boot until the second leg
  // drives into stance. Once upright, both contact heights contribute.
  const share=f.mode==='ready'?.5:(a.mat?.drive??0)*.5;
  const rise=weight*(Math.max(...lifts)*(1-share)+Math.min(...lifts)*share);
  a.pivot.position.y+=rise;
  for(let i=0;i<a.contacts.length;i++){
    const {leg}=a.contacts[i],lift=lifts[i]-rise;
    if(!leg||Math.abs(lift)<=.0001)continue;
    leg.tip.getWorldPosition(ankle);
    leg.tip.getWorldQuaternion(rotation);
    leg.upper.getWorldPosition(hip);
    leg.lower.getWorldPosition(pole).sub(hip);
    ankle.y+=lift;
    solveChain(leg,ankle,pole,{tip:ankle.y,bend:floor+.074});
    leg.tip.quaternion.copy(leg.lower.getWorldQuaternion(sole).invert()).multiply(rotation);
  }
}
