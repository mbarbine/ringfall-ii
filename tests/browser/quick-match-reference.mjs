// Match the real fresh Quick Match card, including its current recorded policies.
import {createMatch,step} from '../../src/simulation.js';
import {openingCard} from './quick-opening-booking.mjs';
import {quickMatchOptions} from '../../src/quick-match.js';
import {adrenalineDefaults} from '../../src/adrenaline.js';
import {equipmentPolicy} from '../../src/held-combat.js';
import {meshPolicy} from '../../src/climb.js';
import {kineticPolicy} from '../../src/kinetic-recovery.js';
import {portableStrikePolicy} from '../../src/environment-moves.js';
import {guardPolicy} from '../../src/guard-response.js';
import {groundStrikePolicy} from '../../src/ground-strikes.js';
import {ringsidePolicy} from '../../src/ringside-kit.js';
import {floorStrikePolicy} from '../../src/strike-context.js';
import {surfaceImpactPolicy} from '../../src/surface-impact.js';
import {gripPolicy} from '../../src/grip-policy.js';

export function quick(seed,fighter='chad'){
  return createMatch({...quickMatchOptions({...openingCard,ids:[fighter,'dale'],seed,adrenaline:adrenalineDefaults}),
    equipmentPolicy,traversal:meshPolicy,holdCorner:true,kineticPolicy,portableStrikes:portableStrikePolicy,
    guardPolicy,groundStrikes:groundStrikePolicy,ringside:ringsidePolicy,strikeFalls:true,
    strikeContact:floorStrikePolicy,impactPolicy:surfaceImpactPolicy,spacing:'footwork-v3',directRoutes:'ring-v2',gripPolicy});
}
export const idle={act:null,guard:false,x:0,z:0,run:false};
export const punch=pressId=>({...idle,act:'punch',pressId});

export function spearFollowup(first,second){
  if(!Number.isSafeInteger(first)||!Number.isSafeInteger(second)||
     first<=27||second<=first||second>18000)throw Error('Invalid opening press ticks');
  const m=quick(1292722793);
  for(let tick=1;tick<=second;tick++){
    step(m,{0:tick===first?punch(1):tick===second?punch(2):idle});
    if(m.tick!==tick)throw Error('Opening ended before the observed press');
  }
  return m.players[0].inputReceipts;
}
