// tools/unleashed-inventory.mjs
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {moves,moveAt,roster,venues,currentRules} from "../src/league.js";
import base from "../src/data/catalog.json" with {type:"json"};
const git=(...args)=>execFileSync("git",args,{encoding:"utf8",maxBuffer:32*1024*1024}).trim();
const files=git("ls-files","-z").split("\0").filter(Boolean);
const matrix=JSON.parse(readFileSync(new URL("../docs/evidence/unleashed-gates.json",import.meta.url),"utf8"));
const categories={},animationKeys={},invalid=[];
const rows=Object.keys(moves).sort().map(id=>{
 const m=moveAt(id,currentRules);
 categories[m.category]=(categories[m.category]??0)+1;
 animationKeys[m.animationKey]=(animationKeys[m.animationKey]??0)+1;
 if(m.id!==id||![m.minimumRange,m.maximumRange,m.anticipationDuration,m.activeDuration,m.recoveryDuration,m.staminaCost].every(v=>Number.isFinite(v)&&v>=0)||m.maximumRange<m.minimumRange)invalid.push(id);
 return {id,category:m.category,animationKey:m.animationKey,base:Object.hasOwn(base.moves,id),range:[m.minimumRange,m.maximumRange],timing:[m.anticipationDuration,m.activeDuration,m.recoveryDuration]};
});
const media=files.filter(p=>/^(public\/|assets\/)/.test(p)&&/\.(glb|gltf|png|jpg|jpeg|webp|ktx2|ogg|wav|mp3)$/i.test(p));
const archive=files.filter(p=>p.startsWith("src/legacy/"));
const dirty=git("status","--porcelain");
const report={schema:1,revision:git("rev-parse","HEAD"),dirty:!!dirty,rules:currentRules,roster:roster.map(f=>f.id),venues:Object.keys(venues),baseMoveCount:Object.keys(base.moves).length,runtimeMoveCount:rows.length,categories,animationKeys,invalid,rows,
 trackedRuntimeModules:files.filter(p=>p.startsWith("src/")&&!p.startsWith("src/legacy/")&&p.endsWith(".js")).length,
 archivedFiles:archive.length,mediaFiles:media.length,mediaPaths:media,acceptanceGroups:matrix.gates.length,
 caveat:"Source inventory only. No distinct-move approval, clip approval, art rights, device or release certification."};
report.inventoryHash=createHash("sha256").update(JSON.stringify(rows)).digest("hex");
console.log(JSON.stringify(report,null,2));
if(invalid.length||dirty)process.exitCode=1;
