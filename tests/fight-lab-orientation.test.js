import {test} from "node:test";
import assert from "node:assert/strict";
import {qualityCases} from "../tools/fight-lab-quality.mjs";
import {orientationCohorts,orientationInteraction,qualifyOrientation} from "../tools/fight-lab-orientation.mjs";

test("both fresh seed cohorts are disjoint from development and previous holdouts",()=>{
  const base=qualityCases(),fresh=orientationCohorts(base);
  const known=new Set([0,11783,94671].flatMap(n=>base.map(r=>r.seed+n)));
  assert.equal(new Set(fresh.flatMap(c=>c.original.map(r=>r.seed))).size,40);
  for(const c of fresh) {
    assert.equal(c.original.some(r=>known.has(r.seed)),false);
    assert.deepEqual(c.reversed,c.original.map(r=>({...r,ids:r.ids.toReversed()})));
  }
});

const fixture=({strategy="classic",...row},repeat=2)=>({...row,strategy,firstSeconds:1,quiet:8,distinct:10,
  changes:10,repeats:1,hits:[12,12],ledger:{repeatFamily:repeat,longest:3},issues:[],opening:["jab"],
  finish:"Pinfall",winner:row.ids[0]});
test("the orientation report surfaces opposite signs and rejects unmatched reseating",()=>{
  const [one]=qualityCases();
  const a=fixture({...one,rules:39}),b={...a,ledger:{...a.ledger,repeatFamily:1}};
  const c={...a,ids:a.ids.toReversed()},d={...c,ledger:{...c.ledger,repeatFamily:3}};
  const report=orientationInteraction([[a,b]],[[c,d]]);
  assert.equal(report.discordant,1);
  assert.equal(report.largest[0].seed,a.seed);
  assert.equal(report.largest[0].originalDelta<0,true);
  assert.equal(report.largest[0].reversedDelta>0,true);
  assert.throws(()=>orientationInteraction([[a,b]],[[{...c,seed:9},d]]),/not reciprocal/);
});

test("a regression in one direction keeps the candidate held despite apparent average improvement",()=>{
  const cases=qualityCases().slice(0,2),[c]=orientationCohorts(cases);
  const hold=new Set(c.reversed.map(r=>r.seed+"|"+r.ids.join("/")));
  const measure=o=>fixture(o,o.strategy==="classic"?3:hold.has(o.seed+"|"+o.ids.join("/"))?4:1);
  const r=qualifyOrientation(measure,39,cases);
  assert.equal(r.cohorts[0].gates.improvement,false);
  assert.equal(r.cohorts[1].gates.improvement,true);
  assert.equal(r.canPublish,false);
  assert.equal(r.passed,false);
});

test("the diagnostic refuses candidate names absent from the current offline simulator",()=>{
  assert.throws(()=>qualifyOrientation(fixture,39,qualityCases(),"cadence-tiebreak"),/existing offline/);
});
