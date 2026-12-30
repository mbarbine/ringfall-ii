// Only the isolated measurement page and its local checker import this file.
// Both controls get precisely the packets sent to the trial. No replay,
// renderer or new booking can opt into a recipe through match options.
import {createMatch,step,enableOpenRulesExhibition,stepOpenRulesExhibition} from '../../src/simulation.js';
import {leadCrossVersion,selectLeadCrossBook} from '../../src/modern-combo-catalog.js';

export function openBookTrial({book,options,local,seat},m,copy){
  if(book!==leadCrossVersion||local!==true||![0,1].includes(seat)||options?.rules!==39||
    options.mode!=='singles'||options.venue!=='dome'||m===copy||m.tick!==0||copy.tick!==0)
    throw Error('A fresh, explicitly versioned Exhibition pair is required.');
  const standard=createMatch(structuredClone(options)),exhibition=createMatch(structuredClone(options));
  enableOpenRulesExhibition(exhibition);
  selectLeadCrossBook(m,book);
  selectLeadCrossBook(copy,book);
  const rows=[m,standard,exhibition].map(game=>({game,serial:game.serial,starts:[],finishes:[]}));
  let tick=0;
  function observe(packet){
    if(m.tick!==tick+1||m.tick!==copy.tick||m.tick>1024)throw Error('Trial clock mismatch.');
    step(standard,structuredClone(packet));
    stepOpenRulesExhibition(exhibition,structuredClone(packet));
    tick=m.tick;
    for(const row of rows){
      const {game:g,starts,finishes}=row,f=g.players[seat];
      if(g.tick!==tick)throw Error('Control clock mismatch.');
      if(f.mode==='attack'&&f.actionInstance!==starts.at(-1)?.instance)
        starts.push({tick,move:f.action,pressId:f.actionPressId,instance:f.actionInstance});
      for(const e of g.events)if(e.n>row.serial&&e.slot===seat&&e.type==='combo')
        // A standard streak can have no named recipe. Keep both keys on
        // the JSON wire so this control survives an exact browser replay.
        finishes.push({tick:e.t,code:e.comboCode??null,move:e.move??null});
      row.serial=g.serial;
    }
  }
  function report(){
    const [trial,ordinary,control]=rows.map(({starts,finishes})=>structuredClone({starts,finishes}));
    return {book,seat,tick,trial,standard:ordinary,exhibition:control};
  }
  return {observe,report};
}

export function verifyBook(report,card,guard,contact,ticks){
  if(report?.book!==leadCrossVersion||card.book!==report.book||card.seat!==report.seat||
    card.move!=='combo'||card.beat!==4||card.local!==true||report.tick!==ticks)return false;
  const {trial,standard,exhibition}=report;
  if(![trial,standard,exhibition].every(r=>Array.isArray(r?.starts)&&Array.isArray(r?.finishes)))return false;
  const fifth=trial.starts[4],end=trial.finishes.filter(r=>r.code==='PPKPP');
  return trial.starts.length===6&&fifth.move==='combo'&&fifth.tick===card.tick&&fifth.pressId===5&&
    trial.starts.filter(r=>r.move==='combo').length===1&&
    trial.finishes.some(r=>r.code==='PPKP'&&r.move==='rail_cross'&&r.tick<card.tick)&&
    end.length===Number(!guard)&&end.every(r=>r.tick===contact&&r.move==='combo')&&
    [standard,exhibition].every(c=>c.starts.length>=4&&c.starts.every(r=>r.move!=='combo')&&
      c.finishes.every(r=>r.code!=='PPKPP'));
}
