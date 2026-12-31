// Native explicit edge capture, local translation, ordinary fixed-step authority.
// No virtual input writes a move, target, receipt, match position or outcome.
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {stickVector} from '../../src/thumbstick.js';
import {Input} from '../../src/input.js';
import {canCover,canWriggle} from '../../src/simulation.js';
import {localCombatCommand} from '../../src/local-combat-context.js';
import {venues} from '../../src/league.js';
import {rushRoute} from '../../src/breakneck.js';
import {legalLocalSenton,previewMatEntry,matTargets} from '../../src/mat-exchange.js';
import {canSlip} from '../../src/rope-exchange.js';
import {liftCounter} from '../../src/signature-cue.js';
import {heldPiece,loosePiece} from '../../src/environment.js';
import {openContext} from './routes-context-cards.mjs';

export const tickLimit=1024;
const checksum=()=>createHash('sha256');
const append=(h,m)=>h.update(JSON.stringify(m)+'\n');
const copy=value=>JSON.parse(JSON.stringify(value));
const pause=()=>({act:null,x:0,z:0,guard:false,run:false});
const inputFor=m=>Object.assign(Object.create(Input.prototype),{edges:[],rules:()=>m.version,pollGamepad:pause});
const mag=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
function walk(a,b,run=false){
  const d=mag(a,b);
  return d>.001?{x:(b.x-a.x)/d,z:(b.z-a.z)/d,run}:{};
}
// Independent keyboard attempts use full digital axes from the opening.
// Preserve the original proportional walk and its recordings separately.
function steer(command){
  const {x=0,z=0}=command;
  if([0,-1,1].includes(x)&&[0,-1,1].includes(z))return command;
  if(command.act==='kick'&&command.run&&!z&&Math.abs(x)<.5&&x)
    return {...command,x:stickVector(Math.sign(x)*24/64,0).x};
  const reach=Math.hypot(x,z);
  return {...command,x:Math.abs(x)>=.38*reach?Math.sign(x):0,
    z:Math.abs(z)>=.38*reach?Math.sign(z):0};
}
const subject=f=>({mode:f.mode,move:f.action,inside:f.inside?.id,implement:f.objectMove?.moveId,
  duration:f.duration,target:f.target,instance:f.actionInstance,pressId:f.actionPressId,stamina:f.stamina,
  hype:f.hype,hp:f.hp,x:f.x,z:f.z,outside:f.outside,angle:f.angle,guard:f.guard});
const state=(m,a,b)=>({tick:m.tick,a:subject(a),b:subject(b)});
const effect=(f)=>({mode:f.mode,instance:f.actionInstance,move:f.action,guard:f.guard,
  reaction:f.reaction?.mode,zone:f.reaction?.zone,braced:f.guardContact?.t,landed:f.landed});
const paired=(m,a,b)=>a.mode==='ready'&&b.mode==='ready'&&!m.lock&&!m.pin&&!m.standCount&&
  !m.objects.some(o=>o.flight||o.windup||o.pickup);
class Hold extends Error {}

// Only the card generation code supplies commands. Saved files never construct
// an opening, call a selector, assign a pose or choose an authority version.
function dispatch(m,inputs,seat,raw){
  if(!raw.act)return raw;
  const input=inputs[seat],f=m.players[seat],p=m.players[1-seat];
  input.push(raw.act,m.tick*1000/60,{...pause(),...raw},'fixture');
  const edge=input.sample(f,m.version);
  if(edge.act!==raw.act||!Number.isInteger(edge.pressId))throw Error('Lost explicit local edge.');
  const command=localCombatCommand(m,f,p,edge,venues[m.options.venue],rushRoute,canCover,legalLocalSenton);
  input.noteTranslation(edge,command);
  return command;
}

