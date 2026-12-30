// tools/dockyard/strike-study.mjs
// Fit a diagnostic baseline from fresh CPU bouts. No tape, media, rig fits,
// browser sessions or imported training data are accepted by this command.
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {createMatch, step, HZ, currentRules} from '../../src/simulation.js';
import {createMotionObserver} from '../../src/motion-observer.js';
import {motionLabOptions} from '../../src/motion-lab-exchange.js';
import {createLocalCombatLearning} from '../../src/combat-learning.js';
import {fullMatchFixtures} from '../fight-lab-full-match-diversity.mjs';

const round = value => Math.round(value * 1e6) / 1e6;
const names = ['intercept','rangeMMinusOne','closingMpsOverSix','guarding','kick'];
const sum = values => values.reduce((total,n) => total + n, 0);
const probability = (weights,x) => 1/(1 + Math.exp(-sum(weights.map((w,i) => w*x[i]))));

export function studyCards() {
  // Both orders of a booking, every seed and every fighter stay on one side.
  return {
    development: fullMatchFixtures(['chad','dale','gil','holly_claw','thomas','atlas',
      'sonny','vex','john','steve'],861001,10),
    holdout: fullMatchFixtures(['justin','mondo','nova','josh','chelsea'],862001,5),
  };
}

export function predictors(opening) {
  if (!opening || !['punch','kick'].includes(opening.family) ||
      !Number.isFinite(opening.rangeM) || !Number.isFinite(opening.closingMps) ||
      typeof opening.guarding !== 'boolean') throw Error('Missing pre-commitment motion sample');
  return [1,opening.rangeM-1,opening.closingMps/6,Number(opening.guarding),Number(opening.family==='kick')];
}

function collect(cards) {
  const samples = [], outcomes = {}, timings = [], bouts = [];
  let excluded = 0;
  for (const card of cards) {
    // Cold history for every card, including its reciprocal. No cross-bout adaptation.
    const options = createLocalCombatLearning().prepare({...motionLabOptions({ids:card.ids}), ...card});
    const m = createMatch(options), observer = createMotionObserver(m);
    while (!m.result && m.tick < m.limit + 3600) {
      step(m);
      observer.observe(m);
    }
    if (!m.result) throw Error('Unfinished Motion Lab study bout ' + card.seed);
    const rows = observer.rows();
    bouts.push({seed:card.seed, ids:card.ids, venue:card.venue, ticks:m.tick, exchanges:rows.length});
    for (const row of rows) {
      if (!['punch','kick'].includes(row.family)) continue;
      const {opening} = row;
      if (opening?.family !== row.family || opening.tick !== row.startTick - 1 ||
          opening.closingMps == null || row.startTick >= row.tick) { excluded++; continue; }
      samples.push({x:predictors(opening), y:Number(row.outcome === 'hit')});
      outcomes[row.outcome] = (outcomes[row.outcome] ?? 0) + 1;
      if (row.recoveryTick != null) timings.push(row.recoveryTick - row.tick);
    }
  }
  if (!samples.length) throw Error('No resolved standing strikes');
  const digest = createHash('sha256').update(JSON.stringify({bouts,samples})).digest('hex');
  timings.sort((a,b) => a-b);
  return {samples,receipt:{bouts:bouts.length, strikes:samples.length, excluded, outcomes, digest,
    readyObserved:timings.length, medianReadyTicks:timings[Math.floor(timings.length/2)] ?? null}};
}

// Batch logistic regression with a fixed learning rate and L2 penalty.
// No fitting step receives a holdout observation.
function fit(samples) {
  const weights = names.map(() => 0);
  const prior = sum(samples.map(s => s.y))/samples.length;
  if (prior === 0 || prior === 1) throw Error('A two-class development set is required');
  for (let epoch=0; epoch<300; epoch++) {
    const gradient = weights.map(() => 0);
    for (const {x,y} of samples) {
      const difference = probability(weights,x) - y;
      for (let i=0; i<x.length; i++) gradient[i] += x[i]*difference;
    }
    weights.forEach((w,i) => {weights[i] -= .4*(gradient[i]/samples.length + (i ? .01*w : 0));});
  }
  return {weights,prior};
}

export function runStudy() {
  if (currentRules !== 39 || HZ !== 60) throw Error('Requalify the Motion Lab study');
  const cards = studyCards(), dev = collect(cards.development);
  const {weights,prior} = fit(dev.samples);
  const holdout = collect(cards.holdout);
  const brier = predict => round(sum(holdout.samples.map(({x,y}) => (predict(x)-y)**2))/holdout.samples.length);
  return {schema:'frwf2.motion-strike-study.v1',rules:currentRules,hz:HZ,
    target:'Clean hit given a resolved punch or kick',source:'fresh-simulated-cpu-only',
    development:dev.receipt,holdout:holdout.receipt,
    coefficients:Object.fromEntries(names.map((key,i) => [key,round(weights[i])])),
    developmentHitRate:round(prior),holdoutBrier:brier(x => probability(weights,x)),
    constantBrier:brier(() => prior),holdoutUsedForTuning:false,promotionAuthorized:false};
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv.length !== 2) throw Error('This study takes no input');
  console.log(JSON.stringify(runStudy(), null, 2));
}
