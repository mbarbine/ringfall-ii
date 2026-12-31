// Fitted Node rigs for regression checks only. The synthetic camera cannot
// count as an observed browser view or evidence for an engineering gate.
import {PerspectiveCamera} from 'three';
import {fittedActor,preload} from '../../tools/grip-continuity.mjs';
import {poseCard} from '../../src/ensemble.js';
import {planContextPair} from '../../tools/renaissance/context-play-job.mjs';
import {support} from '../../tools/renaissance/context-landmarks.mjs';
import {verifyContext,verifyKeyboardContext} from '../../tools/renaissance/routes-context-drive.mjs';
import {submittedLanding,submittedLift,submittedStrike} from '../../tools/renaissance/context-surfaces.mjs';
import {contextSurface} from '../../tools/renaissance/context-surface-audit.mjs';

export async function fittedContext(id,seat=0,defense=false){
  const {sample,plans}=planContextPair(id,seat,true);
  const p=plans[+defense],{card}=sample;
  const r={frames:[],contact:null,lift:null};
  const result=defense?sample.reply:sample.clean;
  const route=result.controls?verifyKeyboardContext:verifyContext;
  const {ids}=card.opts;
  await preload(ids);
  const actors=ids.map(fittedActor);
  actors.forEach(a=>a.lightRig=true);
  const owner=actors[seat],receiver=actors[1-seat];
  const camera=new PerspectiveCamera(50,1.6,.1,80);
  camera.position.set(0,6,24);
  camera.lookAt(0,1,0);
  camera.updateMatrixWorld();
  const projected=v=>v.clone().project(camera).toArray();
  try{
    route(card,result,m=>{
      if(m.tick>p.at)return;
      const before=JSON.stringify(m);
      poseCard(actors,m);
      // Match the WebGL submission pass after throw and grip constraints.
      // Updating the skeleton alone does not refresh the skinned mesh's
      // inverse bind matrix after the receiver is lifted.
      for(const actor of actors)actor.root.updateMatrixWorld(true);
      if(m.tick>=p.first){
        const {tick,players}=m,f=players[seat];
        const frame={tick,modes:players.map(p=>p.mode),action:f.action,instance:f.actionInstance,
          support:support(owner,receiver,f)};
        r.frames.push(frame);
        if(p.shots.some(s=>s.phase==='load'&&s.tick===tick)&&frame.support?.length===2)
          r.lift={tick,instance:f.actionInstance,...submittedLift(owner,receiver,id,tick,projected)};
        if(tick===p.at){
          const event=m.events.find(e=>e.t===tick&&e.n===p.actual.event.n);
          r.contact={event,strike:submittedStrike(card,owner,receiver,f,event,tick,projected),
            landing:event.type==='throw'&&event.outcome==='hit'?
              submittedLanding(receiver,players[1-seat],tick,projected):null};
        }
      }
      if(before!==JSON.stringify(m))throw Error('Presentation changed a recorded frame.');
    });
    return {card,p,r,surface:contextSurface(card,p,r)};
  }finally{actors.forEach(a=>a.release());}
}
