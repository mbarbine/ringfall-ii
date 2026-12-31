// Compare the existing queue, a new-match trial and the same ordinary
// match with only the provably unfulfillable presses omitted. The control
// keeps Run, Guard, the release action, the stick and the complete clock.
import {isDeepStrictEqual as same} from 'node:util';
import {pressureStart} from './context-pressure.mjs';
import {digest} from './standing-play-plan.mjs';
import {whipProfile} from './whip-profile.mjs';

const receiptKeys=['inputReceipts','inputReceiptSeq','inputFeedback'];
const tracking=new Set([...receiptKeys,'lastInputPressId','pressSerial']);
const history=new Set([...receiptKeys,'pendingPresses','intentChoice','read']);
const blank=()=>({x:0,z:0,guard:false,run:false,act:null});
const without=(m,i,keys)=>({...m,players:m.players.map((f,k)=>k!==i?f:
  Object.fromEntries(Object.entries(f).filter(([key])=>!keys.has(key))))});
const changed=(a,b)=>[...new Set([...Object.keys(a),...Object.keys(b)])].filter(k=>!same(a[k],b[k]));

export function outboundPatterns(){
  // Eleven non-releasing stun ticks, followed by release and the next tick.
  const all=Array.from({length:13},(_,j)=>j+1);
  return [
    [],all,all.slice(0,11),all.slice(0,12),all.slice(11),
    ...[2,3,4].flatMap(n=>Array.from({length:n},(_,i)=>all.filter(t=>t%n===i))),
    ...all.map(t=>[t]),...all.slice(0,11).map(t=>[t,12,13])
  ];
}

function branch(sample,plan,engine,presses){
  const base=pressureStart(sample,plan),trial=pressureStart(sample,plan,engine),control=pressureStart(sample,plan);
  const {seat}=sample.card,{edge}=base,initial=base.f.actionInstance;
  const changes=new Set(),states=[],issued=[],canceled=[];
  let release=null,following=null,firstFault=null;
  function expect(test,reason){
    if(!test&&!firstFault)firstFault={tick:base.m.tick,reason};
  }
  expect(same(base.m,trial.m)&&same(base.m,control.m)&&base.f.duration===12&&base.f.mode==='stun'&&
    base.f.age===0&&base.m.players[1-seat].mode==='whipped'&&edge.act==='grapple'&&edge.run&&!edge.guard,'origin');
  for(let t=1;t<=55;t++){
    const id=edge.pressId+t,press=presses.includes(t),skip=press&&t<12;
    const input=press?{...edge,pressId:id}:blank();
    const packet={[seat]:input,[1-seat]:blank()};
    const omitted=structuredClone(packet);
    if(skip){
      omitted[seat].act=null;
      delete omitted[seat].pressId;
    }
    base.advance(base.m,structuredClone(packet));
    trial.advance(trial.m,structuredClone(packet));
    control.advance(control.m,omitted);
    const tick=base.m.tick;
    expect(tick===plan.start+t&&trial.m.tick===tick&&control.m.tick===tick,'clock');
    const original=base.f.inputReceipts.filter(r=>r.tick===tick);
    const actual=trial.f.inputReceipts.filter(r=>r.tick===tick);
    const current=original.find(r=>r.pressId===id);
    // Compare all non-ledger state with the omission. In particular a denied
    // press cannot update the target choice, the opponent read or a buffer.
    expect(same(without(trial.m,seat,tracking),without(control.m,seat,tracking)),'omission');
    expect(same(without(trial.m,seat,history),without(base.m,seat,history)),'action or state');
    for(const key of changed(base.f,trial.f))changes.add(key);
    for(const r of original.filter(r=>r.status==='canceled')){
      expect(r.reason==='target-changed'&&r.tick===r.pressedAt+1&&r.act===edge.act&&
        issued.at(-1)===r.pressId,'historical cancellation');
      canceled.push(r.pressId);
    }
    if(skip){
      issued.push(id);
      expect(current?.status==='queued'&&current.reason==='recovery'&&current.pressedAt===tick&&
        base.f.pendingPresses?.length===1&&base.f.pendingPresses[0].command.pressId===id,'reservation');
      const [r]=actual;
      expect(actual.length===1&&r.pressId===id&&r.pressedAt===tick&&r.act===edge.act&&
        r.status==='rejected'&&r.reason==='target-changed'&&trial.f.actionInstance===initial&&
        trial.f.lastInputPressId===id&&!trial.f.pendingPresses?.length,'immediate decision');
    }else{
      const payload=({seq,...rest})=>rest;
      expect(same(actual.map(payload),original.filter(r=>r.status!=='canceled').map(payload)),'neighboring receipts');
      if(press&&t===12){
        release=trial.f.action;
        expect(current?.status==='started'&&trial.f.actionPressId===id&&release==='grapple_miss','legal release');
      }
      if(press&&t===13)following=current?.status??null;
    }
    states.push([tick,digest(base.m),digest(trial.m),digest(control.m)]);
  }
  expect(same(issued,canceled),'unaccounted cancellation');
  return {presses,issued,canceled,release,following,ticks:states.length,
    changed:[...changes].sort(),firstFault,trace:digest(states)};
}

export function outboundStudy(sample,plan,engine){
  if(engine.policy!==whipProfile||sample.card.id!=='whip'||plan.seat!==sample.card.seat)
    throw Error('Expected the private rope trial');
  const rows=outboundPatterns().map(presses=>branch(sample,plan,engine,presses));
  return {rows,ticks:rows.reduce((n,r)=>n+r.ticks,0),failed:rows.filter(r=>r.firstFault).length,
    canceled:rows.reduce((n,r)=>n+r.canceled.length,0)};
}
