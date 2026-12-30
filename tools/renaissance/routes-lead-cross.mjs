// Private trial only. Keep its two cards out of the ordinary route inventory.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {realpath} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {isDeepStrictEqual,parseArgs} from 'node:util';
import {leadCrossVersion} from '../../src/modern-combo-catalog.js';
import {fresh,hash,json,limited,privateJob} from '../dockyard/workspace.mjs';
import {assertCandidate} from '../qualification-plan.mjs';
import {chooseRoutes,discover,maxTicks,openRoute,optionsFor,scripts} from './routes-input.mjs';
import {persist,sharedStart} from './routes.mjs';

export function leadCrossCard(seat,bookVersion){
  if(![0,1].includes(seat)||bookVersion!==leadCrossVersion)
    throw Error('Choose seat 0 or 1 and explicitly request --book '+leadCrossVersion);
  const parent=scripts(0).find(s=>s.kind==='exhibition'&&s.seat===seat&&s.code==='PPKP');
  if(!parent||parent.expected!=='rail_cross')throw Error('Requalify Lead Cross for this parent recipe.');
  return {...parent,bookVersion,code:'PPKPP',expected:'combo',inputs:[...parent.inputs,{act:'punch'}]};
}

// The saved experiment admits only the original walk, six discrete presses
// (including the recovery check) and an optional Guard on the opposite seat.
function validateCommands(card,tape){
  if(!Array.isArray(tape)||!tape.length||tape.length>maxTicks)throw Error('Invalid command count.');
  const actions=[...card.inputs,{act:'punch'}];
  let ticks=0,presses=0;
  for(const {tick,count,packet} of tape){
    if(ticks+1!==tick||!Number.isSafeInteger(count)||count<1||ticks+count>maxTicks)
      throw Error('Invalid Lead Cross command interval.');
    ticks+=count;
    const attack=packet?.[card.seat],defense=packet?.[1-card.seat];
    if(!attack||Object.keys(packet).length!==2||
        !isDeepStrictEqual(defense,{})&&!isDeepStrictEqual(defense,{guard:true}))
      throw Error('Invalid Lead Cross seats or defense.');
    if(attack.act){
      const expected=actions[presses];
      if(!expected||count!==1||!isDeepStrictEqual(attack,{...expected,x:0,z:0,guard:false,run:false,pressId:++presses}))
        throw Error('Unexpected Lead Cross press.');
    }else if(!isDeepStrictEqual(attack,{})&&
      (!isDeepStrictEqual(attack,{x:attack.x,z:attack.z})||
       ![attack.x,attack.z].every(n=>Number.isFinite(n)&&Math.abs(n)<=1)))
      throw Error('Unexpected Lead Cross footwork.');
  }
  if(presses!==actions.length)throw Error('Incomplete Lead Cross presses.');
}

// Replay the generated commands from a new bell with no adapter, actor or
// restored state. The two controls get byte-identical packets and no book.
function replay(card,tape){
  const {m,advance}=openRoute(card),digest=createHash('sha256');
  const starts=[],finishes=[];
  for(const {tick,count,packet} of tape){
    const bytes=JSON.stringify(packet);
    for(let i=0;i<count;i++){
      const serial=m.serial;
      advance(m,JSON.parse(bytes));
      if(m.tick!==tick+i)throw Error('Lead Cross clock discontinuity.');
      digest.update(JSON.stringify(m)+'\n');
      const f=m.players[card.seat];
      if(f.mode==='attack'&&f.actionInstance!==starts.at(-1)?.instance)
        starts.push({tick:m.tick,instance:f.actionInstance,pressId:f.actionPressId,move:f.action});
      for(const e of m.events)if(e.n>serial&&e.slot===card.seat&&e.type==='combo')
        finishes.push({tick:e.t,code:e.comboCode??null,move:e.move??null,label:e.label});
    }
  }
  return {ticks:m.tick,authority:digest.digest('hex'),starts,finishes};
}

export function compareBooks(seat,bookVersion,tape){
  const card=leadCrossCard(seat,bookVersion);
  validateCommands(card,tape);
  const {bookVersion:_,...ordinary}=card;
  const compare=opening=>replay(opening,tape);
  return {trial:compare(card),exhibition:compare(ordinary),standard:compare({...ordinary,kind:'recipe'})};
}

