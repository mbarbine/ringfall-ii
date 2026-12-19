// tools/fight-lab-reciprocal.mjs
// Offline paired, reversed-seat and fresh-seed qualification. Never selects a live policy.
import {parseArgs} from "node:util";
import {evaluateQuality,qualityCases} from "./fight-lab-quality.mjs";
import {measureBout} from "../src/card-lab.js";
import {currentRules} from "../src/simulation.js";
const {values}=parseArgs({options:{policy:{type:"string",default:"variety"},gate:{type:"boolean"}}});
const selected=[values.policy],cases=qualityCases();
const swap=rows=>rows.map(row=>({...row,ids:[...row.ids].reverse()}));
const fresh=cases.map(row=>({...row,seed:row.seed+140000}));
const reports={development:evaluateQuality(measureBout,currentRules,selected,cases),
 reciprocal:evaluateQuality(measureBout,currentRules,selected,swap(cases)),
 fresh:evaluateQuality(measureBout,currentRules,selected,fresh),
 freshReciprocal:evaluateQuality(measureBout,currentRules,selected,swap(fresh))};
const passed=Object.values(reports).every(report=>report.passed);
console.log(JSON.stringify({schema:1,rules:currentRules,policy:values.policy,passed,reports,
 caveat:"Offline repeat/lull/one-sided gates only; no competitive fairness or human signoff."},null,2));
if(values.gate&&!passed)process.exitCode=1;
