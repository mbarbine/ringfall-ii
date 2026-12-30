// Private, fixed arithmetic for newly started, local keyboard studies.
// Only a match begun here can be advanced. An existing recording, room,
// snapshot or restored historical authority has no entry point.
import {createMatch,step,enableOpenRulesExhibition,stepOpenRulesExhibition,canCover,DT,HZ,currentRules}
  from '../../src/simulation.js';
import {venues} from '../../src/league.js';
import {localCombatCommand} from '../../src/local-combat-context.js';
import {rushRoute} from '../../src/breakneck.js';
import {legalLocalSenton} from '../../src/mat-exchange.js';

export const arithmetic='direction-v1';
const started=new WeakMap();

export function open(options,local){
  if(currentRules!==39||HZ!==60||DT!==1/60||options?.rules!==currentRules||
     typeof local!=='boolean'||options.mode!=='singles'||options.format!=='standard'||
     options.venue!=='dome'||!Number.isSafeInteger(options.seed)||!Array.isArray(options.ids)||
     options.ids.length!==2||options.ids.some(id=>typeof id!=='string')||
     Object.keys(options).some(k=>!['rules','mode','format','venue','ids','seed','closeStart','discipline',
       'spacing','directRoutes','kineticPolicy','guardPolicy','strikeFalls','strikeContact'].includes(k)))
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
export function send(m,seat,raw){
  active(m);
  if(seat!==0&&seat!==1)throw Error('Invalid seat.');
  return localCombatCommand(m,m.players[seat],m.players[1-seat],raw,venues.dome,rushRoute,canCover,legalLocalSenton);
}
export function advance(m,packet){
  const record=active(m);
  started.delete(m);
  record.advance(m,packet);
  if(m.tick!==++record.tick)throw Error('Direction tick discontinuity.');
  started.set(m,record);
}
