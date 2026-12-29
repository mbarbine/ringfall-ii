// tests/helpers/motion-lab-bout.js
// Record an ordinary CPU bout from the opening bell, without injecting a finish.
import {createMatch,step} from '../../src/simulation.js';
import {createReplayRecorder,MAX_REPLAY_TICKS} from '../../src/replay-tape.js';

export function recordMotionLabBout({id='motion-lab-real-bout',now=1000000,options={}}={}){
  const selected={rules:39,mode:'singles',format:'sprint',ids:['chad','dale'],
    seed:17,venue:'dome',closeStart:false,...options};
  const match=createMatch(selected),recorder=createReplayRecorder(selected,match);
  const frames=[structuredClone(match)],events=[];
  while(match.phase==='live'&&match.tick<MAX_REPLAY_TICKS){
    const before=match.serial,command={};
    if(!recorder.record(match.tick,command))throw Error('Fixture recording was interrupted.');
    step(match,{0:command});
    events.push(...structuredClone(match.events.filter(event=>event.n>before)));
    frames.push(structuredClone(match));
  }
  const marks=events.filter(event=>['throw','reversal'].includes(event.type)).slice(0,1).map(event=>({
    start:Math.max(0,event.t-60),tick:event.t,end:Math.min(match.tick,event.t+45),
    serial:event.n,kind:'Exchange',label:event.label,
  }));
  if(match.phase==='result')marks.push({start:Math.max(0,match.tick-60),tick:match.tick,
    end:match.tick,serial:0,kind:'Finish',label:match.result.method});
  const tape=recorder.finish(match,{id,now,marks});
  if(!tape)throw Error('The ordinary bout did not produce a completed recording.');
  return {tape,frames,events};
}
