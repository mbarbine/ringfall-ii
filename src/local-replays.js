// src/local-replays.js — Admit local authority commands and isolate replay failures.
import {createReplayRecorder,createReplayCursor,validateReplayTape,verifyReplayStart,verifyReplayStep,replayAvailable,attachReplayHighlights,projectReplayHighlight} from './replay-tape.js';

// A recorder is optional: capture faults must never interrupt a live bout.
// Only complete, consecutive authority commands may earn a verified tape.
export function createLocalReplayCapture({options,match,desk,makeClip}){
  let recorder;
  try{recorder=createReplayRecorder(options,match);}catch{return null;}
  let valid=true,seen=match.serial??0,marksValid=true,sealed=false,recording=false,observing=false;
  return {
    changes:recorder.changes,
    record(tick,command){
      if(!valid||sealed)return false;
      if(recording){valid=false;return false;}
      recording=true;
      try{valid=recorder.record(tick,command)&&valid;return valid;}finally{recording=false;}
    },
    observe(game){
      if(!valid||sealed||!marksValid)return;
      // An incomplete observation cannot certify a nested selection.
      if(observing){marksValid=false;return;}
      observing=true;
      try{
        if(game.serial===seen&&!game.result)return;
        const delta=game.events.filter(e=>e.n>seen);
        for(const event of delta){if(event.n!==seen+1)throw Error('Incomplete replay event history');seen=event.n;}
        if(game.serial!==seen)throw Error('Incomplete replay event history');
        desk.observe(game.tick,delta,game.result);
      }catch{marksValid=false;}finally{observing=false;}
    },
    finish(game,{id,now=Date.now()}={}){
      if(!valid||sealed||recording||observing||game.phase!=='result')return null;
      // Seal before optional callbacks: terminal capture cannot admit more commands
      // or repeat highlight work, even if the first finalization fails.
      sealed=true;
      if(!game.result)return null;
      const terminalTick=game.tick;
      // The command tape can survive an incomplete event history, but its
      // highlight selection must cover the final authority serial.
      const completeMarks=marksValid&&game.serial===seen;
      const tape=recorder.finish(game,{id,now});
      let marks=[];
      try{
        if(completeMarks){
          // Pin the selected rows before calling optional clip builders.
          for(const mark of [...desk.rows]){
            try{const clip=makeClip(mark,terminalTick);if(clip)marks.push(projectReplayHighlight(clip));}
            catch{/* A failed clip must not discard other observed marks. */}
          }
        }
      }catch{/* The command tape remains usable without optional highlights. */}
      return attachReplayHighlights(tape,marks);
    },
  };
}

// Every playback checks its recorded authority boundary. Demonstrations and
// imported legacy tapes have no terminal checkpoint; never label them verified.
export function createLocalReplayPlayback(tape,match,{now=Date.now}={}){
  validateReplayTape(tape,match.version);
  // Pin admitted authority metadata without duplicating the cursor timeline.
  const admitted={schema:tape.schema,kind:tape.kind,v:tape.v,createdAt:tape.createdAt,expiresAt:tape.expiresAt,
    initial:tape.initial,through:tape.through,terminal:tape.terminal,result:structuredClone(tape.result)};
  // Pin the validated command timeline before invoking the caller clock.
  const cursor=createReplayCursor(tape);
  // An observed expiry is terminal for this viewer, even if the wall clock
  // subsequently moves backwards. Legacy demonstrations remain unaffected.
  let unavailable=false,checkingClock=false;
  const expired=()=>{
    if(admitted.schema!==1||unavailable)return unavailable;
    // A nested request cannot borrow an unfinished retention decision.
    if(checkingClock){unavailable=true;return true;}
    checkingClock=true;
    try{if(!replayAvailable(admitted,now()))unavailable=true;}
    catch{unavailable=true;} // Without a valid clock, private playback cannot establish retention.
    finally{checkingClock=false;}
    return unavailable;
  };
  const check=()=>{if(expired())throw Error('Replay retention has expired');};
  check();verifyReplayStart(admitted,match);check();
  let nextTick=0,awaiting=false,closed=false,advancing=false;
  const requireSequence=valid=>{
    if(!valid){closed=true;throw Error('Replay authority sequence mismatch');}
  };
  return {
    expired,
    command(tick){
      check();requireSequence(!closed&&!awaiting&&tick===nextTick);
      const command=cursor(tick);awaiting=true;return command;
    },
    advanced(game,priorTick){
      check();requireSequence(!closed&&!advancing&&awaiting&&priorTick===nextTick);
      advancing=true;
      try{
        const finished=verifyReplayStep(admitted,game,nextTick);
        // Every authority verification may cross the original retention deadline.
        check();
        // A nested authority request may have been caught by a caller callback.
        // Never publish progress or reopen a viewer retired by that request.
        requireSequence(!closed);
        nextTick++;awaiting=false;closed=finished;return finished;
      }catch(error){closed=true;throw error;}finally{advancing=false;}
    },
  };
}
