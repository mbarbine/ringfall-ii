// tests/helpers/historical-snapshot-expectation.js
// Select a single evidenced pin without rounding state or accepting alternate results.
import profile from "../fixtures/historical-snapshot-linux-x64.json" with {type:"json"};

const digest=/^[a-f0-9]{64}$/,revision=/^[a-f0-9]{40}$/;
const matches=(pattern,value)=>typeof value==="string" && pattern.test(value);
const sources=new Map([
  ...[15,16,17,18,19,20].map(rules=>[`authority-${rules}-17`,"tests/fixtures/rules24-authority-baseline.json"]),
  ["second-wind-9002","tests/second-wind.test.js"],
  ["crossfire-standard","tests/pursuit.test.js"],
]);
const fail=detail=>{throw Error("Invalid historical snapshot profile: "+detail);};

export function createHistoricalSnapshotResolver(data){
  if(data?.schema!==1 || data.profile?.platform!=="linux" || data.profile?.arch!=="x64")fail("expected Linux x64 schema 1");
  const primary=data.primaryEvidence,proof=data.verification;
  if(!matches(revision,primary?.revision) || primary?.path!=="docs/evidence/responsive-controls.md" ||
    primary?.platform!=="darwin" || primary?.arch!=="arm64" || !matches(/^\d+\.\d+\.\d+$/,primary?.node))fail("primary provenance");
  if(!matches(revision,proof?.revision) || !matches(revision,proof?.referenceRevision) ||
    !matches(revision,proof?.fixtureRevision) || proof?.cases!==sources.size ||
    !Number.isInteger(proof?.setupAndTickComparisons) || proof.setupAndTickComparisons<proof.cases ||
    proof?.environment?.platform!=="linux" || proof?.environment?.arch!=="x64" ||
    !matches(/^v\d+\.\d+\.\d+$/,proof?.environment?.node) ||
    typeof proof?.environment?.v8!=="string" || !proof.environment.v8 ||
    typeof proof?.method!=="string" || !proof.method || typeof proof?.scope!=="string" || !proof.scope)fail("verification provenance");
  if(!Array.isArray(data.overrides) || data.overrides.length!==sources.size)fail("expected eight overrides");
  const entries=new Map();
  for(const row of data.overrides){
    if(!row || !sources.has(row.caseId) || entries.has(row.caseId))fail("unknown or duplicate case");
    if(!matches(digest,row.primarySha256) || !matches(digest,row.expectedSha256) ||
      row.primarySha256===row.expectedSha256 || row.sourceRevision!==proof.fixtureRevision ||
      row.sourcePath!==sources.get(row.caseId))fail("pin provenance for "+row.caseId);
    entries.set(row.caseId,{primary:row.primarySha256,expected:row.expectedSha256});
  }
  for(const id of sources.keys())if(!entries.has(id))fail("missing case "+id);
  return (caseId,primaryExpected,runtime=process)=>{
    if(!matches(digest,primaryExpected))fail("invalid primary expectation for "+caseId);
    const row=entries.get(caseId);
    if(row && primaryExpected!==row.primary)fail("primary pin changed for "+caseId);
    return row && runtime.platform==="linux" && runtime.arch==="x64" ? row.expected : primaryExpected;
  };
}

export const historicalSnapshotExpected=createHistoricalSnapshotResolver(profile);
