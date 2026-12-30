// Probe from fresh native openings. Move IDs are observations, never commands.
import {createHash} from 'node:crypto';
import {createMatch,step,enableOpenRulesExhibition,stepOpenRulesExhibition,canCover} from '../../src/simulation.js';
import {balance,currentRules,moveAt,venues,roster} from '../../src/league.js';
import {recipesFor} from '../../src/impact.js';
import {extensionRecipes,selectLeadCrossBook} from '../../src/modern-combo-catalog.js';
import {localCombatCommand} from '../../src/local-combat-context.js';
import {rushRoute} from '../../src/breakneck.js';
import {legalLocalSenton} from '../../src/mat-exchange.js';
import {canGuard,kineticPolicy,recoveryRate,responsive,timing} from '../../src/kinetic-recovery.js';
import {observeDecisions} from '../../src/exchange-read.js';
import {floorStrikePolicy} from '../../src/strike-context.js';
import {guardPolicy} from '../../src/guard-response.js';
import {tracedPlayer} from '../../tests/helpers/combat-trace-fixture.js';
import {currentCatalog} from '../combat-motion-review.mjs';
import {assertQualityInventory} from '../quality-inventory.mjs';
import contract from '../../docs/evidence/stabilization-batch-contract.json' with {type:'json'};

const catalog=currentCatalog();
export const inventory=contract.inventory.ids;
assertQualityInventory(inventory,catalog);
export const standing=inventory.filter(id=>['quick','heavy'].includes(catalog.get(id).category));
if(currentRules!==39||standing.length!==253)throw Error('Requalify standing routes for the new catalog.');
export const maxTicks=1024;
const pair=(seat,a,b)=>seat?[b,a]:[a,b];
const sequence=code=>[...code].map(letter=>({act:letter==='P'?'punch':'kick'}));
const openings=[{act:'headbutt'}];
for(const act of ['punch','kick','smack','kung']){
  const basic=act==='punch'||act==='kick';
  for(const guard of basic?[false,true]:[false]){
    for(const x of [0,-1,1])for(const z of [0,-1,1]){
      if(x&&z&&!basic)continue;
      const scale=x&&z?Math.SQRT1_2:1;
      openings.push({act,guard,x:x*scale,z:z*scale});
    }
  }
}