export async function measureLeadCross(seat,bookVersion){
  const card=leadCrossCard(seat,bookVersion),discovery=discover(card);
  const pick=chooseRoutes([discovery]).find(r=>r.move==='combo'&&r.beat===4&&r.score===1);
  if(!pick||!discovery.recipe||discovery.invalid)throw Error('Missing confirmed fifth Punch on seat '+seat);
  const {fit}=await import('./routes-fit.mjs');
  const hit=await fit(card,pick,false),guard=await fit(card,pick,true);
  const issues=[];
  if(!sharedStart(pick,hit,guard))issues.push('different-start');
  for(const [kind,result] of Object.entries({hit,guard})){
    const flag=issue=>issues.push(kind+'-'+issue);
    result.issues.forEach(flag);
    const {trial,exhibition,standard}=result.comparison=compareBooks(seat,bookVersion,result.tape);
    if(trial.authority!==result.authority||trial.ticks!==result.ticks)flag('book-replay');
    const cross=trial.starts.filter(r=>r.move==='combo');
    if(cross.length!==1||cross[0].tick!==pick.tick||cross[0].instance!==result.selected?.instance||
        cross[0].pressId!==result.selected?.pressId||result.selected?.prefix!=='PPKP')flag('lead-cross-start');
    if(!trial.finishes.some(e=>e.code==='PPKP'&&e.move==='rail_cross'&&e.tick<pick.tick))
      flag('parent-recipe');
    const finishes=trial.finishes.filter(e=>e.code==='PPKPP'&&e.move==='combo');
    if(finishes.length!==Number(kind==='hit')||finishes.some(e=>e.tick!==result.selected?.contact)||
        result.selected?.combo!==(kind==='hit'))flag('finish-event');
    for(const control of [exhibition,standard]){
      if(control.starts.some(r=>r.move==='combo')||control.finishes.some(e=>e.code==='PPKPP')||
          control.authority===trial.authority)flag('control-leak');
    }
  }
  return {card,options:optionsFor(card),pick,discovery,hit,guard,issues};
}

export function verifyLeadCross(sample,seat,bookVersion){
  const card=leadCrossCard(seat,bookVersion);
  if(!isDeepStrictEqual(sample.card,card)||!isDeepStrictEqual(sample.options,optionsFor(card)))
    throw Error('Different Lead Cross opening or book.');
  for(const result of [sample.hit,sample.guard]){
    const comparison=compareBooks(seat,bookVersion,result.tape);
    if(!isDeepStrictEqual(comparison,result.comparison)||comparison.trial.authority!==result.authority||
        result.authority!==result.replay||comparison.trial.ticks!==result.ticks)
      throw Error('Lead Cross command replay differs.');
  }
}

const summaryRow=(sample,digest)=>({seat:sample.card.seat,digest,start:sample.pick.tick,issues:sample.issues,
  hitM:sample.hit.skin?.gapM??null,guardM:sample.guard.skin?.gapM??null});

async function replayJob(path,job){
  const dir=await privateJob(path);
  const {rows,...header}=JSON.parse(await limited(join(dir,'summary.json'),8192,true));
  if(!isDeepStrictEqual(header,job)||!Array.isArray(rows)||rows.length!==2)
    throw Error('Incomplete or stale Lead Cross job.');
  for(const seat of [0,1]){
    const bytes=await limited(join(dir,'seat-'+seat+'.json'),1024*1024,true);
    const sample=JSON.parse(bytes);
    if(!isDeepStrictEqual(rows[seat],summaryRow(sample,hash(bytes)))||
        Object.entries(job).some(([key,value])=>sample[key]!==value))
      throw Error('Different Lead Cross receipt.');
    verifyLeadCross(sample,seat,job.bookVersion);
  }
  return rows;
}

async function main(){
  const {values:{out,book,replay}}=parseArgs({options:{out:{type:'string'},book:{type:'string'},replay:{type:'string'}}});
  if(!!out===!!replay||book!==leadCrossVersion)
    throw Error('Use --book '+leadCrossVersion+' with --out DIR or --replay DIR');
  if(await realpath('.')!==await realpath(fileURLToPath(new URL('../../',import.meta.url))))
    throw Error('Run from the candidate checkout root.');
  const git=(...args)=>execFileSync('git',['--no-optional-locks',...args],{encoding:'utf8'}).trim();
  const revision=git('rev-parse','HEAD');
  const clean=()=>assertCandidate(revision,git('rev-parse','HEAD'),git('status','--porcelain'));
  clean();
  const job={kind:'offline-lead-cross',schema:1,revision,node:process.version,rules:39,hz:60,
    bookVersion:book,review:'pending',scope:'Experimental local Exhibition only, excluded from standing coverage.'};
  if(replay){
    const rows=await replayJob(replay,job);
    clean();
    console.log(json({...job,commandReplays:4,rows}).trim());
    if(rows.some(row=>row.issues.length))process.exitCode=1;
    return;
  }
  const dir=await fresh(out),rows=[];
  for(const seat of [0,1]){
    const sample=await measureLeadCross(seat,book);
    clean();
    const record={...job,...sample};
    await persist(join(dir,'seat-'+seat+'.json'),record);
    rows.push(summaryRow(sample,hash(json(record))));
  }
  clean();
  const summary={...job,rows};
  await persist(join(dir,'summary.json'),summary);
  console.log(json(summary).trim());
  if(rows.some(row=>row.issues.length))process.exitCode=1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