function approach({a,b,tick,until},range=1.08,run=false){
  until(()=>mag(a,b)<=range,150,()=>tick(walk(a,b,run)),'approach');
  if(!run)tick();
}
function taunts({a,tick,until}){
  for(let n=0;n<6&&a.hype<75;n++){
    tick({act:'taunt'});
    until(()=>a.mode==='ready',65);
  }
}
function knockdown(h,other=false){
  const turn=edge=>other?h.tick({},edge):h.tick(edge);
  turn({act:'grapple'});
  h.wait(24);
  turn({act:'throw',guard:true});
  const attacker=other?h.b:h.a,down=other?h.a:h.b;
  h.until(()=>down.mode==='down'&&down.age>=26&&attacker.mode==='ready',135,undefined,'knockdown');
}
function arrangeMat(h,card){
  const {m,a,b,tick,until}=h;
  const apron=card.id==='pull_out',side=card.seat?1:-1;
  if(apron){
    // Brawl has no cover. Move the two controllers to the rope before
    // the takedown, then actually cross during the downed recovery.
    const out={x:side*5.53,z:-2},inside={x:side*4.5,z:-2};
    if(h.digital){
      until(()=>mag(b,inside)<.18,170,()=>tick({},walk(b,inside)),'apron-lane');
      tick();
      until(()=>mag(a,out)<.18,170,()=>tick(walk(a,out)),'apron-crossing');
    }else until(()=>mag(a,out)<.25&&mag(b,inside)<.25,170,()=>{
      tick(mag(a,out)<.18?{}:walk(a,out),mag(b,inside)<.18?{}:walk(b,inside));
    },'approach-apron');
    h.wait(5);
  }
  knockdown(h);
  if(apron){
    tick({act:'action',x:side});
    until(()=>a.mode==='ready'&&a.outside,45,undefined,'exit');
  }
  const cmd={...pause(),...card.call};
  until(()=>previewMatEntry(m,a,b,cmd,card.exhibition)?.id===card.id,65,()=>{
    if(b.mode!=='down')throw new Hold('knockdown-expired');
    const boots={x:b.x+.92*Math.sin(b.angle),z:b.z+.92*Math.cos(b.angle)};
    const targets=matTargets(b),target=apron?b:card.id==='leg_drag'?boots:
      ['hair_drag','ground_head_bop'].includes(card.id)?targets.head:targets.body;
    tick(walk(a,target));
  },'no-mat-entry');
}
function reachPiece(h,card){
  const {m,a,b,tick,until}=h;
  const piece=m.objects.find(o=>o.kind===card.piece);
  if(!piece||piece.outside!==a.outside)throw new Hold('unavailable-piece');
  // The second controller leaves a free lane for the pickup. Both walk
  // through ordinary floor collisions and remain explicit for every tick.
  const waiting={x:0,z:piece.z<0?1.18:-1.18};
  if(h.digital){
    // Move the partner out of the aisle before changing the input owner.
    until(()=>mag(b,waiting)<=.16,110,()=>tick({},walk(b,waiting)),'pickup-lane');
    tick();
    until(()=>loosePiece(m,a)?.kind===piece.kind,200,()=>tick(walk(a,piece)),'pickup-approach');
    return;
  }
  until(()=>loosePiece(m,a)?.kind===piece.kind,200,()=>{
    tick(walk(a,piece),mag(b,waiting)>.16?walk(b,waiting):{});
  },'pickup-approach');
}
function airborne(h,card){
  const {a,b,tick,wait,focus}=h;
  const {run,jump,auto,act,absolute,special,x=0,z=0,range}=card.route;
  if(special)taunts(h);
  if(run)approach(h,range??(auto?2.6:jump?2.1:1.47),true);
  else wait(6);
  const sign=card.seat?-1:1;
  if(jump){
    const leap={act:'jump',run:!!run,x:run?sign:0};
    if(auto){focus(leap);h.until(()=>a.action===card.id,32,undefined,'no-automatic-flight');return;}
    tick(leap);wait(6);
  }
  const scale=Math.max(1,Math.hypot(x,z));
  focus({act,x:x*(absolute?1:sign)/scale,z:z/scale,run:!!run});
}
function cast(h,card){
  const {a,b,until,tick,wait,focus,grip}=h;
  if(card.links){
    const hand={act:'punch',guard:true};
    for(let i=2;i<card.links;i++){tick(hand);until(()=>a.mode==='ready',64);}
    approach(h,.87);
    wait(9);
    for(let i=0;i<2;i++){tick(hand);wait(20);}
    if(a.combo?.code!=='PP'||a.combo.target!==b.slot||a.chain!==card.links)throw new Hold('power-prefix');
  }else if(!card.opts.closeStart)approach(h);
  if(grip())return;
  wait(card.links?29:24);
  if(card.kind==='corner_smash'){
    tick({act:'corner'});until(()=>a.mode==='ready'&&b.mode==='cornered',128,undefined,'corner');
    focus({act:'punch'});
  }else if(card.kind==='whip')focus({act:'grapple',run:true});
  else if(card.kind==='clutch'){
    tick({act:'dodge'});wait(28);focus({act:'slam',guard:true});
  }else focus(card.call);
}
function perform(h,card){
  const {m,a,b,tick,wait,until,focus,grip}=h;
  const {id,kind,verb}=card;
  switch(kind){
    case 'hold':throw new Hold(card.reason);
    case 'flight':return airborne(h,card);
    case 'perch':{
      const v=venues[m.options.venue],s=card.seat?1:-1,post={x:s*(v.x-.2),z:v.z-.2};
      until(()=>mag(a,post)<.36,210,()=>tick(walk(a,post)),'post');
      tick({act:'corner'});wait(30);focus(card.call);return;
    }
    case 'mat':arrangeMat(h,card);focus(card.call);return;
    case 'rise':
      knockdown(h,true);
      until(()=>mag(a,b)<1.31,50,()=>tick({},walk(b,a)),'rise-range');
      focus({act:card.route?.act??'action'});return;
    case 'signature':taunts(h);focus({act:'action'});return;
    case 'cast':case 'inside':case 'corner_smash':case 'whip':case 'clutch':return cast(h,card);
    case 'utility':
      if(id==='counter'){tick({},{act:'grapple'});wait(6);focus({act:'grapple'});}
      else focus({act:id==='taunt'?'taunt':'grapple'});
      return;
    case 'gear':case 'held':
      reachPiece(h,card);
      if(id==='prop_pickup'){focus({act:'prop'});return;}
      tick({act:'prop'});wait(20);
      if(heldPiece(m,card.seat)?.kind!==card.piece)throw new Hold('no-custody');
      approach(h,1.32);
      if(heldPiece(m,card.seat)?.kind!==card.piece)throw new Hold('lost-custody');
      focus(card.call??{act:id==='prop'?'punch':id==='prop_drop'?'prop':'throw'});return;
    case 'surface':
      if(verb==='leap'||verb==='slam'){focus({act:verb==='leap'?'fly':'kick',x:1});return;}
      if(grip())return;
      if(verb==='drop'){wait(24);focus({act:'throw',guard:true});}
      else {wait(2);tick({act:'prop'});wait(28);focus({act:'punch'});h.carry();}
      return;
    default:throw Error('Unknown context.');
  }
}

