// A second, authority-only fork from an observed start. Replay the same
// delivered command with distinct press IDs until admission is refused.
// Never use a cloned match. Exhibition state also lives outside the JSON.
import {isDeepStrictEqual as equal} from 'node:util';
import {continuationLimit} from '../../src/command-queue.js';
import {openRoute} from './routes-input.mjs';
import {digest} from './standing-play-plan.mjs';

const expect=(ok,label)=>{if(!ok)throw Error('Standing pressure: '+label);};
const neutral=guard=>({x:0,z:0,guard,run:false,act:null});
function consequences(m){
  return [m.tick,m.phase,m.serial,m.result,m.rng,m.score,m.events,m.lock,m.pin,
    m.players.map(f=>[f.slot,f.hp,f.stamina,f.mode,f.action,f.actionInstance,f.actionPressId,
      f.target,f.age,f.x,f.z,f.hit,f.guard,f.pendingPresses,f.buffer,f.commit,f.combo])];
}
function start(script,card,plan){
  const {m,advance,local}=openRoute(script),seat=card.seat;
  expect(!card.book&&!plan.arithmetic&&!plan.books&&script.bookVersion===undefined&&
    card.host==='harness'&&script.seat===seat&&plan.seat===seat&&card.local===local&&
    card.key===card.move+'-'+seat&&plan.guardAt===card.tick+1,'native guarded card required');
  for(const {tick,count,value} of plan.tape){
    expect(m.tick+1===tick&&Number.isSafeInteger(count)&&count>0&&tick+count-1<=plan.ticks,'tape clock');
    for(let j=0;j<count;j++){
      advance(m,structuredClone(value.packet));
      expect(m.tick===tick+j&&digest(m)===plan.states[m.tick-1],'opening state');
      if(m.tick!==card.tick)continue;
      const f=m.players[seat],v=plan.visits[card.beat],edge=value.packet[seat];
      expect(v?.owned&&f.mode==='attack'&&f.target===1-seat&&f.action===card.move&&
        v.move===f.action&&v.tick===m.tick&&v.instance===f.actionInstance&&
        edge.act&&Number.isSafeInteger(edge.pressId)&&edge.pressId===v.pressId&&
        f.actionPressId===edge.pressId,'booked start');
      return {m,f,advance,edge};
    }
  }
  throw Error('Standing pressure: missing start');
}

export function pressure(script,card,plan){
  const {m,f,advance,edge}=start(script,card,plan);
  const control=start(script,card,plan),seat=card.seat;
  const burst=[];
  for(let attempt=1;attempt<=30;attempt++){
    const pressId=edge.pressId+attempt;
    const packet={[seat]:{...edge,pressId},[1-seat]:neutral(true)};
    const prior=f.pendingPresses?.length??0;
    advance(m,structuredClone(packet));
    expect(m.tick===card.tick+attempt,'burst clock');
    const receipts=f.inputReceipts.filter(r=>r.pressId===pressId);
    const outcome=receipts.at(-1);
    burst.push({tick:m.tick,pressId,prior,receipts});
    if(outcome?.status!=='rejected'){
      control.advance(control.m,structuredClone(packet));
      expect(digest(m)===digest(control.m),'burst replay');
      continue;
    }
    // Only the last edge differs. Preserve analog movement, modifiers and
    // guard so a changed input cannot explain a displacement or impact.
    const clear=structuredClone(packet);
    clear[seat].act=null;
    delete clear[seat].pressId;
    control.advance(control.m,clear);
    const refused=receipts.length===1&&outcome.reason==='queue-full'&&
      outcome.tick===m.tick&&outcome.pressedAt===m.tick&&prior>=continuationLimit&&
      !f.pendingPresses?.some(e=>e.command.pressId===pressId)&&f.actionPressId!==pressId;
    const same=equal(consequences(m),consequences(control.m));
    const readChanged=!equal(f.read,control.f.read);
    const result={key:card.key,start:card.tick,edge,burst,refused,same,readChanged,
      at:m.tick,control:digest(consequences(control.m)),observed:digest(consequences(m))};
    // Compare the next action actually selected, or a fully drained queue.
    // Read history is tracked separately from the combat result.
    const instance=f.actionInstance;
    for(let n=1;n<=90&&m.phase==='live'&&same&&f.actionInstance===instance&&
      (f.mode!=='ready'||f.pendingPresses?.length);n++){
      const rest={[seat]:neutral(false),[1-seat]:neutral(true)};
      advance(m,structuredClone(rest));
      control.advance(control.m,rest);
      expect(m.tick===result.at+n,'continuation clock');
      if(!equal(consequences(m),consequences(control.m))){result.difference=m.tick;break;}
    }
    const settled=f.actionInstance!==instance||f.mode==='ready'&&!f.pendingPresses?.length;
    return {...result,through:m.tick,following:f.action,settled,
      status:refused&&same&&settled&&!result.difference?'observed':'held'};
  }
  return {key:card.key,start:card.tick,edge,burst,status:'held',reason:'no-refusal'};
}
