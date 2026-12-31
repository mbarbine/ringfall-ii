// Private, fixed arithmetic for newly started, local keyboard studies.
// Only a match begun here can be advanced. An existing recording, room,
// snapshot or restored historical authority has no entry point.
import {createMatch,step,enableOpenRulesExhibition,stepOpenRulesExhibition,canCover,DT,HZ,currentRules}
  from '../../src/simulation.js';
import {roster,venues} from '../../src/league.js';
import {localCombatCommand} from '../../src/local-combat-context.js';
import {rushRoute} from '../../src/breakneck.js';
import {legalLocalSenton} from '../../src/mat-exchange.js';
import {gripPolicy} from '../../src/grip-policy.js';
import {groundStrikePolicy} from '../../src/ground-strikes.js';
import {surfaceImpactPolicy} from '../../src/surface-impact.js';
import {ringsidePolicy} from '../../src/ringside-kit.js';

const standard=new Set(['rules','mode','format','venue','ids','seed','closeStart','discipline',
  'spacing','directRoutes','kineticPolicy','guardPolicy','strikeFalls','strikeContact']);
const paired={gripPolicy,groundStrikes:groundStrikePolicy,impactPolicy:surfaceImpactPolicy,ringside:ringsidePolicy};

function validOrigin(o,allowPaired){
  if(!o||o.rules!==currentRules||o.mode!=='singles'||!Number.isSafeInteger(o.seed)||
     !Array.isArray(o.ids)||o.ids.length!==2||o.ids.some(id=>!roster.some(f=>f.id===id)))return false;
  const keys=Object.keys(o);
  if(keys.every(k=>standard.has(k)))return o.venue==='dome'&&o.format==='standard';
  return allowPaired&&['yard','dome'].includes(o.venue)&&['standard','brawl'].includes(o.format)&&
    (o.format==='standard'||o.venue==='dome')&&keys.every(k=>standard.has(k)||Object.hasOwn(paired,k))&&
    Object.keys(paired).every(k=>o[k]===paired[k]);
}

// Each bundle binds exactly one heading implementation and one set of
// permitted opening types. No option on a command can select the profile.
export function localStudy(allowPaired){
  const started=new WeakMap();

  function open(options,local){
    if(currentRules!==39||HZ!==60||DT!==1/60||typeof local!=='boolean'||!validOrigin(options,allowPaired))
      throw Error('Expected a new standing-study opening.');
    const m=createMatch(structuredClone(options));
    if(local)enableOpenRulesExhibition(m);
    if(m.tick!==0||m.version!==currentRules)throw Error('Unexpected opening clock.');
    started.set(m,{advance:local?stepOpenRulesExhibition:step,tick:0});
    return m;
  }

  function active(m){
    const record=started.get(m);
    if(!record||m.version!==currentRules||m.phase!=='live'||record.tick!==m.tick||m.tick>=1024)
      throw Error('Missing or stale direction match.');
    return record;
  }
  function send(m,seat,raw){
    active(m);
    if(seat!==0&&seat!==1)throw Error('Invalid seat.');
    return localCombatCommand(m,m.players[seat],m.players[1-seat],raw,venues[m.options.venue],rushRoute,canCover,legalLocalSenton);
  }
  function advance(m,packet){
    const record=active(m);
    started.delete(m);
    record.advance(m,packet);
    if(m.tick!==++record.tick)throw Error('Direction tick discontinuity.');
    started.set(m,record);
  }
  return {open,send,advance};
}