// Include both seats, all stock and explicitly opted-in local extension
// recipes, and a bounded search through the real neutral selector. Letting
// both fighters recover between strings opens the later, broader choices.
export function scripts(seeds){
  if(!Number.isSafeInteger(seeds)||seeds<0||seeds>4096)throw Error('Choose 0 to 4096 search seeds.');
  const out=[];
  for(const seat of [0,1]){
    for(const input of openings)
      out.push({seat,seed:17,ids:pair(seat,'holly_claw','dale'),kind:'direct',inputs:[input]});
    for(const code of ['PP','PK','KP','KK']){
      const inputs=sequence(code);
      inputs[1].guard=true;
      out.push({seat,seed:17,ids:pair(seat,'chad','dale'),kind:'return',inputs});
    }
    for(const [kind,book] of [['recipe',recipesFor(39)],['exhibition',extensionRecipes]])
      for(const [code,{move}] of Object.entries(book))
        out.push({seat,seed:17,ids:pair(seat,'chelsea','wrecking_ball'),kind,code,expected:move,inputs:sequence(code)});
    // A guarded opponent allows the same expensive directional press to
    // exhaust the attacker's real reserve without assigning stamina or HP.
    out.push({seat,seed:17,ids:pair(seat,'chelsea','wrecking_ball'),kind:'reserve',
      inputs:Array.from({length:12},()=>({act:'punch',x:Math.SQRT1_2,z:Math.SQRT1_2}))});
  }
  for(let i=0;i<seeds;i++){
    const seat=i%2,index=i%roster.length;
    const ids=pair(seat,roster[index].id,roster[(index+7)%roster.length].id);
    const inputs=sequence(['PPP','PKP','KKP','KPP'][Math.floor(i/2)%4]);
    for(let j=0;j<5;j++)inputs.push({act:(i+j+Math.floor(i/8))%2?'kick':'punch'});
    out.push({seat,seed:57137+i,ids,kind:'neutral',inputs,
      ...(seat===0&&i%10<8?{discipline:(i/2)%4}:{})});
  }
  // Append extra paths so historical script indices keep their meaning.
  // A held Run modifier from a walk is a different legal call from a
  // committed sprint. The public roster supplies each contextual menu.
  for(const [i,f] of roster.entries()){
    const seat=i%2,ids=pair(seat,f.id,f.id==='wrecking_ball'?'dale':'wrecking_ball');
    out.push({seat,seed:17,ids,kind:'rotation',range:1.32,
      inputs:Array.from({length:f.kicks.length},()=>({act:'kick',run:true,x:seat?-.36:.36}))});
    out.push({seat,seed:17,ids,kind:'direction',inputs:[{act:'kick',run:true,x:-1}]});
  }
  for(const seat of [0,1]){
    const ids=pair(seat,'chad','dale');
    for(const [x,z] of [[0,-1],[Math.SQRT1_2,-Math.SQRT1_2],[-Math.SQRT1_2,Math.SQRT1_2]])
      out.push({seat,seed:17,ids,kind:'direction',inputs:[{act:'kick',run:true,x,z}]});
    for(const [act,range,count] of [['punch',1.47,2],['punch',1.97,1],['grapple',1.42,1]]){
      out.push({seat,seed:17,ids,kind:'sprint',range,
        inputs:Array.from({length:count},()=>({act,run:true,x:seat?-.36:.36}))});
    }
    // The second confirmed string can earn an alternate exhibition finish
    // from the actual recent-strike history of the first.
    out.push({seat,seed:17,ids:pair(seat,'chelsea','wrecking_ball'),kind:'repeat',inputs:sequence('KKKKKKKK')});
  }
  // A sustained kick sequence with an explicit Singles discipline covers a
  // different return menu from alternating hands and feet.
  out.push({seat:0,seed:42,ids:['thomas','wrecking_ball'],kind:'discipline',discipline:2,
    inputs:sequence('PPPKKKKK')});
  return out;
}

const neutral=s=>s.kind==='neutral'||s.kind==='discipline';

export function optionsFor(s){
  return {rules:currentRules,mode:'singles',format:'standard',venue:'dome',ids:s.ids,seed:s.seed,
    ...(s.kind==='direct'||neutral(s)?{closeStart:true}:{}),
    ...(s.discipline!=null?{discipline:s.discipline}:{}),
    spacing:'footwork-v3',directRoutes:'ring-v2',kineticPolicy,guardPolicy,
    strikeFalls:true,strikeContact:floorStrikePolicy};
}

export function openRoute(s){
  const local=s.kind==='exhibition'||s.kind==='repeat';
  const m=createMatch(optionsFor(s));
  if(local)enableOpenRulesExhibition(m);
  if(Object.hasOwn(s,'bookVersion')){
    if(s.kind!=='exhibition')throw Error('Experimental books require a local Exhibition.');
    selectLeadCrossBook(m,s.bookVersion);
  }
  return {m,local,advance:local?stepOpenRulesExhibition:step};
}

