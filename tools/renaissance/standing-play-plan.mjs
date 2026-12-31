// Keyboard discovery chooses strokes to try. It grants no browser credit.
// Only the harness's own Input.sample() can send a packet to its match.
import {venues,roster} from '../../src/league.js';
import {stickVector} from '../../src/thumbstick.js';
import {canCover} from '../../src/simulation.js';
import {localCombatCommand} from '../../src/local-combat-context.js';
import {rushRoute} from '../../src/breakneck.js';
import {legalLocalSenton} from '../../src/mat-exchange.js';
import {hash,json} from '../dockyard/workspace.mjs';
import {scripts,standing,openRoute,optionsFor,maxTicks} from './routes-input.mjs';
import {decisionClock} from './standing-play-clock.mjs';
import {leadCrossCard} from './routes-lead-cross.mjs';
import {openBookTrial} from './standing-book.mjs';

export const keyFor=Object.freeze({punch:'KeyJ',kick:'KeyK',headbutt:'KeyH',kung:'KeyV',smack:'KeyB',grapple:'KeyL'});
export const digest=value=>hash(json(value));
export const deviceCards=Object.freeze(['training','quick'].flatMap(mode=>['keyboard','touch']
  .map(device=>({host:'desk',mode,device,seat:0,key:mode+'-'+device}))));

export function playScripts(scope,seeds,book){
  if(scope==='book'&&seeds===0)return [0,1].map(seat=>leadCrossCard(seat,book));
  if(book!==undefined)throw Error('A dedicated book run cannot use an ordinary schedule or seed sweep.');
  const extended=scope==='extended';
  if(extended)scope='all';
  if(!['smoke','direct','all'].includes(scope)||!Number.isSafeInteger(seeds)||seeds<0||seeds>256||
    scope!=='all'&&seeds!==0)throw Error('Choose smoke, direct, all or extended with up to 256 seeds.');
  const selected=scripts(seeds).filter(s=>{
    if(s.kind==='reserve')return false;
    if(scope==='all')return true;
    if(s.kind!=='direct')return false;
    const c=s.inputs[0];
    return scope==='direct'||!c.guard&&!c.x&&!c.z&&['punch','kick','headbutt'].includes(c.act);
  });
  if(scope!=='all')return selected;
  // Single-role discovery cards must earn each role independently. Keep
  // the original cast and reverse the forward axis on the rotation walk.
  const extra=selected.filter(s=>['neutral','discipline','rotation'].includes(s.kind)||
    s.kind==='direction'&&s.inputs[0].x===-1).map(s=>({...s,ids:[...s.ids].reverse(),seat:1-s.seat,
      inputs:s.kind==='rotation'?s.inputs.map(c=>({...c,x:-c.x})):s.inputs,mirrored:true}));
  const base=[...selected,...extra];
  if(!extended)return base;
  return [...base,...additionalStrokes(base)];
}

// Keep every ordinary trial index stable. Search only additional legal
// strokes, never a requested move ID, altered position or stamina value.
function additionalStrokes(base){
  const out=[];
  for(const s of base){
    if(s.kind==='rotation')out.push({...s,inputs:s.inputs.map(({act})=>({act,run:true}))});
    if(s.kind==='sprint'&&s.inputs[0].act==='punch')
      out.push({...s,inputs:s.inputs.map(({act})=>({act,run:true,z:1}))});
  }
  for(const seat of [0,1])for(const f of roster){
    const ids=[f.id,f.id==='wrecking_ball'?'dale':'wrecking_ball'];
    if(seat)ids.reverse();
    for(const [x,z] of [[1,0],[1,-1],[-1,-1],[1,1],[-1,1]])
      out.push({seat,seed:17,ids,kind:'direction',inputs:[{act:'kick',run:true,x,z}]});
  }
  // A full reverse direction can step away from the target on one
  // side of the ring. Try the very same action after walking closer.
  for(const s of base)if(s.kind==='rotation')
    out.push({...s,range:1.04,inputs:[{act:'kick',run:true,x:-1}]});
  // Four repeatable, unmodified neutral cards discovered in a separate
  // 1,024-seed search. Always exercise both roles without changing IDs.
  const seeds=[57394,57452,57510,57564];
  for(const s of scripts(428))if(s.kind==='neutral'&&seeds.includes(s.seed))
    out.push(s,{...s,seat:1-s.seat,ids:[...s.ids].reverse(),mirrored:true});
  for(const s of base)if(s.kind==='rotation')
    out.push({...s,inputs:s.inputs.map(({act})=>({act,run:true,stick:s.seat?-1:1})),pointer:true});
  return out.map(s=>({...s,additional:true}));
}

// The on-page pad is 128 CSS pixels across. A desk pointer can press it
// 24 pixels off centre with the keyboard action held for exactly one tick.
export function stickAim(side){
  if(![-1,1].includes(side))throw Error('Invalid analog direction.');
  return stickVector(side*24/64,0);
}

