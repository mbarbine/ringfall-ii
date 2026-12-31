// After a proven start, repeat the originally delivered physical edge with
// fresh IDs. Compare the first immediate refusal with exactly one omission.
// These are authority trials, separate from the trusted input observations.
import {isDeepStrictEqual as same} from 'node:util';
import {openContext,contextCard} from './routes-context-cards.mjs';
import {digest} from './standing-play-plan.mjs';

const ensure=(condition,what)=>{if(!condition)throw Error('Paired refusal: '+what);};
const neutral=()=>({x:0,z:0,guard:false,run:false,act:null});
const feedbackFields=new Set(['inputReceipts','inputReceiptSeq','inputFeedback','actionRefusal','pressSerial','lastInputPressId','read']);
const snapshot=(m,seat)=>({...m,players:m.players.map((f,i)=>i!==seat?f:
  Object.fromEntries(Object.entries(f).filter(([field])=>!feedbackFields.has(field))))});

export function pressureStart(sample,plan,engine){
  const {card,clean,analysis}=sample,{seat}=card;
  const start=analysis.main.start;
  ensure(same(card,contextCard(card.id,seat))&&card.origin==='native'&&card.role!=='comparison'&&plan.status==='planned'&&!plan.arithmetic&&
    !plan.reply&&plan.seat===seat&&same(plan.options,card.opts)&&clean.origin&&
    !analysis.issues.length&&start?.authorized&&start.selected&&start.tick===plan.start&&
    start.pressId===clean.pressId&&start.sent.act&&start.sent.pressId===start.pressId,'native clean start required');
  const {m,advance}=engine?{m:engine.open(plan.options,plan.local),advance:engine.advance}:openContext(card);
  const f=m.players[seat];
  let edge;
  ensure(m.version===39&&digest(m)===plan.origin,'opening');
  for(const {tick,count,value} of plan.tape){
    ensure(m.tick+1===tick&&Number.isSafeInteger(count)&&count>0&&tick+count-1<=plan.next,'command clock');
    for(let j=0;j<count;j++){
      const command=value.packet[seat];
      if(command.act&&command.pressId===start.pressId){
        ensure(!edge&&same(command,start.sent),'unowned command');
        edge=structuredClone(command);
      }
      advance(m,structuredClone(value.packet));
      ensure(m.tick===tick+j&&digest(m)===plan.states[m.tick-1],'prefix state');
      if(m.tick!==plan.start)continue;
      ensure(edge&&m.phase==='live'&&f.actionInstance===start.instance&&
        f.lastInputPressId===edge.pressId&&f.inputReceipts.some(r=>r.pressId===edge.pressId&&
          r.status==='started'&&r.seq===start.decision.seq),'start receipt');
      return {m,advance,f,edge};
    }
  }
  throw Error('Paired refusal: missing start');
}

// Compare everything except the issuer's press bookkeeping, feedback and
// tactical read history. Keep changes to that history separately visible.
function contrast(a,b,seat){
  const av=snapshot(a,seat),bv=snapshot(b,seat);
  const omitted=[...feedbackFields].filter(k=>!same(a.players[seat][k],b.players[seat][k]));
  const changed=(a,b)=>[...new Set([...Object.keys(a),...Object.keys(b)])].filter(k=>!same(a[k],b[k]));
  const fields=changed(av,bv).filter(k=>k!=='players');
  for(const [i,p] of av.players.entries())fields.push(...changed(p,bv.players[i]).map(k=>'players.'+i+'.'+k));
  return {observed:digest(av),control:digest(bv),same:same(av,bv),omitted,fields};
}

export function contextPressure(sample,plan){
  return pressureTrial(sample,plan);
}

// The comparison runner can observe a private candidate separately. Only
// contextPressure above feeds the ordinary evidence and receipt writers.
export function comparePressure(sample,plan,engine,buttons=null){
  const trace=[];
  const result=pressureTrial(sample,plan,engine,(m,control)=>{
    const player=m.players[sample.card.seat];
    const rest={...m,players:m.players.map(p=>p!==player?p:{...p,guardHeld:null})};
    trace.push({tick:m.tick,state:digest(m),omitted:digest(control),
      withoutGuard:digest(rest),guard:player.guardHeld});
  },buttons);
  return {result,trace};
}

