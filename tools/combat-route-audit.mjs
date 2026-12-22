// tools/combat-route-audit.mjs
// Distinguish an action from a tag on another action and from a nearby control.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {setPieces} from '../src/environment.js';
import {cleanInput} from '../src/simulation.js';
import {currentRules,moveAt,venues} from '../src/league.js';
import {envFamilies,envImpactMove,envSwingMove,envThrustMove,envThrowMove} from '../src/environment-moves.js';
import {applyThrowAccent,strikeShape,throwTicks} from '../src/movebook.js';
import {probeRoutes} from './combat-route-probes.mjs';

const groundComparisons={
  ground:['standing_stomp','leg_drop'],
  ground_head_bop:['head_plunge','mat_headbutt','mat_elbow'],
  ground_punch:['elbow_drop','mount','mat_right']
};
const byVerb={
  thrust:'This piece has no portable thrust selector.',
  drop:'The landing selector reads family and breakage only. There is no separate drop result.',
  leap:'The impact selector has no aerial input. A ground throw does not establish an aerial route.'
};
const watch={
  drive:'Compare the supported lift, peak height and direction of the drive.',
  bomb:'Compare grip, seated versus standing release and receiver deceleration.',
  inverted:'Check inversion, support on descent and clearance at the landing.',
  stall:'Check time at the apex and the change of direction into the release.',
  bridge:'Compare the entry grip, hip arc, back support and end position.',
  rack:'Inspect shoulder support and the side of the release.',
  somersault:'Check both centres of rotation and the order of floor contacts.'
};

// Secondary comparison of one current procedural component. Never hash move
// names or ratings into geometry, and never treat this as a fitted rig capture.
export function componentKey(id) {
  const move=moveAt(id,currentRules);
  const kick=move.category==='heavy';
  const frames=[];
  const ticks=kick?Math.round(60*(move.anticipationDuration+move.activeDuration+move.recoveryDuration)):throwTicks(id);
  for(let i=0;i<=ticks;i++){
    if(kick)frames.push(strikeShape(id,i/60,move));
    else frames.push([false,true].map(receiver=>{
      const pivot={position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0}};
      applyThrowAccent(pivot,id,i/ticks,receiver);
      return pivot;
    }));
  }
  const encoded=JSON.stringify(frames,(_,value)=>{
    if(typeof value==='number'){
      assert.ok(Number.isFinite(value),id);
      return Math.round(value*1e6);
    }
    return value;
  });
  return createHash('sha256').update(encoded).digest('hex');
}

function selectorDomain(){
  const selected=new Set();
  for(const kind of [...envFamilies,'speakerLeft','speakerRight','table']){
    selected.add(envThrowMove(kind));
    selected.add(envThrustMove(kind));
    for(const value of [false,true]){
      selected.add(envSwingMove(kind,value));
      selected.add(envImpactMove(kind,value));
    }
  }
  selected.delete(null);
  return selected;
}

