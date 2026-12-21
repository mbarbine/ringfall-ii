// Offline evidence accounting. This does not invent benchmarks, grant release
// approval, or make deployments. Receipts are tied to an already-built SHA.
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {parseArgs} from "node:util";

const sha=/^[0-9a-f]{40}$/;
const gateId=/^P(?:[0-9]|1[0-9]|20)\.[a-z][a-z0-9-]+$/;
const validKinds=new Set(["automated","review","device","production","playtest"]);
const timestamp=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
const object=x=>x&&typeof x==="object"&&!Array.isArray(x);
const source=x=>typeof x==="string"&&(
  /^https:\/\/[a-z0-9.-]+(?::\d+)?(?:[/?#][^\s]*)?$/i.test(x) ||
  (/^[\w./-]+$/.test(x)&&!x.startsWith("/")&&!x.split("/").some(p=>!p||p==="."||p===".."))
);

function evaluateRange(matrix,revision,receipt,minPhase,maxPhase) {
  if(!sha.test(revision??""))throw Error("Supply the full lowercase candidate commit SHA");
  if(!object(matrix)||matrix.schema!==1||!Array.isArray(matrix.gates)||!matrix.gates.length)
    throw Error("Invalid or empty charter gate matrix");
  const ids=new Map(),phases=new Set();
  for(const g of matrix.gates){
    if(!object(g)||!gateId.test(g.id)||!Number.isInteger(g.phase)||g.phase<minPhase||g.phase>maxPhase||
       !g.id.startsWith("P"+g.phase+".")||ids.has(g.id)||typeof g.criterion!=="string"||!g.criterion.trim()||
       !Array.isArray(g.requires)||!g.requires.length||new Set(g.requires).size!==g.requires.length||
       g.requires.some(kind=>!validKinds.has(kind)))throw Error("Invalid or duplicate gate: "+g?.id);
    ids.set(g.id,g);phases.add(g.phase);
  }
  if(phases.size!==maxPhase-minPhase+1)throw Error("Every phase from "+minPhase+" to "+maxPhase+" needs a gate");
  if(receipt===undefined)receipt={schema:1,revision,evidence:[]};
  if(!object(receipt)||receipt.schema!==1||receipt.revision!==revision||!Array.isArray(receipt.evidence))
    throw Error("Invalid receipt or candidate revision mismatch");
  const matched=new Map();
  for(const e of receipt.evidence){
    if(!object(e)||!ids.get(e.gate)?.requires.includes(e.kind)||!["pass","fail"].includes(e.outcome)||
       !source(e.reference)||typeof e.observedAt!=="string"||!timestamp.test(e.observedAt)||
       !Number.isFinite(Date.parse(e.observedAt))||typeof e.summary!=="string"||!e.summary.trim())
      throw Error("Invalid or out-of-scope evidence: "+e?.gate);
    const key=e.gate+":"+e.kind;
    if(matched.has(key))throw Error("Duplicate evidence: "+key);
    matched.set(key,e);
  }
  const gates=matrix.gates.map(g=>{
    const missing=g.requires.filter(kind=>!matched.has(g.id+":"+kind));
    const failed=g.requires.filter(kind=>matched.get(g.id+":"+kind)?.outcome==="fail");
    return {id:g.id,phase:g.phase,criterion:g.criterion,missing,failed,
      status:failed.length?"fail":missing.length?"missing":"pass"};
  });
  return {schema:1,revision,total:gates.length,passed:gates.filter(g=>g.status==="pass").length,
    ready:gates.every(g=>g.status==="pass"),gates};
}

// Separate range validation preserves the original charter API and CLI default.
export function evaluateUnleashed(matrix,revision,receipt){
 return evaluateRange(matrix,revision,receipt,0,10);
}
export function evaluateProgram(charter,extension,revision,receipt){
 evaluateRange(charter,revision,undefined,0,10);
 evaluateRange(extension,revision,undefined,11,20);
 return evaluateRange({schema:1,gates:[...charter.gates,...extension.gates]},revision,receipt,0,20);
}

const json=path=>JSON.parse(readFileSync(path,"utf8"));
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const {values}=parseArgs({options:{revision:{type:"string"},receipt:{type:"string"},scope:{type:"string",default:"charter"},json:{type:"boolean"}}});
    const matrix=json(new URL("../docs/evidence/unleashed-gates.json",import.meta.url));
    if(!["charter","program"].includes(values.scope))throw Error("Scope must be charter or program");
    const receipt=values.receipt===undefined?undefined:json(values.receipt);
    const result=values.scope==="program"
      ?evaluateProgram(matrix,json(new URL("../docs/evidence/unleashed-program-gates.json",import.meta.url)),values.revision,receipt)
      :evaluateUnleashed(matrix,values.revision,receipt);
    if(values.json)console.log(JSON.stringify(result,null,2));
    else{
      console.log((result.ready?"GO":"HOLD")+" · "+result.passed+"/"+result.total+" gates have passing evidence · "+result.revision);
      for(const gate of result.gates)if(gate.status!=="pass")
        console.log(gate.id+" "+gate.status+(gate.failed.length?" [failed "+gate.failed.join(", ")+"]":"")+
          (gate.missing.length?" [missing "+gate.missing.join(", ")+"]":"")+" · "+gate.criterion);
    }
    if(!result.ready)process.exitCode=1;
  }catch(error){
    console.error(error.message);
    process.exitCode=2;
  }
}
