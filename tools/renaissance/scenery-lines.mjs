// Small, separate alternate paths for selected portable articles. Sticks
// only. The opening, rig, source, opponent, guard and rule book stay fixed.
import {looseRadius} from '../../src/prop-clearance.js';
import {approachScenery,fixture,RouteHold} from './scenery-approach.mjs';

const lanes={
  chair:[['left-post',-1,-.15],['right-post',1,-.15],['left-corner',-1,-.28],['right-corner',1,-.28],
    ['left-angle',-1,-.15,.71],['right-angle',1,-.15,.71],
    ['left-glance',-1,-.22,.65],['right-glance',1,-.22,.65]],
  case:[['left-face',-1,0],['right-face',1,0],
    ['left-angle',-1,-.215,.79],['right-angle',1,-.215,.79],
    ['left-edge',-1,-.37,.59],['right-edge',1,-.37,.59]]
};
function routes(card){
  if(!Object.hasOwn(lanes,card.piece)||!['slam','leap'].includes(card.verb))return [];
  return lanes[card.piece].map(([name,sign,depth,along])=>({id:card.id+'-'+name,sign,depth,along}));
}
export const sceneryLines=card=>routes(card).map(r=>r.id);
export function requireLine(card,preset){
  const line=routes(card).find(r=>r.id===preset);
  if(!line)throw Error('Unknown or mismatched scenery approach ID.');
  return line;
}

// Walk in an arc to the side of the fixture. All steering goals reference
// the article's observed position. Loose props may slide under authority.
export function approachLine(card,preset,ctx){
  const {sign,depth,along}=requireLine(card,preset);
  const {a,b,m,tick,mark,wait}=ctx;
  approachScenery(card,{...ctx,mark:phase=>mark(phase==='settled'?'line-entry':phase)});
  const anchor=fixture(m,card.piece),radius=looseRadius[card.piece];
  const z=Math.sign(b.z-anchor.z);
  const walk=(phase,x1,z1,x2,z2)=>{
    const near=(f,x,z)=>Math.hypot(f.x-x,f.z-z)<.024&&Math.hypot(f.vx,f.vz)<.24;
    const steer=(f,x,z)=>{
      const dx=x-f.x-.032*f.vx,dz=z-f.z-.032*f.vz,mag=Math.max(.09,Math.hypot(dx,dz));
      const value=k=>Math.trunc(1000*k/mag)/1000;
      return {x:value(dx),z:value(dz)};
    };
    for(let i=0;i<110;i++){
      if(i&&near(a,x1,z1)&&near(b,x2,z2)){mark(phase);return;}
      tick(steer(a,x1,z1),steer(b,x2,z2));
    }
    throw new RouteHold('unreachable-'+phase);
  };
  for(let i=1;i<=3;i++){
    const theta=i*Math.PI/6,dx=sign*Math.sin(theta),dz=z*Math.cos(theta);
    const o=fixture(m,card.piece),gap=radius+.64;
    walk('arc-'+i,o.x+dx*(gap+1.04),o.z+dz*(gap+1.04),o.x+dx*gap,o.z+dz*gap);
  }
  const o=fixture(m,card.piece),gap=Math.sqrt((radius+.515)**2-depth**2);
  // A straight rightward kick at the +X rival is a local step-in chord.
  // Use an oblique lane on that side to retain the explicit Side Kick.
  const dx=along??(sign<0&&card.verb==='slam'?.84:1.04);
  const dz=Math.sqrt(1.04**2-dx**2);
  walk('face',o.x+sign*(gap+dx),o.z+depth-dz,
    o.x+sign*gap,o.z+depth);
  wait(10);
  mark('settled');
  if(a.mode!=='ready'||b.mode!=='ready'||a.outside!==o.outside||b.outside!==o.outside)
    throw new RouteHold('wrong-side-or-state');
}