export function chord({x=0,z=0,run=false,guard=false,act=null}){
  if(![x,z].every(n=>Number.isFinite(n)&&Math.abs(n)<=1)||act!==null&&!Object.hasOwn(keyFor,act))
    throw Error('Unmapped standing control.');
  // A key has no fractional travel. Replan using actual digital axes,
  // including full diagonal chords and the Run modifier.
  return [x<0?'KeyA':x>0?'KeyD':null,z<0?'KeyW':z>0?'KeyS':null,
    run?'ShiftLeft':null,guard?'KeyI':null,act?keyFor[act]:null].filter(Boolean);
}

export function appendRun(list,tick,entry){
  const previous=list.at(-1);
  if(previous&&JSON.stringify(previous.value)===JSON.stringify(entry))previous.count++;
  else list.push({tick,count:1,value:entry});
}

// Keep directional modifiers down across adjacent samples. Release all
// held keys before changing owner. Actions always use a complete tap.
export function delivery(strokes,actions=keyFor){
  const rows=[],edges=[],held=new Set();
  let slot=null,tick=0,stick=0;
  const edge=(type,code)=>{const e={type,slot,tick,code};rows.push(e);edges.push(e);};
  for(const r of [...strokes,{tick:strokes.at(-1).tick+strokes.at(-1).count,count:0,value:{slot,keys:[]}}]){
    const {keys}=r.value;
    if(r.tick!==tick+1)throw Error('Discontinuous keyboard schedule.');
    if(stick){edge('pointerup',stick);stick=0;}
    for(const code of held)if(!keys.includes(code)||slot!==r.value.slot){
      edge('keyup',code);held.delete(code);
    }
    if(!r.count)break;
    if(slot!==r.value.slot){slot=r.value.slot;rows.push({type:'owner',slot});}
    if(r.value.stick!==undefined){
      stick=r.value.stick;
      stickAim(stick);
      if(r.count!==1||keys.join()!=='ShiftLeft,KeyK')throw Error('Invalid stick chord.');
      edge('pointerdown',stick);
    }
    for(const code of keys)if(!held.has(code)){
      edge('keydown',code);
      if(Object.values(actions).includes(code)){
        if(r.count!==1)throw Error('Repeated standing action.');
        edge('keyup',code);
      }else held.add(code);
    }
    tick+=r.count;
    rows.push({type:'advance',count:r.count,tick});
  }
  return {rows,edges};
}

