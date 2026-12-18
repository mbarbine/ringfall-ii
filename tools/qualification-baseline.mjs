// Compare committed release surfaces without reading mutable working-tree files.
// This supplements runtime parity, asset licensing, and live release evidence.
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {pathToFileURL} from "node:url";
import {parseArgs} from "node:util";

const fullSha = /^[0-9a-f]{40}$/;
const currentReplayFiles = new Set([
  "src/simulation.js","src/preserved.js","src/recorder.js","src/replay-controls.js",
  "src/film-room.js","src/turning-point.js","tests/historical-authority-parity.test.js",
  "tools/check-legacy.mjs","tools/verify-archive.mjs"
]);
const categories = ["frozenReplay","replayRuntime","runtimeModules","publicAssets","releaseInputs"];
function category(path) {
  if (path==="heritage" || path.startsWith("src/legacy/") || path.startsWith("preservation/") ||
      /^docs\/evidence\/[^/]+-replay\.sha256$/.test(path)) return "frozenReplay";
  if (currentReplayFiles.has(path)) return "replayRuntime";
  if (path.startsWith("src/") || path.startsWith("edge/")) return "runtimeModules";
  if (path.startsWith("public/") && path!=="public/_headers") return "publicAssets";
  if (["index.html","exhibition.html","public/_headers","package.json","package-lock.json","wrangler.jsonc",
      "vite.config.js","cloudflare-deploy.sh"].includes(path) ||
      path.startsWith(".github/workflows/") || path.startsWith("tools/release-")) return "releaseInputs";
  return null;
}
function invoke(cwd,args) {
  return execFileSync("git",["--no-replace-objects","-C",cwd,...args],{
    maxBuffer:32*1024*1024,env:{...process.env,LC_ALL:"C"},stdio:["ignore","pipe","pipe"]
  });
}
const decode = bytes => new TextDecoder("utf8",{fatal:true,ignoreBOM:true}).decode(bytes);
const digest = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const byPath = (a,b) => a.path<b.path?-1:a.path>b.path?1:0;

export function collectQualificationBaseline(cwd,revision) {
  if (!fullSha.test(revision??"")) throw Error("Expected a full lowercase Git commit SHA");
  if (decode(invoke(cwd,["cat-file","-t",revision])).trim()!=="commit")
    throw Error("Qualification revision must identify a commit");
  const tree = decode(invoke(cwd,["rev-parse",revision+"^{tree}"])).trim();
  const entries = [];
  const rows = decode(invoke(cwd,["ls-tree","--full-tree","-r","-l","-z",revision])).split("\0");
  if (rows.pop()!=="") throw Error("Truncated Git tree inventory");
  for (const row of rows) {
    const parsed=/^([0-7]{6}) (blob|commit) ([0-9a-f]{40}) +(-|\d+)\t([\s\S]+)$/.exec(row);
    if (!parsed) throw Error("Unexpected Git tree record");
    const [,mode,type,objectId,size,path]=parsed, group=category(path);
    if (!group) continue;
    const bytes=size==="-"?null:Number(size);
    if (bytes!==null && !Number.isSafeInteger(bytes)) throw Error("Invalid object size for "+path);
    entries.push({path,group,mode,type,objectId,bytes});
  }
  entries.sort(byPath);
  const groups=Object.fromEntries(categories.map(group=>{
    const members=entries.filter(file=>file.group===group);
    return [group,{count:members.length,blobBytes:members.reduce((total,file)=>total+(file.bytes??0),0),
      digest:digest(members)}];
  }));
  return {revision,tree,digest:digest(entries),groups,entries};
}

export function qualifySourceRange(cwd,baseline,candidate) {
  const before=collectQualificationBaseline(cwd,baseline), after=collectQualificationBaseline(cwd,candidate);
  let descendsFromBaseline=true;
  try { invoke(cwd,["merge-base","--is-ancestor",baseline,candidate]); }
  catch (error) {
    if (error.status!==1) throw error;
    descendsFromBaseline=false;
  }
  const left=new Map(before.entries.map(row=>[row.path,row])),right=new Map(after.entries.map(row=>[row.path,row]));
  const changes=[];
  for (const path of [...new Set([...left.keys(),...right.keys()])].sort()) {
    const a=left.get(path), b=right.get(path);
    if (a && b && a.objectId===b.objectId && a.mode===b.mode) continue;
    changes.push({path,group:(a??b).group,status:!a?"added":!b?"removed":"modified",
      before:a?{objectId:a.objectId,mode:a.mode}:null,after:b?{objectId:b.objectId,mode:b.mode}:null});
  }
  const frozenDrift=changes.filter(entry=>entry.group==="frozenReplay" && entry.status!=="added");
  const guards={nonemptyFrozenBaseline:before.groups.frozenReplay.count>0,descendsFromBaseline,
    existingFrozenReplayObjectsUnchanged:frozenDrift.length===0};
  const summary=({entries,...identity})=>identity;
  return {schema:1,scope:"committed-source-inventory-only",baseline:summary(before),candidate:summary(after),
    guards,passesSourceGuard:Object.values(guards).every(Boolean),frozenDrift,changes};
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    const {values}=parseArgs({options:{baseline:{type:"string"},candidate:{type:"string"},guard:{type:"boolean"}}});
    const report=qualifySourceRange(process.cwd(),values.baseline,values.candidate);
    console.log(JSON.stringify(report,null,2));
    if (values.guard && !report.passesSourceGuard) process.exitCode=1;
  } catch (error) {
    console.error(error.message);
    process.exitCode=2;
  }
}
