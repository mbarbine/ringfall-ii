// Scripted legal commands from a fresh match. No renderer, state injection or CPU seat.
import {createMatch,step,HZ,currentRules} from '../../src/simulation.js';
import {gripPolicy} from '../../src/grip-policy.js';
import {HighlightDesk,makeHighlightClip} from '../../src/highlight-desk.js';

// Advance one command pair at a time. The same clock drives scripted
// exports, interactive exercises and independently replayed alternatives.
export function openExchange({seat=0,approach=true,ids=['chad','dale'],wait=0}={}) {
  if (![0,1].includes(seat) || !Number.isInteger(wait) || wait<0 || wait>90 || typeof approach!=='boolean' ||
      ids.length!==2 || HZ!==60 || currentRules!==39) throw Error('Requalify the Dockyard fixture');
  const options={rules:39,mode:'singles',seed:17,venue:'dome',spacing:'footwork-v3',
    directRoutes:'ring-v2',gripPolicy,closeStart:!approach,ids:[...ids]};
  const game=createMatch(options),frames=[],desk=new HighlightDesk(),marks=[];
  let entry=approach?null:wait, resolved=null, both=null, defenseTick=null;
  const ready=[null,null];
  const capture=(commands,serial)=>{
    const events=game.events.filter(e=>e.n>serial);
    desk.observe(game.tick,events,game.result);
    for(const e of events){
      if(['grip','lift','throw','reversal'].includes(e.type))
        marks.push({tick:e.t,label:({grip:'Tie-up',lift:'Lift',throw:'Impact',reversal:'Reversal'})[e.type]});
      if(['throw','reversal'].includes(e.type)){
        if(resolved || (e.type==='throw' &&
          (e.outcome!=='hit'||e.move!=='dockyard_powerslam')))throw Error('Unexpected exchange');
        resolved=e;
      }
    }
    if(resolved)for(const p of game.players){
      if(p.mode==='ready' && ready[p.slot]===null)ready[p.slot]=game.tick;
    }
    if(resolved && both===null && game.players.every(p=>p.mode==='ready')){
      both=game.tick;marks.push({tick:both,label:'Both ready'});
    }
    frames.push({match:structuredClone(game),commands,events:structuredClone(events)});
  };
  capture(null,0);
  const done=()=>both!==null&&game.tick>=both+18;
  function advance(defend=false){
    if(done()||game.tick>=420+wait)throw Error('Exchange ended');
    if(typeof defend!=='boolean'||(defend&&(defenseTick!==null||resolved)))throw Error('Invalid counter input');
    if(game.tick>=wait && entry===null && game.players[1].x-game.players[0].x<=1.1)entry=game.tick;
    const age=game.tick-entry;
    const commands=game.tick>=wait && entry===null?[{x:1},{x:-1}]:[{},{}];
    if(entry!==null){
      if(age===0)commands[seat]={act:'grapple',pressId:1};
      if(age===2)commands[seat]={act:'slam',pressId:2};
    }
    if(defend){
      commands[1-seat]=counterInput();
      defenseTick=game.tick+1;
    }
    const {serial,tick}=game;
    step(game,structuredClone(commands));
    if(game.tick!==tick+1)throw Error('Stopped authority clock');
    capture(commands,serial);
    return frames.at(-1);
  }
  return {
    get row(){return frames.at(-1);},
    get done(){return done();},
    get grip(){return marks.find(m=>m.label==='Tie-up')?.tick??null;},
    get pressed(){return defenseTick;},
    advance,
    finish(){
      if(!done())throw Error('Incomplete exchange');
      return finishExchange({options,seat,approach,frames,marks,ready,both,desk,game,resolved});
    }
  };
}

export const counterInput=()=>({act:'grapple',guard:true,pressId:1});

function finishExchange({options,seat,approach,frames,marks,ready,both,desk,game,resolved}){
  const reversal=resolved?.type==='reversal';
  if(both===null || !resolved)throw Error('Incomplete exchange or recovery');
  const lift=marks.find(x=>x.label==='Lift')?.tick;
  const grip=marks.find(x=>x.label==='Tie-up')?.tick;
  if(!grip || !!lift===reversal)throw Error('Unexpected phase order');
  for(const row of frames){
    const t=row.match.tick;
    row.phase=t<grip?'Approach':t<resolved.t?(!lift||t<lift?'Tie-up':'Lift & turn'):
      t===resolved.t?(reversal?'Reversal':'Impact'):t<both?(reversal?'Reversed hold':'Recovery'):'Both ready';
  }
  if(grip>1)marks.unshift({tick:0,label:'Approach'});
  const clip=makeHighlightClip(desk.rows.find(m=>m.tick===resolved.t),game.tick);
  return {options,seat,reversal,approach,hz:HZ,frames,marks,ready,both,clip,beat:resolved.t};
}

export function simulate({reversal=false,...config}={}){
  if(typeof reversal!=='boolean')throw Error('Requalify the Dockyard fixture');
  const exchange=openExchange(config);
  while(!exchange.done){
    exchange.advance(reversal&&exchange.grip!==null&&exchange.row.match.tick+1===exchange.grip+9);
  }
  const ep=exchange.finish();
  if(ep.reversal!==reversal)throw Error('Unexpected exchange');
  return ep;
}