function pressureTrial(sample,plan,engine,inspect,buttons){
  const first=pressureStart(sample,plan,engine),second=pressureStart(sample,plan,engine);
  const {m,f,edge,advance}=first,{seat,id}=sample.card;
  const result={id,seat,start:m.tick,instance:f.actionInstance,edge,burst:[],status:'held'};
  for(let attempt=1;attempt<=30&&m.phase==='live'&&m.tick<1024;attempt++){
    const instanceBefore=f.actionInstance;
    const pressId=edge.pressId+attempt,mode=f.mode,prior=f.pendingPresses?.length??0;
    const packet={[seat]:{...edge,pressId},[1-seat]:neutral()};
    if(buttons&&attempt===buttons.attempt){
      ensure(typeof buttons.run==='boolean'&&typeof buttons.guard==='boolean','physical buttons');
      packet[seat].run=buttons.run;
      packet[seat].guard=buttons.guard;
    }
    advance(m,structuredClone(packet));
    ensure(m.tick===plan.start+attempt,'burst clock');
    const receipts=f.inputReceipts.filter(r=>r.pressId===pressId),outcome=receipts.at(-1);
    result.burst.push({tick:m.tick,pressId,mode,prior,instance:instanceBefore,receipts});
    if(outcome?.status!=='rejected'){
      second.advance(second.m,packet);
      inspect?.(m,second.m);
      ensure(same(m,second.m),'burst diverged');
      continue;
    }
    // Remove the new action only. Leave the stick, Run and Guard unchanged.
    packet[seat].act=null;
    delete packet[seat].pressId;
    second.advance(second.m,packet);
    inspect?.(m,second.m);
    const refused=receipts.length===1&&outcome.pressedAt===m.tick&&outcome.tick===m.tick&&
      outcome.act===(edge.requestedAct??edge.act)&&typeof outcome.reason==='string'&&!!outcome.reason&&
      f.lastInputPressId===pressId&&f.actionPressId!==pressId&&!f.pendingPresses?.some(e=>e.command.pressId===pressId);
    const compared=contrast(m,second.m,seat);
    Object.assign(result,compared,{at:m.tick,refused,reason:outcome.reason,pressId,
      originalInstance:instanceBefore===result.instance});
    if(!refused)return result;
    // Follow any divergence through the continuation. A one-frame
    // difference still holds the trial, even if both states converge.
    const history=[];
    if(!compared.same)history.push({tick:m.tick,fields:compared.fields});
    let lastDifference=history.at(-1)?.tick;
    const instance=f.actionInstance;
    const settled=()=>m.phase!=='live'||instance!==f.actionInstance||
      f.mode==='ready'&&!f.pendingPresses?.length&&!f.commit&&!f.buffer;
    for(let n=0;n<410&&!settled()&&m.tick<1024;n++){
      const rest={0:neutral(),1:neutral()};
      advance(m,structuredClone(rest));
      second.advance(second.m,rest);
      inspect?.(m,second.m);
      ensure(m.tick===result.at+n+1&&m.tick===second.m.tick,'recovery clock');
      if(!same(snapshot(m,seat),snapshot(second.m,seat))||f.actionPressId===pressId||
         f.inputReceipts.some(r=>r.pressId===pressId&&r.seq!==outcome.seq)){
        lastDifference=m.tick;
        if(history.length<8)history.push({tick:m.tick,fields:contrast(m,second.m,seat).fields});
      }
    }
    const end=contrast(m,second.m,seat);
    Object.assign(result,{through:m.tick,following:f.action,settled:settled(),end,
      history,difference:history[0]?.tick,lastDifference});
    if(result.originalInstance&&result.settled&&!result.difference&&end.same)result.status='observed';
    return result;
  }
  return {...result,reason:'no-immediate-refusal'};
}

export function pressureRow(sample,plan){
  const result=contextPressure(sample,plan);
  const {burst,...report}=result;
  return {...report,attempts:burst.length,receiptCount:burst.reduce((n,r)=>n+r.receipts.length,0),
    initialMode:burst[0]?.mode,finalMode:burst.at(-1)?.mode,trialSha256:digest(result)};
}

export function summarizePressure(job,rows){
  ensure(!job.arithmetic&&job.rules===39&&job.hz===60&&job.releaseAuthorized===false,'native study required');
  const attempted=rows.filter(r=>!r.unplanned);
  ensure(new Set(rows.map(r=>r.id+'@'+r.seat)).size===rows.length&&
    rows.every(r=>[0,1].includes(r.seat)&&typeof r.id==='string'&&r.id&&
      (!r.unplanned||!r.status&&!r.trialSha256)),'schedule');
  ensure(attempted.length&&attempted.every(r=>['held','observed'].includes(r.status)&&
    typeof r.reason==='string'&&r.reason&&
    /^[0-9a-f]{64}$/.test(r.trialSha256)&&Number.isSafeInteger(r.attempts)&&r.attempts>0&&r.attempts<=30&&
    (r.status!=='observed'||r.refused&&r.originalInstance&&r.same&&r.control===r.observed&&r.settled&&
      r.at===r.start+r.attempts&&r.through>=r.at&&!r.fields?.length&&!r.history?.length&&
      !r.difference&&!r.lastDifference&&r.end?.same&&r.end.control===r.end.observed)),'incomplete refusal trial');
  const reasons=[...new Set(attempted.map(r=>r.reason))].sort();
  return {...job,kind:'context-pressure',activationAllowed:false,browserObserved:false,
    attempted:attempted.length,unplanned:rows.length-attempted.length,
    observed:attempted.filter(r=>r.status==='observed').length,held:attempted.filter(r=>r.status==='held').length,
    changed:attempted.filter(r=>r.difference!==undefined).length,
    differentInstance:attempted.filter(r=>r.originalInstance===false).length,
    reasons:Object.fromEntries(reasons.map(k=>[k,attempted.filter(r=>r.reason===k).length])),rows};
}