export function replyTo(card,clean){
  if(card.role==='comparison'||card.role==='miss'||!clean.start)return null;
  if(card.kind==='cast')return clean.start.a.duration>=55?'lift-counter':'grip-counter';
  if(card.kind==='surface'&&card.verb==='drop'||card.kind==='signature')return 'lift-counter';
  if(card.kind==='surface'&&card.verb==='crash')return 'carry-escape';
  if(card.kind==='whip')return 'grip-counter';
  if(card.kind==='clutch')return 'escape';
  if(card.kind==='corner_smash')return 'slip';
  if(['hair_drag','leg_drag','pull_out'].includes(card.id))return 'roll';
  return 'guard';
}

function record(card,reply,digital=false){
  const {seat}=card,{m,advance}=openContext(card),a=m.players[seat],b=m.players[1-seat];
  const inputs=m.players.map(()=>inputFor(m));
  const tape=[],edges=[],receipts=[],setupEvents=[],events=[],changes=[],digest=checksum();
  const origin=checksum().update(JSON.stringify(m)).digest('hex');
  const result={reply,origin,opening:copy(m.options),initial:state(m,a,b),tape,edges,receipts,setupEvents,events,changes};
  if(digital)result.controls='keyboard-v1';
  let previous,watch=false,follow=false;
  const point=()=>({tick:m.tick,digest:digest.copy().digest('hex')});
  const tick=(own={},other={})=>{
    if(m.tick>=tickLimit||m.phase!=='live')throw new Hold('clock-bound');
    const before=m.tick,hp=b.hp,self=a.hp,poiseBefore=b.poise,n=m.serial,seq=m.players.map(f=>f.inputReceiptSeq);
    const raw={[seat]:digital?steer(own):own,[1-seat]:digital?steer(other):other},packet={};
    for(const slot of [0,1]){
      packet[slot]=dispatch(m,inputs,slot,raw[slot]);
      if(raw[slot].act)edges.push({tick:m.tick+1,slot,raw:raw[slot],sent:packet[slot],
        stamina:m.players[slot].stamina,mode:m.players[slot].mode});
    }
    if(watch&&!follow&&result.before&&!result.pressId)result.pressId=packet[seat].pressId;
    const bytes=JSON.stringify(packet);
    if(bytes===previous)tape.at(-1).count++;
    else tape.push({tick:m.tick+1,count:1,packet:JSON.parse(bytes)});
    previous=bytes;
    advance(m,packet);
    if(m.tick!==before+1)throw Error('Authority clock discontinuity.');
    append(digest,m);
    for(const f of m.players){
      inputs[f.slot].observeAuthority(f);
      for(const receipt of f.inputReceipts)if(receipt.seq>seq[f.slot])
        receipts.push({slot:f.slot,...receipt});
    }
    if(!watch){
      for(const e of m.events)if(e.n>n)setupEvents.push({t:e.t,n:e.n,type:e.type,
        slot:e.attacker??e.slot,target:e.defender??e.target,move:e.move,moveId:e.moveId,prop:e.prop,outcome:e.outcome});
    }else if(!follow){
      const current=m.events.filter(e=>e.n>n);
      for(const e of current)events.push({...copy(e),actors:[effect(a),effect(b)],lock:m.lock?.owner});
      if(hp!==b.hp||self!==a.hp){
        const mark=m.marks.findLast(mark=>mark.t===m.tick);
        changes.push({tick:m.tick,loss:hp-b.hp,self:self-a.hp,hp,mark,poiseBefore,poise:b.poise,stamina:b.stamina,
          events:current.map(e=>e.n)});
      }
      const began=card.route?.auto?a.action===card.id:a.inputReceipts.some(r=>
        r.tick===m.tick&&r.pressId===result.pressId&&r.status==='started');
      if(!result.start&&result.before&&began){
        result.start=state(m,a,b);
        result.shared=point();
      }
      if(a.mode==='ready')result.actorReady??=m.tick;
    }
    return packet[seat].pressId;
  };
  const wait=count=>{for(let i=0;i<count;i++)tick();};
  const until=(predicate,count,action=tick,reason='wait-bound')=>{
    for(let i=0;i<count&&!predicate();i++)action();
    if(!predicate())throw new Hold(reason);
  };
  function focus(command){
    result.before={...state(m,a,b),custody:heldPiece(m,seat)?.kind};
    watch=true;
    tick(command);
  }
  function grip(){
    tick({act:'grapple'});
    if(a.mode!=='grip'||b.mode!=='held')throw new Hold('no-front-tie');
    result.grip=point();
    if(reply!=='grip-counter')return false;
    wait(6);
    watch=true;
    result.replyTick=m.tick+1;
    tick({},{act:'grapple',guard:true});
    return true;
  }
  function carry(){
    result.carry=point();
  }
  try{
    perform({m,a,b,wait,tick,until,focus,grip,carry,digital},card);
    const limit=m.tick+410;
    while(!paired(m,a,b)&&m.tick<limit){
      const own=m.lock&&m.lock.owner===seat&&[22,64].includes(m.lock.age)?{act:'action'}:{};
      let other={};
      if(reply==='guard')other={guard:true};
      else if(reply==='escape'&&m.lock&&m.tick%4===0)other={act:'grapple'};
      else if(!result.replyTick){
        if(reply==='slip'&&canSlip(a))other={act:'dodge'};
        if(reply==='carry-escape'&&b.mode==='carried'&&canWriggle(b.age+1))other={act:'grapple'};
        if(reply==='lift-counter'&&liftCounter(m,b)==='open'&&b.age>=6)other={act:'grapple'};
        if(reply==='roll'&&b.mode==='grounded'&&b.age===4)other={act:'dodge'};
      }
      if(other.guard||other.act)result.replyTick??=m.tick+1;
      tick(own,other);
    }
    if(!paired(m,a,b))throw new Hold('paired-recovery');
    result.recovered=state(m,a,b);
    follow=true;
    tick();
    const fresh=tick({act:'punch'});
    result.next={...state(m,a,b),pressId:fresh};
  }catch(e){
    if(!(e instanceof Hold))throw e;
    result.hold=e.message;
  }
  result.ticks=m.tick;
  result.authority=digest.digest('hex');
  return copy(result);
}

