// src/sparring.js
import {smooth} from "./motion.js";

// Hand height, elbow spread, measuring hand, load, shoulder turn, cadence.
// Authored against motion identities so a custom build can inherit a style.
export const stances=Object.freeze({
  chad:             [.022,.008,.068,.024,.13, 52],
  holly_claw:       [-.046,.048,.095,.042,.08, 71],
  chad_young:       [.048,-.014,.101,.037,.18, 43],
  dale:             [-.037,.031,.041,.034,.12, 74],
  dale_young:       [.016,.023,.074,.046,.16, 54],
  thomas:           [.053,-.019,.042,.021,.09, 59],
  atlas:            [-.042,.057,.032,.025,.07, 86],
  sonny:            [.002,.014,.099,.033,.21, 56],
  sonny_young:      [.034,.006,.124,.046,.23, 42],
  wrecking_ball:    [-.063,.061,.051,.044,.11, 79],
  steve:            [.061,-.021,.061,.026,.14, 58],
  vex:              [-.022,.034,.126,.038,.24, 49],
  john:             [.031,.012,.046,.018,.08, 69],
  justin:           [.012,-.009,.088,.039,.17, 51],
  mondo:            [-.025,.045,.054,.022,.15, 81],
  nova:             [.049,-.012,.112,.049,.19, 41],
  gil:              [-.054,.022,.059,.035,.16, 68],
  josh:             [.038,.008,.082,.031,.13, 57],
  chelsea:          [.051,-.018,.106,.041,.20, 45],
  brick:            [.018,.037,.034,.024,.06, 78],
  britt:            [.026,-.006,.117,.032,.22, 48],
  beer_bandit_bill: [-.056,.042,.063,.043,.12, 77],
  beer_bandit_ted:  [-.029,.033,.085,.029,.18, 65],
});

export function sparring(actor,f,partner,tick,range,venue){
  if(actor.rules<39 || f.mode!=="ready" || f.guard || actor.guardRead || f.salute ||
    f.exploring || f.eliminated || f.wire || f.launch || f.ropeLine || f.rack ||
    !partner || partner.mode!=="ready" || partner.outside!==f.outside)return null;
  const profile=stances[actor.creation?.motion??f.id]??stances[f.id];
  // Leave the corner approach free for the first cable reach.
  const room=venue?.ring&&!f.outside?smooth((Math.min(venue.x-Math.abs(f.x),venue.z-Math.abs(f.z))-.32)/.55):1;
  const weight=room*smooth((range-1.07)/.63)*(1-smooth(actor.motion.travel/.68));
  if(!weight || !profile)return null;
  const [high,wide,measure,load,blade,beat]=profile;
  // Measure and load already belong to the inherited motion. Vary the
  // planted base with the same profile, without sliding either foot on a beat.
  actor.motion.stagger+=weight*(measure-.065)*.7;
  actor.motion.width+=weight*wide*.44;
  const t=tick*2*Math.PI/beat+f.slot*2.13+beat*.39;
  const scale=actor.reducedMotion?0:1;
  const rock=Math.sin(t)*scale, weave=Math.sin(.53*t+.7)*scale;
  const pulse=(.5+.5*Math.cos(2*t-.4))*scale;
  const probe=(.5+.5*Math.sin(t+.63))**3*(.64+.36*weave)*scale;
  const side=actor.motion.lead;
  const {pivot,bones:{chest,head}}=actor;
  // Shift between planted boots. Keep the chin tracking the opponent as
  // the lead shoulder checks distance on a slower secondary rhythm.
  pivot.position.x+=side*weight*(.026*rock+.012*weave);
  pivot.position.y-=weight*load*(.53+.70*pulse);
  pivot.position.z+=weight*(.022*weave+.024*probe);
  const turn=-side*weight*(blade+.052*rock+.087*probe);
  chest?.rotateY(turn);
  chest?.rotateZ(side*weight*(.045*weave-.035*rock));
  head?.rotateY(-turn*.88);
  head?.rotateX(weight*(.036+.031*pulse));
  return {weight,high,wide,measure,probe,rock,weave};
}

export function sparringHand(palm,stance,lead,side){
  const {weight,high,wide,measure,probe,rock,weave}=stance;
  palm.x+=side*weight*(wide+.021*weave);
  palm.y+=weight*(high+(lead?.026*rock-.03*probe:.031-.016*rock));
  palm.z+=weight*(lead?measure*(.44+probe)+.02*weave:-.018-.023*probe);
}