// Re-run a selected beat with a guard edge on the following authority tick.
// Nothing changes through selection, including the opponent's state. Replay
// uses the exact delivered packets, without another adapter or any fitting.
export function drive(s,{pick,guard=false,pose}={}){
  const {seat}=s,{m,local,advance}=openRoute(s);
  const f=m.players[seat],p=m.players[1-seat];
  const decisions=observeDecisions(m);
  const replay=pick&&openRoute(s).m,tape=[],visits=[],damage=[],outcomes=[];
  const fitted=pick&&createHash('sha256'),plain=pick&&createHash('sha256');
  let prior,selected,guardAt,next,startDigest,refusal,halt=null;
  const journey=tracedPlayer(m,seat,16,(game,packet)=>{
    const raw=packet[seat];
    packet[seat]=localCombatCommand(m,f,p,raw,venues.dome,rushRoute,canCover,legalLocalSenton);
    journey.input.noteTranslation(raw,packet[seat]);
    if(pick){
      const bytes=JSON.stringify(packet);
      if(bytes===prior)tape.at(-1).count++;
      else tape.push({tick:m.tick+1,count:1,packet:JSON.parse(bytes)});
      prior=bytes;
      advance(replay,JSON.parse(bytes));
    }
    advance(game,packet);
  });
  const room=()=>m.phase==='live'&&m.tick<maxTicks;
  const ready=()=>f.mode==='ready'&&p.mode==='ready'&&!m.lock&&!m.pin;
  const gap=()=>Math.hypot(p.x-f.x,p.z-f.z);
  const tick=(command={},cover=false)=>{
    const before=m.tick,hp=p.hp,serial=m.serial;
    const id=journey.advance(command,cover?{guard:true}:{});
    if(m.tick!==before+1)throw Error('Authority clock discontinuity.');
    if(pick){
      if(m.tick>=pick.tick){
        if(hp!==p.hp)damage.push({tick:m.tick,loss:hp-p.hp});
        for(const e of m.events)if(e.n>serial&&e.outcome)
          outcomes.push({n:e.n,tick:e.t,move:e.move,attacker:e.attacker,defender:e.defender,outcome:e.outcome,loss:e.loss});
      }
      if(m.tick>=pick.tick-4)pose?.(m,journey);
      fitted.update(JSON.stringify(m)+'\n');
      plain.update(JSON.stringify(replay)+'\n');
      if(m.tick===pick.tick)startDigest=fitted.copy().digest('hex');
    }
    return id;
  };
  if(pick&&pick.tick<=4)pose?.(m,journey);
  function approach(){
    const limit=m.tick+160;
    if(s.kind==='sprint'||s.kind==='rotation'){
      // Walk back to make room, then move forward through the real velocity
      // threshold. No counters, recent moves or positions are assigned.
      const sprint=s.kind==='sprint';
      const walk=(sign,run=false)=>tick({run,x:sign*(p.x-f.x)/gap(),z:sign*(p.z-f.z)/gap()});
      while(room()&&ready()&&gap()>0&&gap()<(sprint?3.15:1.77)&&m.tick<limit)walk(-1);
      while(room()&&ready()&&gap()>s.range&&m.tick<limit)walk(1,sprint);
      return room()&&ready()&&m.tick<limit;
    }
    while(room()&&m.tick<limit){
      const d=gap();
      if(ready()&&d>=1.04&&d<=1.22){
        tick();
        if(room()&&ready()&&gap()>=1.02&&gap()<=1.24)return true;
      }else if(ready()&&d>0){
        const sign=d<1.04?-1:1;
        tick({x:sign*(p.x-f.x)/d,z:sign*(p.z-f.z)/d});
      }else tick();
    }
    return false;
  }
  for(const [beat,command] of s.inputs.entries()){
    if(!approach()){halt='approach';break;}
    const focus=pick?.beat===beat;
    const cost=f.stamina,before=p.hp,serial=m.serial,distance=gap();
    const guardDrain=command.guard&&canGuard(m,f)?balance.block.holdDrainPerSecond/60:0;
    const mag=Math.hypot(command.x??0,command.z??0);
    const runDrain=command.run&&mag&&!guardDrain?
      -recoveryRate(f,command,Math.min(1,mag),responsive(m),timing(m))/60:0;
    const prefix=f.combo?.target===p.slot&&f.combo.until>=m.tick+1?f.combo.code:'';
    const pressId=tick(command);
    const receipt=f.inputReceipts?.findLast(r=>r.pressId===pressId);
    const decision=decisions.findLast(d=>d.seat===seat&&d.pressId===pressId);
    const visit={beat,tick:m.tick,pressId,status:receipt?.status??'missing',move:receipt?.move??null,
      reason:receipt?.reason??null,instance:receipt?.actionInstance??null,mode:f.mode,
      owned:f.actionPressId===pressId&&f.actionInstance===receipt?.actionInstance&&f.action===receipt?.move&&
        f.target===p.slot&&receipt?.target===p.slot,
      prefix,distance,before:cost,after:f.stamina,guardDrain,runDrain,spent:cost-f.stamina-guardDrain-runDrain,
      laterSpend:0,bid:decision?.options.find(c=>c.id===receipt?.move)?.bid??null};
    visits.push(visit);
    if(focus)selected=visit;
    if(s.kind==='reserve'&&!refusal&&visit.status==='rejected'&&visit.reason==='stamina'){
      refusal={pressId,tick:m.tick,required:receipt.required,available:receipt.available,
        charged:cost-f.stamina,damage:before-p.hp,mode:f.mode};
      while(room()&&m.tick-visit.tick<100&&f.stamina<receipt.required)tick();
      continue;
    }
    if(visit.status!=='started'||f.mode!=='attack'){halt='decision';break;}
    while(room()&&!ready()&&m.tick-visit.tick<180){
      const cover=(focus?guard:s.kind==='reserve')&&f.mode==='attack';
      if(focus&&cover)guardAt??=m.tick+1;
      const reserve=f.stamina;
      tick({},cover);
      visit.laterSpend+=Math.max(0,reserve-f.stamina);
      if(f.mode==='ready')visit.attackerReady??=m.tick;
      if(p.mode!=='ready')delete visit.defenderReady;
      else visit.defenderReady??=m.tick;
    }
    const events=m.events.filter(e=>e.n>serial&&e.attacker===seat&&e.outcome);
    visit.events=events.length;
    visit.outcome=events[0]?.outcome??null;
    visit.contact=events[0]?.t??null;
    if(s.code&&beat===s.inputs.length-1)visit.combo=m.events.some(e=>e.n>serial&&e.type==='combo'&&
      e.t===visit.contact&&e.slot===seat&&e.target===p.slot&&
      (local?e.comboCode===s.code&&e.move===visit.move:e.label===recipesFor(39)[s.code]?.name));
    visit.hpLoss=before-p.hp;
    if(!ready()||!room()){halt='recovery';break;}
    visit.bothReady=m.tick;
    if(focus){
      tick(); // release Guard before the fresh, independent input
      if(room()&&ready())next=tick({act:'punch'});
      break;
    }
    if(refusal)break;
    if((neutral(s)&&beat>=2||s.kind==='rotation'||s.kind==='repeat'&&beat===3)&&beat+1<s.inputs.length){
      // Expire the last confirmed prefix naturally for another open choice.
      while(room()&&f.combo?.until>=m.tick)tick();
    }
  }
  const report=journey.trace.report();
  const invalid=report.invalid+report.evicted+journey.audit.report().invalid;
  if(!pick){
    const offered=[...new Set(decisions.flatMap(row=>row.options.map(c=>c.id)))].sort();
    return {visits,halt,invalid,ticks:m.tick,offered,...(refusal?{refusal}:{})};
  }
  // Fixture timestamps do not measure browser delivery. Keep ticks and
  // event identities only, so repeated recordings are byte-stable.
  const receipt=report.rows.find(r=>r.pressId===selected?.pressId);
  const row=receipt&&JSON.parse(JSON.stringify(receipt,(key,value)=>key.endsWith('Ms')?undefined:value));
  const follow=report.rows.find(r=>r.pressId===next);
  return {visits,selected,guardAt,next:follow&&{pressId:next,act:follow.input.act,status:follow.decision?.status,
    owned:f.mode==='attack'&&f.actionPressId===next&&f.actionInstance===follow.start?.instance&&
      f.action===follow.start?.move&&f.target===p.slot,
    tick:follow.start?.tick,instance:follow.start?.instance,move:follow.start?.move},halt,invalid,ticks:m.tick,
    row,damage,outcomes,tape,startDigest,authority:fitted.digest('hex'),replay:plain.digest('hex')};
}

