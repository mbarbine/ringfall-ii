// tests/historical-snapshot-expectation.test.js
// Keep platform-specific reference selection exact, bounded and independent of outcomes.
import test from "node:test";
import assert from "node:assert/strict";
import profile from "./fixtures/historical-snapshot-linux-x64.json" with {type:"json"};
import {createHistoricalSnapshotResolver,historicalSnapshotExpected} from "./helpers/historical-snapshot-expectation.js";

const linux={platform:"linux",arch:"x64"};
const otherPlatforms=[
  {platform:"darwin",arch:"arm64"},
  {platform:"darwin",arch:"x64"},
  {platform:"linux",arch:"arm64"},
  {platform:"win32",arch:"x64"},
  {platform:"freebsd",arch:"x64"},
];

test("exactly the eight evidenced cases select the Linux x64 references",()=>{
  assert.deepEqual(profile.overrides.map(row=>row.caseId),[
    "authority-15-17","authority-16-17","authority-17-17","authority-18-17",
    "authority-19-17","authority-20-17","second-wind-9002","crossfire-standard",
  ]);
  for(const row of profile.overrides){
    assert.notEqual(row.primarySha256,row.expectedSha256);
    assert.equal(historicalSnapshotExpected(row.caseId,row.primarySha256,linux),row.expectedSha256);
  }
});

test("Mac and every unrecognized platform retain each strict primary reference",()=>{
  for(const runtime of otherPlatforms)for(const row of profile.overrides)
    assert.equal(historicalSnapshotExpected(row.caseId,row.primarySha256,runtime),row.primarySha256);
});

test("unlisted cases preserve the supplied primary pin on all platforms",()=>{
  const primary="a".repeat(64);
  for(const id of ["authority-15-77","authority-14-17","authority-21-17","second-wind-3831","crossfire-brawl","unlisted"])
    for(const runtime of [linux,...otherPlatforms])
      assert.equal(historicalSnapshotExpected(id,primary,runtime),primary);
});

test("a selected reference still rejects incorrect and other-platform outcomes",()=>{
  for(const row of profile.overrides){
    const expected=historicalSnapshotExpected(row.caseId,row.primarySha256,linux);
    assert.equal(row.expectedSha256,expected);
    assert.throws(()=>assert.equal(row.primarySha256,expected),assert.AssertionError);
    assert.throws(()=>assert.equal("0".repeat(64),expected),assert.AssertionError);
    const macExpected=historicalSnapshotExpected(row.caseId,row.primarySha256,otherPlatforms[0]);
    assert.throws(()=>assert.equal(row.expectedSha256,macExpected),assert.AssertionError);
  }
});

test("incomplete, duplicated or malformed profile metadata fails instead of falling back",()=>{
  const changes=[
    data=>{data.schema=2;},
    data=>{data.profile.arch="arm64";},
    data=>{delete data.primaryEvidence;},
    data=>{delete data.verification;},
    data=>{delete data.verification.referenceRevision;},
    data=>{data.verification.environment.node="unknown";},
    data=>{data.verification.cases=9;},
    data=>{data.overrides.pop();},
    data=>{data.overrides[7]=structuredClone(data.overrides[0]);},
    data=>{data.overrides[0].caseId="authority-21-17";},
    data=>{delete data.overrides[0].expectedSha256;},
    data=>{data.overrides[0].expectedSha256="A".repeat(64);},
    data=>{data.overrides[0].expectedSha256=data.overrides[0].primarySha256;},
    data=>{data.overrides[0].sourceRevision="0".repeat(40);},
    data=>{data.overrides[0].sourcePath="tests/unrelated.test.js";},
  ];
  assert.throws(()=>createHistoricalSnapshotResolver(null),/Invalid historical snapshot profile/);
  for(const change of changes){
    const data=structuredClone(profile);change(data);
    assert.throws(()=>createHistoricalSnapshotResolver(data),/Invalid historical snapshot profile/);
  }
});

test("known primary pin drift is rejected on Linux and other platforms",()=>{
  for(const runtime of [linux,...otherPlatforms]){
    assert.throws(()=>historicalSnapshotExpected("authority-15-17","0".repeat(64),runtime),/primary pin changed/);
    assert.throws(()=>historicalSnapshotExpected("unlisted","not-a-digest",runtime),/invalid primary expectation/);
  }
});

test("digest, revision and version fields reject array and nonstring coercion",()=>{
  const fields=[
    ["primaryEvidence","revision"],["primaryEvidence","node"],
    ["verification","revision"],["verification","referenceRevision"],
    ["verification","fixtureRevision"],["verification","environment","node"],
    ["overrides",0,"primarySha256"],["overrides",0,"expectedSha256"],
    ["overrides",0,"sourceRevision"],
  ];
  const malformed=[value=>[value],value=>new String(value),()=>42,()=>true,()=>null,()=>({})];
  for(const path of fields)for(const wrap of malformed){
    const data=structuredClone(profile),parent=path.slice(0,-1).reduce((object,key)=>object[key],data),key=path.at(-1);
    parent[key]=wrap(parent[key]);
    assert.throws(()=>createHistoricalSnapshotResolver(data),/Invalid historical snapshot profile/,path.join("."));
  }
  for(const wrap of malformed)for(const runtime of [linux,...otherPlatforms]){
    const primary=wrap(profile.overrides[0].primarySha256);
    for(const id of ["authority-15-17","unlisted"])
      assert.throws(()=>historicalSnapshotExpected(id,primary,runtime),/invalid primary expectation/);
  }
});

test("resolved pins cannot be changed by later mutation of input metadata",()=>{
  const data=structuredClone(profile),resolve=createHistoricalSnapshotResolver(data);
  const row=profile.overrides[0];
  data.overrides[0].expectedSha256="0".repeat(64);
  data.profile.platform="darwin";
  assert.equal(resolve(row.caseId,row.primarySha256,linux),row.expectedSha256);
});