export function routeAudit(rows,observations=probeRoutes()){
  const selected=selectorDomain();
  const fixtures=new Set(['table',...Object.keys(venues).flatMap(v=>
    setPieces(v).map(o=>o.kind.replace(/(Left|Right)$/,'')))]);

  const checks=new Map();
  const trials=id=>observations.filter(x=>x.id===id);
  for(const row of rows){
    if(!row.shared.length && row.status!=='Route unclear')continue;
    const {id}=row;
    const move=moveAt(id,currentRules);
    assert.ok(move,id);
    const exact=trials(id).filter(o=>o.type!=='defense');
    const replies=trials(id).filter(o=>o.type==='defense');
    let result, task, detail='', evidence=exact, component='';
    let disposition='', comparisons=[];
    if(groundComparisons[id]){
      disposition='other-ground-action';
      comparisons=groundComparisons[id];
      result='different-mat-id';
      evidence=groundComparisons[id].flatMap(other=>trials(other));
      assert.ok(groundComparisons[id].every(other=>trials(other).length===2));
      detail='The move strip resolves other mat actions. Keep their event IDs separate from this league entry.';
      task='Find a command that starts and resolves '+id+' or request an explicit catalog disposition.';
    }else if(move.environment){
      const {kind,verb}=move.environment;
      assert.equal(selected.has(id),row.route!=='unmapped',id);
      if(row.route==='unmapped'){
        result='no-selector';
        assert.ok(byVerb[verb],id);
        const held=verb==='thrust';
        const nearby=envImpactMove(kind,true);
        detail=byVerb[verb];
        if(!fixtures.has(kind)){
          disposition='no-preset-piece';
          task='No '+kind+' piece in the preset inventories. Do not offer a command.';
        }else if(held){
          disposition='not-portable';
          task='The '+kind+' has no held profile and pickup route in these venues.';
        }else{
          disposition='surface-comparison';
          comparisons=[nearby];
          evidence=trials(nearby);
          assert.ok(evidence.length && evidence.every(o=>o.type==='impact'),id);
          task='The comparison shows a powerbomb landing. The crash is a surface event only.';
        }
      }else if(row.route==='held'){
        assert.equal(id,envThrustMove(kind));
        assert.deepEqual(exact.map(o=>o.seat).sort(),[0,1],id);
        assert.ok(exact.every(o=>o.type==='held'),id);
        result='observed-held';
        detail='On new local singles and training cards, pick up the '+kind+' and press H or tap Thrust at close range.';
        task='Review handle contact and recovery in both seats. Guard + Punch remains overhead.';
      }else if(row.route==='no-portable-fixture'){
        result='no-held-fixture';
        disposition=fixtures.has(kind)?'not-portable':'no-preset-piece';
        detail='The selector names this action but none of the five presets supplies the portable piece and held profile together.';
        task=fixtures.has(kind)?'Keep pickup unavailable for this fixed piece.':
          'No '+kind+' in the preset inventories. Review fixture and held profile together.';
      }else if(exact.length){
        assert.ok(exact.every(o=>o.type==='impact'));
        result='observed-impact';
        detail=exact[0].material?'Break precedes landing by '+exact[0].lag+' ticks. Material lookup = '+exact[0].material+'.':
          'Scenery-hit tag on a side kick. The fixture stays intact.';
        task=exact[0].material==='unmatched'?'Review the break-to-landing lookup window in src/material-impact.js.':
          'Capture the initiating action, surface event and recovery in a single shot.';
      }else{
        result=fixtures.has(kind)?'impact-unobserved':'no-impact-fixture';
        detail=result==='no-impact-fixture'?'No matching piece in the tested preset inventories.':
          'No unbroken tag in the tested paths. Landings break the object and stagger excludes loose props, pallets and the table.';
        if(fixtures.has(kind)){
          assert.equal(verb,'slam',id);
          disposition='break-only';
          comparisons=[envImpactMove(kind,true)];
          evidence=trials(comparisons[0]);
          assert.ok(evidence.length && evidence.every(o=>o.type==='impact'&&o.action==='powerbomb'),id);
          task='Check intact contact independently. A break cannot establish the intact slam tag.';
        }else{
          disposition='no-preset-piece';
          task='No '+kind+' in the preset inventories. Leave the impact unassigned.';
        }
      }
    }else{
      assert.ok(exact.length,id);
      result=exact[0].type==='action'?'observed-action':'different-event';
      if(result==='different-event'){
        disposition='different-event';
        const other=exact[0].comparison;
        assert.ok(other && exact.every(o=>o.type==='other' && o.comparison===other),id);
        comparisons=[other];
        detail='The tested control produced '+other+'. Keep the requested catalog identity unconfirmed.';
        if(id==='leg_drag'){
          const apron=trials('pull_out');
          assert.ok(apron.length===2 && apron.every(o=>o.type==='apron'));
          comparisons.push('pull_out');
          evidence=[...exact,...apron];
          detail='Standing Drag steers the grip. Pull feet at the apron crosses surfaces and resolves pull_out.';
        }
        task='Resolve the catalog identity before treating the shared throw fixture as a performance.';
      }else if(id==='corner_smash'){
        detail='The command entered rush and resolved a corner hit. The staged throw is a misleading surrogate.';
        task='Capture whip, buckle, charge and splash with the pad in view.';
      }else{
        component=componentKey(id);
        detail=row.category==='heavy'?'Current strikeShape samples at 60 Hz.':'Current paired throw accents at 60 Hz.';
        task=watch[row.throwFamily]??'Check support foot, leading leg, contact elevation and recoil.';
      }
    }
    if(disposition){
      assert.ok(!comparisons.includes(id),id);
      assert.deepEqual(new Set(evidence.map(o=>o.comparison??o.id)),new Set(comparisons),id);
    }
    if(row.status==='Route unclear'){
      if(result!=='observed-held')assert.ok(disposition && !exact.length && !comparisons.includes(id),id);
      assert.equal(cleanInput({act:id}).act,null,id);
    }
    if(result==='observed-action'){
      assert.deepEqual(replies.map(o=>o.seat).sort(),[0,1],id);
      assert.equal(replies[0].path,replies[1].path,id);
    }
    for(const sample of evidence){
      const seats=evidence.filter(o=>o.id===sample.id&&o.path===sample.path).map(o=>o.seat).sort();
      assert.deepEqual(seats,[0,1],id);
    }
    const defense=replies.length?replies[0].path+' · input '+replies.map(o=>'P'+(o.seat+1)+'@'+o.tick).join(' '):'';
    const steps=[...new Set(evidence.map(x=>(x.comparison??x.id)+' · '+x.path))].join(' | ');
    const ticks=evidence.map(x=>(evidence.length>2?x.id+' ':'')+'P'+(x.seat+1)+'@'+x.tick).join(' ');
    checks.set(id,{result,detail,steps,ticks,defense,component,peers:[],task,
      ...(disposition?{disposition,comparisons}:{})});
  }
  for(const row of rows){
    const entry=checks.get(row.id);
    if(entry?.component)entry.peers=row.shared.filter(id=>checks.get(id)?.component===entry.component);
  }
  return checks;
}

export function auditCSV(rows,audits){
  const quote=x=>'"'+String(x).replaceAll('"','""')+'"';
  const lines=['id,qualityStatus,archiveSource,sampledAction,archiveGroup,result,detail,observations,ticks,defense,componentSHA256,sameComponentInGroup,reviewNext,controlDisposition,comparisonOnly'];
  for(const r of rows){
    const a=audits.get(r.id);
    if(a)lines.push([r.id,r.status,r.source,r.sampledAction,r.shared.length?r.key:'',a.result,a.detail,
      a.steps,a.ticks,a.defense,a.component,a.peers.join('|'),a.task,a.disposition??'',a.comparisons?.join('|')??''].map(quote).join(','));
  }
  return lines.join('\n')+'\n';
}
