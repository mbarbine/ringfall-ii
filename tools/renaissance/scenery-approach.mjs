// Two local controllers travel from the default bell. Targets here are
// steering goals only. The authority alone places people and objects.
import {currentRules,venues} from '../../src/league.js';
import {equipment} from '../../src/environment.js';
import {looseRadius} from '../../src/prop-clearance.js';
import {tableSize} from '../../src/table.js';
import {gripPolicy} from '../../src/grip-policy.js';
import {floorStrikePolicy} from '../../src/strike-context.js';
import {kineticPolicy} from '../../src/kinetic-recovery.js';
import {guardPolicy} from '../../src/guard-response.js';
import {ringsidePolicy} from '../../src/ringside-kit.js';
import {contextCard,contextIds} from './routes-context-cards.mjs';

export const sceneryIds=contextIds.filter(id=>/^env_\w+_(slam|drop|leap|crash)$/.test(id));
if(currentRules!==39||sceneryIds.length!==40)throw Error('Requalify the scenery inventory.');
export class RouteHold extends Error {}

export function sceneryCard(id,seat){
  if(!sceneryIds.includes(id)||![0,1].includes(seat))throw Error('Choose a scenery ID and seat 0 or 1.');
  const {source,piece,verb,role,category}=contextCard(id,seat);
  if(role!=='conditional'||!piece||!source)throw Error('Missing scenery comparison.');
  // Keep the same public settings as the controlled comparison, without
  // importing or executing any of its positional setup.
  const opts={mode:'singles',rules:39,venue:piece==='steps'?'dome':'yard',seed:17,
    ids:seat?['dale','chad']:['chad','dale'],spacing:'footwork-v3',directRoutes:'ring-v2',
    strikeFalls:true,guardPolicy,kineticPolicy,strikeContact:floorStrikePolicy,gripPolicy,ringside:ringsidePolicy};
  return {id,seat,category,kind:'surface',role,source,origin:'native',piece,verb,opts};
}

export function fixture(m,piece){
  const o=piece==='table'?m.table:m.objects.find(o=>o.kind===piece);
  if(!o)throw new RouteHold('missing-piece');
  return {piece,x:o.x,z:o.z,outside:piece==='table'?venues[m.options.venue].ring:o.outside,
    broken:o.brokenAt??o.brokeAt??null,struck:o.struck??null,owner:o.owner??null};
}

const distance=(f,p)=>Math.hypot(f.x-p.x,f.z-p.z);
const arrived=(f,p)=>distance(f,p)<.052&&Math.hypot(f.vx,f.vz)<.32;
function steer(f,p){
  // Brake before the waypoint. Use only held axes outside the pad dead zone.
  const dx=p.x-f.x-.035*f.vx,dz=p.z-f.z-.035*f.vz;
  const gain=Math.max(.18,Math.hypot(dx,dz));
  const axis=v=>Math.abs(v)<.19?0:Math.trunc(v*1000)/1000;
  return {x:axis(dx/gain),z:axis(dz/gain)};
}

export function approachScenery(card,{m,a,b,tick,wait,mark}){
  const {piece}=card;
  const o=fixture(m,piece),v=venues[m.options.venue];
  const walk=(name,x,az,bz)=>{
    const left={x,z:az},right={x,z:bz};
    for(let i=0;i<240;i++){
      if(arrived(a,left)&&arrived(b,right)){mark(name);return;}
      tick(steer(a,left),steer(b,right));
    }
    mark(name+'-timeout');
    throw new RouteHold('walk-'+name);
  };
  // Face the short edge of the fixture. Turn around the chair on the way
  // to the pallet, using the open part of the pallet's front face.
  const s=piece==='steps'?1:Math.sign(o.z);
  // The takedown turns the receiver to one side as the shoulders fall.
  // Approach the narrow loose section a little off centre to catch that arc.
  const offset=piece==='pallet'?-.73:card.verb==='drop'&&equipment[piece]?.portable?-.18*s:0;
  const x=o.x+offset;
  if(o.outside){
    const ax=-.31,bx=.85;
    walk('apron',-v.x+.51,ax,bx);
    // A crossing is exclusive. Each seat must actually finish its exit.
    for(const f of [b,a]){
      const out={act:'action',x:-1};
      tick(f===a?out:{},f===b?out:{});
      for(let i=0;i<45&&f.mode!=='ready';i++)tick();
      if(!f.outside||f.mode!=='ready')throw new RouteHold('exit-'+f.slot);
      mark('outside-'+f.slot);
    }
    walk('aisle',x,ax,bx);
  }else{
    // Establish a lane through the open middle before moving across the
    // floor. Changing seat changes the travel, never the opening positions.
    const center=(x<0?.76:-.76);
    const az=center-s*.54,bz=center+s*.54;
    walk('turn',0,az,bz);
    if(x!==0)walk('lane',x,az,bz);
  }
  const gap=piece==='table'?tableSize.depth/2+.53:
    equipment[piece].portable?looseRadius[piece]+.5:equipment[piece].rz+.33;
  const line=o.z-s*gap;
  walk('line',x,line-s*1.04,line);
  // Finish the slow approach on the defender's stick. Loose objects can
  // slide and solid faces can stop the approach. Retain the observed result.
  for(let i=0;i<4;i++)tick({z:s*.32},{z:s*.42});
  wait(10);
  mark('settled');
  if(a.mode!=='ready'||b.mode!=='ready'||a.outside!==o.outside||b.outside!==o.outside)
    throw new RouteHold('wrong-floor-or-state');
}
