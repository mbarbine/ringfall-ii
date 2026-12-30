import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {Input} from '../../src/input.js';
import {createMatch,step,canCover,canWriggle} from '../../src/simulation.js';
import {localCombatCommand} from '../../src/local-combat-context.js';
import {venues} from '../../src/league.js';
import {rushRoute} from '../../src/breakneck.js';
import {legalLocalSenton} from '../../src/mat-exchange.js';
import {liftCounter} from '../../src/signature-cue.js';
import {tickLimit,replyTo} from './routes-context-drive.mjs';
import {analyzeContext,verifySample} from './routes-context-audit.mjs';
import {approachScenery,fixture,RouteHold,sceneryCard} from './scenery-approach.mjs';
import {approachLine,requireLine} from './scenery-lines.mjs';

const copy=v=>JSON.parse(JSON.stringify(v));
const digest=()=>createHash('sha256');
const initial=m=>digest().update(JSON.stringify(m)).digest('hex');
const append=(hash,m)=>hash.update(JSON.stringify(m)+'\n');
const player=f=>({slot:f.slot,mode:f.mode,x:f.x,z:f.z,outside:f.outside,angle:f.angle,distance:f.distance,
  hp:f.hp,stamina:f.stamina,guard:f.guard,move:f.action,instance:f.actionInstance,target:f.target,
  pressId:f.actionPressId,duration:f.duration,reaction:f.reaction?.mode,zone:f.reaction?.zone});
const controller=()=>Object.assign(Object.create(Input.prototype),{edges:[],rules:()=>39,
  pollGamepad(){return this.heldControls;}});

function command(input,m,f,p,raw){
  const controls={x:0,z:0,run:false,guard:false,...raw};
  const {act,...held}=controls;
  input.heldControls=held;
  if(act)input.push(act,m.tick*1000/60,held,'fixture');
  const edge=input.sample(f,m.version);
  if(edge.act!==act||act&&!Number.isInteger(edge.pressId))throw Error('Lost scenery input.');
  const sent=localCombatCommand(m,f,p,edge,venues[m.options.venue],rushRoute,canCover,legalLocalSenton);
  if(act)input.noteTranslation(edge,sent);
  return sent;
}

function record(card,reply,preset){
  const {piece,seat,verb}=card;
  const m=createMatch(card.opts),a=m.players[seat],b=m.players[1-seat],inputs=m.players.map(controller);
  const sample=()=>({tick:m.tick,a:player(a),b:player(b),fixture:fixture(m,piece)});
  const hash=digest(),point=()=>({tick:m.tick,digest:hash.copy().digest('hex')});
  const result={reply,origin:initial(m),opening:copy(m.options),initial:sample(),
    path:[],tape:[],edges:[],receipts:[],setupEvents:[],events:[],changes:[]};
  if(preset!==undefined)result.preset=preset;
  const mark=phase=>result.path.push({phase,...sample()});
  let previous,follow=false;
  function tick(own={},other={}){
    if(m.tick>=tickLimit||m.phase!=='live')throw new RouteHold('clock-bound');
    const before=m.tick,n=m.serial,hp=b.hp,self=a.hp,poiseBefore=b.poise;
    const seq=m.players.map(f=>f.inputReceiptSeq),raw={[seat]:own,[1-seat]:other},packet={};
    for(const slot of [0,1]){
      packet[slot]=command(inputs[slot],m,m.players[slot],m.players[1-slot],raw[slot]);
      if(raw[slot].act)result.edges.push({tick:before+1,slot,raw:raw[slot],sent:packet[slot]});
    }
    if(result.before&&!result.pressId)result.pressId=packet[seat].pressId;
    const bytes=JSON.stringify(packet);
    if(previous===bytes)result.tape.at(-1).count++;
    else result.tape.push({tick:before+1,count:1,packet:JSON.parse(bytes)});
    previous=bytes;
    step(m,packet);
    if(m.tick!==before+1)throw Error('Scenery clock discontinuity.');
    append(hash,m);
    for(const f of m.players){
      inputs[f.slot].observeAuthority(f);
      for(const receipt of f.inputReceipts)if(receipt.seq>seq[f.slot])
        result.receipts.push({slot:f.slot,...receipt});
    }
    if(!follow){
      const rows=m.events.filter(e=>e.n>n);
      const events=result.before?result.events:result.setupEvents;
      for(const e of rows)events.push({...copy(e),actors:[player(a),player(b)],fixture:fixture(m,piece)});
      if(result.before){
        if(hp!==b.hp||self!==a.hp)result.changes.push({tick:m.tick,loss:hp-b.hp,self:self-a.hp,hp,
          poiseBefore,poise:b.poise,stamina:b.stamina,mark:m.marks.findLast(s=>s.t===m.tick),events:rows.map(e=>e.n)});
        if(!result.start&&a.inputReceipts.some(r=>r.pressId===result.pressId&&r.tick===m.tick&&r.status==='started')){
          result.start=sample();
          result.shared=point();
        }
      }
    }
    return packet[seat].pressId;
  }
  const wait=n=>{for(let i=0;i<n;i++)tick();};
  const focus=edge=>{result.before=sample();tick(edge);};
  const free=()=>a.mode==='ready'&&b.mode==='ready'&&!m.lock&&!m.pin&&!m.standCount&&
    !m.objects.some(o=>o.windup||o.flight||o.pickup);
  try{
    if(preset===undefined)approachScenery(card,{m,a,b,tick,wait,mark});
    else approachLine(card,preset,{m,a,b,tick,wait,mark});
    if(verb==='slam'||verb==='leap')focus({act:verb==='slam'?'kick':'fly',x:1});
    else{
      tick({act:'grapple'});
      if(a.mode!=='grip'||b.mode!=='held')throw new RouteHold('grip');
      result.grip=point();
      if(verb==='drop'){
        wait(24);
        focus({act:'throw',guard:true});
      }else{
        wait(2);tick({act:'prop'});wait(28);
        focus({act:'punch'});
        result.carry=point();
      }
    }
    const limit=m.tick+410;
    while(!free()&&m.tick<limit){
      let other={};
      if(reply==='guard')other={guard:true};
      else if(!result.replyTick&&(
        reply==='carry-escape'&&b.mode==='carried'&&canWriggle(b.age+1)||
        reply==='lift-counter'&&liftCounter(m,b)==='open'&&b.age>=6))other={act:'grapple'};
      if(other.guard||other.act)result.replyTick??=m.tick+1;
      tick({},other);
    }
    if(!free())throw new RouteHold('paired-recovery');
    result.recovered=sample();
    follow=true;
    tick();
    const pressId=tick({act:'punch'});
    result.next={...sample(),pressId};
  }catch(error){
    if(!(error instanceof RouteHold))throw error;
    result.hold=error.message;
    result.stopped=sample();
  }
  result.ticks=m.tick;
  result.authority=hash.digest('hex');
  return copy(result);
}