export function discover(s){
  const result=drive(s);
  const last=result.visits.at(-1);
  if(s.code)result.recipe=last?.beat===s.inputs.length-1&&last.move===s.expected&&last.combo===true&&
    last.prefix===s.code.slice(0,-1)&&result.visits.every(v=>v.owned&&v.outcome==='hit'&&v.events===1);
  if(s.kind==='reserve'){
    const r=result.refusal,previous=result.visits.at(-3);
    result.refusalRecovered=!!r&&r.mode==='ready'&&r.required>r.available&&r.charged===0&&r.damage===0&&
      last?.owned&&last.pressId>r.pressId&&previous?.owned&&last.move===previous.move&&
      r.required===moveAt(last.move,39).staminaCost&&Math.abs(last.spent-r.required)<1e-7;
  }
  return result;
}

// Preserve every search attempt, including refusals and shortfalls. Choose
// one actual start per identity, preferring a confirmed clean contact and
// then the shortest setup. Never credit an expected or requested alias.
export function chooseRoutes(attempts){
  const found=new Map();
  for(const [trial,{visits}] of attempts.entries())for(const v of visits){
    if(v.status!=='started'||v.mode!=='attack'||!standing.includes(v.move))continue;
    const score=Number(v.owned&&v.outcome==='hit'&&v.events===1&&v.hpLoss>0&&!!v.bothReady);
    const prior=found.get(v.move);
    if(!prior||prior.score<score||prior.score===score&&v.tick<prior.tick)
      found.set(v.move,{trial,beat:v.beat,tick:v.tick,move:v.move,score});
  }
  return standing.filter(id=>found.has(id)).map(id=>found.get(id));
}

