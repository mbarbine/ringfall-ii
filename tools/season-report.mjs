// tools/season-report.mjs
// node tools/season-report.mjs season*.jsonl > summary.json
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {roster,venues} from "../src/league.js";

const rows=process.argv.slice(2).flatMap(path=>readFileSync(path,"utf8").trim().split("\n").map(line=>JSON.parse(line)));
const ids=roster.map(f=>f.id),groups=Object.groupBy(rows,r=>r.group);
const precise=n=>Number(n.toFixed(3));
function mix(bouts) {
  const result={n:bouts.length};
  for(const b of bouts)result[b.finish]=(result[b.finish]??0)+1;
  return result;
}
function split(bouts,attribute) {
  return Object.fromEntries(Object.entries(Object.groupBy(bouts,r=>r[attribute])).map(([key,values])=>[key,mix(values)]));
}
const report={};
for(const [key,n] of Object.entries({fixed25:360,fixed26:360,holdout:360,roster:2530})) {
  const bouts=groups[key].sort((a,b)=>a.seed-b.seed);
  assert.equal(bouts.length,n,key);
  const start=key==="roster"?240000:key==="holdout"?460000:5001;
  const fixtures=new Set(),exceptions=[];
  let ticks=0,same=0,links=0;
  for(const [i,b] of bouts.entries()){
    assert.equal(b.seed,start+i);
    assert.ok(b.ids.every(id=>ids.includes(id)) && b.ids[0]!==b.ids[1] && venues[b.venue]);
    fixtures.add([b.venue,...b.ids].join("/"));
    assert.ok(b.ticks>0 && b.finish);
    if(key==="fixed26"){
      const a=groups.fixed25[i];
      for(const field of ["ids","venue","difficulty"])assert.deepEqual(b[field],a[field]);
    }
    if(b.issues.length)exceptions.push({seed:b.seed,ids:b.ids,venue:b.venue,issues:b.issues});
    ticks+=b.ticks;
    same+=b.ledger.repeatFamily;
    links+=b.hits.reduce((s,h)=>s+Math.max(0,h-1),0);
  }
  if(key==="roster")assert.equal(fixtures.size,n);
  const longest=bouts.reduce((winner,b)=>winner.ledger.longest>=b.ledger.longest?winner:b);
  const quiet=bouts.reduce((winner,b)=>winner.quiet>=b.quiet?winner:b);
  report[key]={...mix(bouts),meanSeconds:precise(ticks/(60*n)),sameFamily:same,links,
    consecutivePercent:precise(same*100/links),longestRun:longest.ledger.longest,longestSeed:longest.seed,
    longestQuietSeconds:quiet.quiet,quietSeed:quiet.seed,
    openings:new Set(bouts.map(b=>JSON.stringify(b.opening))).size,
    lastMoves:new Set(bouts.map(b=>b.lastMove)).size,
    venue:split(bouts,"venue"),difficulty:split(bouts,"difficulty"),
    appearances:Object.fromEntries(ids.map(id=>[id,mix(bouts.filter(b=>b.ids.includes(id)))])),exceptions};
}
assert.equal(rows.length,3610);
console.log(JSON.stringify(report,null,2));