const fields=new Set(['x','z','guard','run','act','pressId','aimKick']);
const buttons=new Set(['punch','kick','fly','grapple','prop','throw','action']);
function validateTape(r){
  let tick=1,edge=0;
  for(const row of r.tape){
    const {count,packet}=row;
    if(row.tick!==tick||!Number.isSafeInteger(count)||count<=0||tick+count-1>tickLimit||
       !isDeepStrictEqual(Object.keys(packet),['0','1']))throw Error('Unexpected scenery tape interval.');
    for(const slot of [0,1]){
      const cmd=packet[slot];
      if(!cmd||!Object.keys(cmd).every(k=>fields.has(k))||!Number.isFinite(cmd.x)||!Number.isFinite(cmd.z)||
         Math.hypot(cmd.x,cmd.z)>1.000001||typeof cmd.guard!=='boolean'||cmd.run!==false)
        throw Error('Unexpected scenery controls.');
      if(cmd.act==null){
        if(cmd.pressId!=null)throw Error('Unexpected scenery press ID.');
        continue;
      }
      const raw=r.edges[edge++];
      if(count!==1||!Number.isSafeInteger(cmd.pressId)||!buttons.has(cmd.act)||!buttons.has(raw?.raw.act)||
         raw.tick!==tick||raw.slot!==slot||!isDeepStrictEqual(raw.sent,cmd))
        throw Error('Unexpected scenery edge.');
    }
    tick+=count;
  }
  if(edge!==r.edges.length||tick-1!==r.ticks)throw Error('Incomplete scenery tape.');
}

// Replay operates only on packets generated by this program. Verify saved
// packets against a renewed local performance before handing them to step.
function replay(card,r,observe){
  validateTape(r);
  const m=createMatch(card.opts),hash=digest();
  if(initial(m)!==r.origin)throw Error('Different scenery opening.');
  function visit(){
    if(!observe)return;
    const before=JSON.stringify(m);
    observe(m);
    if(JSON.stringify(m)!==before)throw Error('Scenery observation mutated authority.');
  }
  visit();
  for(const {tick,count,packet} of r.tape){
    const bytes=JSON.stringify(packet);
    for(let i=0;i<count;i++){
      step(m,JSON.parse(bytes));
      if(m.tick!==tick+i)throw Error('Scenery replay clock discontinuity.');
      visit();
      append(hash,m);
    }
  }
  const observed=hash.digest('hex');
  if(observed!==r.authority||m.tick!==r.ticks)throw Error('Scenery replay drift.');
  return observed;
}

export function replayScenery(card,r,observe){
  if(!isDeepStrictEqual(card,sceneryCard(card.id,card.seat)))throw Error('Changed scenery card.');
  const {replay:replayed,...observed}=r;
  if(replayed!==observed.authority||!isDeepStrictEqual(record(card,r.reply,r.preset),observed))
    throw Error('Changed scenery commands or observations.');
  return replay(card,r,observe);
}

export function measureScenery(card,preset){
  if(!isDeepStrictEqual(card,sceneryCard(card.id,card.seat)))throw Error('Changed scenery card.');
  if(preset!==undefined)requireLine(card,preset);
  const run=reply=>{
    const result=record(card,reply,preset);
    result.replay=replay(card,result);
    return result;
  };
  const clean=run(null),response=replyTo(card,clean),reply=response?run(response):null;
  return copy({card,clean,reply,analysis:analyzeContext(card,clean,reply),preset});
}

export function verifyScenery(card,sample,regenerate=false,preset){
  if(!isDeepStrictEqual(card,sceneryCard(card.id,card.seat)))throw Error('Changed scenery card.');
  if(preset!==undefined)requireLine(card,preset);
  if(sample.preset!==preset||sample.clean.preset!==preset||sample.reply&&sample.reply.preset!==preset)
    throw Error('Mismatched scenery approach ID.');
  validateTape(sample.clean);
  if(sample.reply)validateTape(sample.reply);
  verifySample(card,sample);
  if(regenerate){
    replayScenery(card,sample.clean);
    if(sample.reply)replayScenery(card,sample.reply);
  }
}