export function authorityIssues(pick,r,guard){
  const issues=[],v=r.selected,row=r.row,a=row?.start,hit=row?.results?.[0],event=r.outcomes[0];
  if(r.authority!==r.replay)issues.push('authority-drift');
  if(r.halt||r.invalid||!v?.owned||v.status!=='started'||v.tick!==pick.tick||v.move!==pick.move||
    row?.input?.mode!=='ready'||row.input.dispatched?.tick!==pick.tick-1||row?.decision?.status!=='started'||
    row?.pressId!==v?.pressId||a?.instance!==v?.instance||a?.move!==pick.move||a?.tick!==pick.tick||
    a?.mode!=='attack'||a?.target!==1-row?.seat)issues.push('press-identity');
  if(!(Math.abs(v?.spent-moveAt(pick.move,39).staminaCost)<1e-7&&v.laterSpend<1e-7))issues.push('charge');
  if(r.outcomes.length!==1||row?.results?.length!==1||event?.n!==hit?.n||event?.move!==pick.move||
    event?.attacker!==row?.seat||event?.defender!==a?.target||hit?.defender!==a?.target||
    hit?.outcome!==(guard?'block':'hit')||!(hit?.tick>=row?.window?.tick&&hit.tick<row?.recovery?.tick))
    issues.push('outcome');
  if(!Number.isFinite(hit?.loss)||!Number.isFinite(hit?.hpLoss)||
    !(Math.abs(hit.loss-hit.hpLoss)<.011&&Math.abs(v?.hpLoss-hit.hpLoss)<1e-7)||
    (guard?hit.hpLoss<0:!(hit.hpLoss>0))||r.damage.length!==Number(hit.hpLoss>0)||
    r.damage.some(d=>d.tick!==hit.tick||Math.abs(d.loss-hit.hpLoss)>1e-7))issues.push('damage');
  if(guard?(r.guardAt!==pick.tick+1||!hit?.reaction?.guard&&!hit?.reaction?.braced):
    !hit?.reaction?.reacted&&(!hit?.reaction||hit.reaction.mode==='ready'))issues.push('reaction');
  if(!(row?.recovery?.tick>row?.window?.tick&&row?.end?.tick>=row.recovery.tick&&row.end.exact&&
    row.end.mode==='ready'&&row.end.tick===v?.attackerReady&&v?.bothReady>=v?.attackerReady&&
    r.next?.act==='punch'&&r.next.owned&&r.next.status==='started'&&r.next.pressId>v?.pressId&&r.next.move&&
    r.next.instance>a?.instance&&r.next.tick===v?.bothReady+2))issues.push('recovery');
  return issues;
}