function replay(card,result,observe){
  const {m,advance}=openContext(card);
  const digest=checksum();
  if(checksum().update(JSON.stringify(m)).digest('hex')!==result.origin)throw Error('Changed opening.');
  observe?.(m);
  for(const {tick,count,packet} of result.tape){
    if(tick!==m.tick+1||!Number.isInteger(count)||count<1||m.tick+count>tickLimit)
      throw Error('Invalid tape interval.');
    const bytes=JSON.stringify(packet);
    for(let i=0;i<count;i++){
      advance(m,JSON.parse(bytes));
      if(m.tick!==tick+i)throw Error('Replay clock discontinuity.');
      observe?.(m);
      append(digest,m);
    }
  }
  const hash=digest.digest('hex');
  if(m.tick!==result.ticks||hash!==result.authority)throw Error('Replay drift.');
  return hash;
}

export function playContext(card,reply=null){
  const r=record(card,reply);
  r.replay=replay(card,r);
  return r;
}

export function playKeyboardContext(card,reply=null){
  if(card.origin!=='native'||card.role==='comparison')throw Error('Expected a native keyboard route.');
  const r=record(card,reply,true);
  r.replay=replay(card,r);
  return r;
}

// Validate the regenerated native inputs and every observation, in addition to
// independently replaying the serialized packet stream. Fit only verified runs.
export function verifyContext(card,result,observe){
  return checkContext(card,result,observe,false);
}

export function verifyKeyboardContext(card,result,observe){
  if(card.origin!=='native'||card.role==='comparison'||result.controls!=='keyboard-v1')
    throw Error('Expected a separate keyboard recording.');
  return checkContext(card,result,observe,true);
}

function checkContext(card,result,observe,digital){
  const rebuilt=record(card,result.reply,digital);
  const {replay:hash,...expected}=result;
  if(hash!==result.authority||!isDeepStrictEqual(rebuilt,expected))throw Error('Changed context observations or commands.');
  return replay(card,result,observe);
}
