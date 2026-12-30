// Isolated CPU worker for exactly one synthetic fit. No input paths, external
// transport, command selection, registry access or holdout runner.
import {parentPort,workerData} from 'node:worker_threads';
import {learningPlan,trainCandidate} from './refinement-training.mjs';

if(!parentPort||!workerData||Object.keys(workerData).length!==4)
  throw Error('Study worker requires an assigned synthetic plan');
const {id,revision,slot,profile}=workerData;
const options={revision,slot,profile};
if(id!==learningPlan(options).sha256)throw Error('Unexpected synthetic plan');
const candidate=trainCandidate(options);
parentPort.postMessage(candidate,[candidate.binary.buffer]);
