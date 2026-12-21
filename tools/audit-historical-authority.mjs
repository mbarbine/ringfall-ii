// tools/audit-historical-authority.mjs
// Diagnose preserved rules against independent historical state pins.
// Never regenerate fixtures, change dispatch, or write historical state.
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import * as live from "../src/simulation.js";
import {snapshotRules} from "../src/archive/revisions.js";
import {historicalSnapshotExpected} from "../tests/helpers/historical-snapshot-expectation.js";

const flags=new Set(process.argv.slice(2));
if([...flags].some(flag=>flag!=="--full"))throw Error("Usage: node tools/audit-historical-authority.mjs [--full]");
const fixtures=JSON.parse(readFileSync(new URL("../tests/fixtures/rules24-authority-baseline.json",import.meta.url),"utf8"));
const hash=state=>createHash("sha256").update(JSON.stringify(state)).digest("hex");
const manual=tick=>{
  if(tick>=360)return {};
  const cycle=tick%90;
  return [{x:tick<60?1:0,z:0,guard:cycle>=60&&cycle<70,run:tick<30,
    act:cycle===0?"punch":cycle===6?"kick":cycle===24?"grapple":cycle===40?"action":cycle===78?"jump":null},{}];
};
const cases=fixtures.filter(row=>flags.has("--full")||(row.seed===17&&row.rules>=15&&row.rules<=20)).map(row=>({
  label:"authority-"+row.rules+"-"+row.seed,
  options:{rules:row.rules,seed:row.seed,ids:["chad","dale"],mode:"singles"},
  limit:540,input:manual,expected:historicalSnapshotExpected(`authority-${row.rules}-${row.seed}`,row.sha256)
}));
// Read the independent references from the same tests which assert them;
// absence or an ambiguous changed format is an error, not a silent skip.
const second=readFileSync(new URL("../tests/second-wind.test.js",import.meta.url),"utf8");
const pursuit=readFileSync(new URL("../tests/pursuit.test.js",import.meta.url),"utf8");
const oldTapes=[...second.matchAll(/\[(3831|9002),"(?:(dome|yard))","([a-f0-9]{64})"\]/g)];
const crossfire=[...pursuit.matchAll(/\["(standard|brawl)","([a-f0-9]{64})"\]/g)];
if(oldTapes.length!==2||new Set(oldTapes.map(m=>m[1])).size!==2||
   crossfire.length!==2||new Set(crossfire.map(m=>m[1])).size!==2)throw Error("Independent historical references could not be identified");
for(const [,seed,venue,expected] of oldTapes)cases.push({label:"second-wind-"+seed,options:{rules:25,seed:Number(seed),venue},limit:18000,expected:historicalSnapshotExpected(`second-wind-${seed}`,expected)});
for(const [,format,expected] of crossfire)cases.push({label:"crossfire-"+format,options:{rules:28,seed:98312,format,venue:"yard",difficulty:"hard"},limit:54000,expected:historicalSnapshotExpected(`crossfire-${format}`,expected)});
const candidates=[["live",live],...await Promise.all(snapshotRules.map(async rules=>[
  "archive-"+rules,await import("../src/legacy/rules"+rules+"/src/simulation.js")
]))];
function evaluate(module,scenario){
  try{
    const state=module.createMatch(structuredClone(scenario.options));
    for(let tick=0;tick<scenario.limit&&!state.result;tick++)module.step(state,scenario.input?.(tick));
    const digest=hash(state);
    return {digest,tick:state.tick,rules:state.version,match:state.version===scenario.options.rules&&digest===scenario.expected};
  }catch(error){return {match:false,error:String(error.message??error).slice(0,500)};}
}
const rows=cases.map(scenario=>{
  const observations=Object.fromEntries(candidates.map(([label,module])=>[label,evaluate(module,scenario)]));
  return {label:scenario.label,rules:scenario.options.rules,expected:scenario.expected,
    matchingArchives:snapshotRules.filter(rules=>observations["archive-"+rules].match),
    liveMatches:observations.live.match,observations};
});
const perRule=[...new Set(rows.map(row=>row.rules))].map(rules=>{
  const group=rows.filter(row=>row.rules===rules);
  return {rules,cases:group.length,liveMatches:group.every(row=>row.liveMatches),
    archivesMatchingEverySample:snapshotRules.filter(revision=>group.every(row=>row.matchingArchives.includes(revision)))};
});
const report={schema:1,mode:flags.has("--full")?"all-pinned-cases":"affected-cases",node:process.version,
  note:"Sample parity only; no fixture updates, dispatch selection or release authorization.",
  cases:rows.length,liveFailures:rows.filter(row=>!row.liveMatches).map(row=>row.label),perRule,rows};
console.log(JSON.stringify(report,null,2));
if(report.liveFailures.length)process.exitCode=1;