export function forecast(s,focus=null,guard=false,bundle=null){
  function open(){
    if(!bundle)return openRoute(s);
    if(Object.hasOwn(s,'bookVersion'))throw Error('A separate book cannot enter a direction trial.');
    const local=s.kind==='exhibition'||s.kind==='repeat';
    return {m:bundle.engine.open(optionsFor(s),local),advance:bundle.engine.advance,local};
  }
  const {m,advance,local}=open(),seat=s.seat,rival=1-seat;
  const f=m.players[seat],p=m.players[rival],visits=[],strokes=[],tape=[],states=[];
  const replay=focus!==null&&open().m,decisions=[];
  let bookTrial;
  if(s.bookVersion!==undefined&&replay){
    const {bookVersion,...control}=s;
    const primary=openRoute(control).m,shadow=openRoute(control).m;
    const check=openBookTrial({book:bookVersion,options:optionsFor(control),local,seat},primary,shadow);
    bookTrial={
      observe(packet){
        advance(primary,structuredClone(packet));
        advance(shadow,structuredClone(packet));
        if(JSON.stringify(primary)!==JSON.stringify(m)||JSON.stringify(shadow)!==JSON.stringify(m))
          throw Error('Inconsistent independent book match.');
        check.observe(packet);
      },
      report:check.report
    };
  }
  let pressId=0,follow=null,guardAt=null;
  const ready=()=>f.mode==='ready'&&p.mode==='ready'&&!m.lock&&!m.pin;
  const live=()=>m.phase==='live'&&m.tick<maxTicks;
  const gap=()=>Math.hypot(p.x-f.x,p.z-f.z);
  function tick(command={},cover=false){
    if(!live())throw Error('Standing clock exhausted.');
    const keys=chord(command),defense=cover?['KeyI']:[];
    const aim=command.stick!==undefined?stickAim(command.stick):null;
    const raw={x:aim?.x??Math.sign(command.x||0),z:aim?.z??Math.sign(command.z||0),guard:!!command.guard,run:!!command.run,
      act:command.act??null,...(command.act?{pressId:++pressId}:{})};
    const other={x:0,z:0,guard:cover,run:false,act:null};
    const delivered=bundle?bundle.engine.send(m,seat,raw):localCombatCommand(m,f,p,raw,venues.dome,rushRoute,canCover,legalLocalSenton);
    const packet={[seat]:delivered,[rival]:other};
    if(focus!==null){
      appendRun(strokes,m.tick+1,{slot:cover?rival:seat,keys:cover?defense:keys,...(aim?{stick:command.stick}:{})});
      appendRun(tape,m.tick+1,{raw:{[seat]:raw,[rival]:other},packet});
      advance(replay,JSON.parse(JSON.stringify(packet)));
    }
    const before=m.tick;
    advance(m,packet);
    if(m.tick!==before+1)throw Error('Standing clock discontinuity.');
    if(focus!==null){
      if(JSON.stringify(m)!==JSON.stringify(replay))throw Error('Standing discovery replay drift.');
      bookTrial?.observe(tape.at(-1).value.packet);
      states.push(digest(m));
      decisions.push(digest(decisionClock(m)));
    }
  }
  function walk(sign,run=false){
    const x=p.x-f.x,z=p.z-f.z,d=gap();
    tick({x:Math.abs(x)>=.38*d?sign*Math.sign(x):0,z:Math.abs(z)>=.38*d?sign*Math.sign(z):0,run});
  }
  function approach(){
    const end=Math.min(m.tick+160,maxTicks);
    if(s.kind==='sprint'||s.kind==='rotation'){
      const sprint=s.kind==='sprint';
      while(live()&&ready()&&gap()>0&&gap()<(sprint?3.15:1.77)&&m.tick<end)walk(-1);
      while(live()&&ready()&&gap()>s.range&&m.tick<end)walk(1,sprint);
      return live()&&ready()&&m.tick<end;
    }
    while(live()&&m.tick<end){
      if(ready()&&gap()>=1.04&&gap()<=1.22){
        tick();
        if(live()&&ready()&&gap()>=1.02&&gap()<=1.24)return true;
      }else if(ready()&&gap()>0)walk(gap()<1.04?-1:1);
      else tick();
    }
    return false;
  }
  function receipt(){
    const r=f.inputReceipts?.findLast(x=>x.pressId===pressId);
    return {pressId,tick:m.tick,move:r?.move??null,status:r?.status??'missing',
      instance:r?.actionInstance??null,owned:r?.status==='started'&&f.mode==='attack'&&
        f.actionPressId===pressId&&f.action===r.move&&f.actionInstance===r.actionInstance&&
        f.target===rival&&r.target===rival};
  }
  for(const [beat,command] of s.inputs.entries()){
    if(!approach())break;
    const serial=m.serial,hp=p.hp;
    tick(command);
    const visit={beat,...receipt()};
    visits.push(visit);
    if(!visit.owned)break;
    while(live()&&!ready()&&m.tick-visit.tick<180){
      const cover=beat===focus&&guard&&f.mode==='attack';
      if(cover)guardAt??=m.tick+1;
      tick({},cover);
    }
    const outcomes=m.events.filter(e=>e.n>serial&&e.attacker===seat&&e.outcome);
    const hit=outcomes[0];
    if(live()&&ready())visit.ready=m.tick;
    if(outcomes.length===1&&hit.move===visit.move&&hit.defender===rival)
      Object.assign(visit,{outcome:hit.outcome,contact:hit.t,event:hit.n,loss:hp-p.hp});
    if(!visit.ready)break;
    if(beat===focus){
      tick();
      if(live()&&ready()){tick({act:'punch'});follow=receipt();}
      break;
    }
    if(((['neutral','discipline'].includes(s.kind)&&beat>=2)||s.kind==='rotation'||s.kind==='repeat'&&beat===3)&&
       beat+1<s.inputs.length)while(live()&&f.combo?.until>=m.tick)tick();
  }
  return {options:optionsFor(s),local,seat,visits,strokes,tape,states,decisions,follow,guardAt,ticks:m.tick,
    ...(bundle?{arithmetic:bundle.pin.sha256}:{}),...(bookTrial?{books:bookTrial.report()}:{})};
}

export function planPlay(scope='smoke',seeds=0,book){
  const cards=playScripts(scope,seeds,book),chosen=new Map();
  let attempted=0,refused=0;
  for(const [trial,s] of cards.entries()){
    const {visits,local}=forecast(s);
    attempted+=visits.length;
    for(const v of visits){
      if(!v.owned){refused++;continue;}
      if(!standing.includes(v.move)||v.outcome!=='hit'||!(v.loss>0)||!v.ready)continue;
      if(book&&(v.beat!==4||v.move!=='combo'))continue;
      const key=v.move+'-'+s.seat,prior=chosen.get(key);
      if(prior&&s.additional&&(!prior.additional||s.pointer&&!prior.pointer))continue;
      if(!prior||!local&&prior.local||local===prior.local&&v.tick<prior.tick)
        chosen.set(key,{host:'harness',key,trial,seat:s.seat,kind:s.kind,local,mirrored:!!s.mirrored,
          beat:v.beat,move:v.move,tick:v.tick,device:'keyboard',
          ...(s.additional?{additional:true,pointer:!!s.pointer}:{}),...(book?{book}:{})});
    }
  }
  const cases=standing.flatMap(id=>[0,1].map(seat=>chosen.get(id+'-'+seat)).filter(Boolean));
  const missing=[0,1].map(seat=>standing.filter(id=>!chosen.has(id+'-'+seat)));
  return {scope,seeds,cards:cards.length,schedule:digest(cards),attempted,refused,standing:standing.length,
    missing,cases:book?cases:[...deviceCards,...cases]};
}
