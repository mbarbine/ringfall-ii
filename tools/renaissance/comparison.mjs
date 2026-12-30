// An external, offline observer for the stock WebGL Arena on two revisions.
// No server, build directory, private capture inputs, clock override or renderer patch.
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readFileSync,realpathSync,statSync} from "node:fs";
import {basename,dirname,extname,join,resolve,sep} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {isDeepStrictEqual,parseArgs} from "node:util";
import {fresh,hash,json,limited,privateJob,save} from "../dockyard/workspace.mjs";
import {angles,phases,move} from "./comparison-action.mjs";

export const baseline="884073e25a53d8befb68b9af8e20600486beaa93";
const origin="http://127.0.0.1:4187";
const html='<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><style>body{margin:0}canvas{display:block;width:1280px;height:800px}</style><canvas></canvas><script type="module" src="/comparison.mjs"></script>';
const versions={three:"0.188.0",esbuild:"0.28.2","@playwright/test":"1.66.1"};
const media={".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".webp":"image/webp",
  ".avif":"image/avif",".glb":"model/gltf-binary"};
const baseDir=dirname(fileURLToPath(import.meta.url));
const digest=/^[a-f0-9]{64}$/;
const check=(ok,reason)=>{if(!ok)throw Error(reason);};
const manifest=entries=>hash(json([...entries].sort(([a],[b])=>a<b?-1:a>b?1:0)));
const now=()=>new Date().toISOString();
const sourceFiles=["comparison.mjs","comparison-action.mjs","comparison-page.mjs"];

export function comparisonOptions(args){
  const {values:v}=parseArgs({args,options:{
    baseline:{type:"string"},root:{type:"string",default:"."},revision:{type:"string"},out:{type:"string"}
  }});
  check(v.baseline&&v.root&&v.out&&/^[a-f0-9]{40}$/.test(v.revision)&&v.revision!==baseline&&
    resolve(v.baseline)!==resolve(v.root),"Use --baseline CLEAN_ORIGINAL --root CLEAN_CANDIDATE --revision FULL_CANDIDATE_SHA --out NEW_PRIVATE_DIRECTORY.");
  return {baseline:resolve(v.baseline),root:resolve(v.root),revision:v.revision,out:resolve(v.out)};
}

function localFile(path,max=64*1024*1024){
  check(realpathSync(path)===path,"Refusing an indirect source path.");
  const stat=statSync(path);
  check(stat.isFile()&&stat.size>0&&stat.size<=max,"Unexpected input size or file type.");
  const bytes=readFileSync(path);
  check(bytes.length===stat.size,"Source changed while reading.");
  return bytes;
}
function checkout(path,revision){
  const root=realpathSync(path);
  const git=(...args)=>execFileSync("git",["--no-optional-locks",...args],
    {cwd:root,encoding:"utf8",maxBuffer:32*1024*1024});
  function clean(){
    check(git("rev-parse","--show-toplevel").trim()===root&&git("rev-parse","HEAD").trim()===revision,
      "Checkout root or requested revision does not match.");
    check(!git("status","--porcelain","--untracked-files=all").trim(),"A clean checkout is required.");
  }
  clean();
  // Bind actual bytes to HEAD, even if Git's index has assume-unchanged bits.
  const blobs=new Map(),used=new Map();
  for(const row of git("ls-tree","-rz",revision,"--","src","public","package.json","package-lock.json",
    "tools/renaissance","tools/dockyard/workspace.mjs").split("\0")){
    const parts=/^100(?:644|755) blob ([0-9a-f]{40})\t(.+)$/.exec(row);
    if(parts)blobs.set(parts[2],parts[1]);
  }
  function read(name){
    check(blobs.has(name),"Missing tracked comparison input.");
    const bytes=localFile(join(root,name));
    const sha=createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
    check(sha===blobs.get(name),"A comparison input differs from its Git object.");
    used.set(name,hash(bytes));
    return bytes;
  }
  const pkg=JSON.parse(read("package.json")),lock=JSON.parse(read("package-lock.json"));
  check(pkg.dependencies.three===versions.three&&pkg.devDependencies["@playwright/test"]===versions["@playwright/test"]&&
    Object.entries(versions).every(([name,version])=>lock.packages["node_modules/"+name]?.version===version),
    "Requalify comparison dependencies for these revisions.");
  return {root,read,verify(){
    clean();
    for(const name of used.keys())read(name);
    return {inputSha256:manifest(used),inputs:used.size};
  }};
}

function harnessIdentity(candidate){
  const files=new Map([["document",hash(html)]]);
  for(const name of [...sourceFiles.map(file=>"renaissance/"+file),"dockyard/workspace.mjs"]){
    const local=localFile(join(baseDir,"..",name)),tracked=candidate.read("tools/"+name);
    check(local.equals(tracked),"Run the matching candidate's comparison tools.");
    files.set(basename(name),hash(local));
  }
  return manifest(files);
}
function dependencies(){
  const three=realpathSync(dirname(dirname(fileURLToPath(import.meta.resolve("three")))));
  const playwright=realpathSync(dirname(fileURLToPath(import.meta.resolve("@playwright/test"))));
  for(const [name,root] of [["three",three],["@playwright/test",playwright]]){
    const pkg=JSON.parse(localFile(join(root,"package.json")));
    check(pkg.name===name&&pkg.version===versions[name],"Install the locked comparison dependencies.");
  }
  return three;
}

async function bundle(source,candidate,three){
  const {build,version}=await import("esbuild");
  check(version===versions.esbuild,"Use the locked esbuild version.");
  const helpers=join(candidate.root,"tools","renaissance"),src=join(source.root,"src");
  const vendor=new Map(),modules=new Set();
  const result=await build({
    absWorkingDir:source.root,entryPoints:[join(helpers,"comparison-page.mjs")],write:false,bundle:true,
    platform:"browser",format:"esm",target:"chrome130",logLevel:"silent",legalComments:"none",
    plugins:[{name:"matched-inputs",setup(builder){
      builder.onResolve({filter:/^\.\.\/\.\.\/src\//},args=>{
        if(dirname(args.importer)===helpers)return {path:resolve(source.root,"tools/renaissance",args.path)};
      });
      // Both roots use the same installed Three.js files. Neither needs a build.
      builder.onResolve({filter:/^three(\/|$)/},({path})=>{
        if(path==="three")return {path:join(three,"build","three.module.js")};
        check(path.startsWith("three/addons/"),"Unexpected renderer dependency.");
        return {path:join(three,"examples/jsm",path.slice("three/addons/".length))};
      });
      builder.onLoad({filter:/.*/},({path})=>{
        let contents;
        if(path.startsWith(src+sep)){
          const name=path.slice(source.root.length+1);
          modules.add(name);
          contents=source.read(name);
        }else if(dirname(path)===helpers&&["comparison-action.mjs","comparison-page.mjs"].includes(basename(path))){
          contents=candidate.read("tools/renaissance/"+basename(path));
        }else{
          check(path.startsWith(three+sep),"External source outside the selected tree.");
          contents=localFile(path);
          vendor.set(path.slice(three.length+1),hash(contents));
        }
        return {contents,loader:extname(path)===".json"?"json":"js",resolveDir:dirname(path)};
      });
    }}]
  });
  check(result.outputFiles.length===1&&["arena","simulation","actors","cinema","scenery","replay-tape"].every(k=>modules.has("src/"+k+".js")),
    "Missing production module or unexpected split bundle.");
  const bytes=result.outputFiles[0].contents;
  return {bytes,identity:{bundleSha256:hash(bytes),threeSha256:manifest(vendor),modules:modules.size}};
}

export function assetPath(url){
  const relative=url.slice(origin.length+1);
  check(url.startsWith(origin+"/")&&/^(?:archive|characters|kit|optimized|portraits|venue)\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(relative)&&
    Object.hasOwn(media,extname(relative)),"Unexpected request outside the offline arena assets.");
  return "public/"+relative;
}

export function pngBytes(value){
  const prefix="data:image/png;base64,";
  check(typeof value==="string"&&value.startsWith(prefix)&&value.length<16*1024*1024,"Invalid PNG capture.");
  const body=value.slice(prefix.length),bytes=Buffer.from(body,"base64");
  check(bytes.length>1024&&bytes.toString("base64")===body&&bytes.subarray(0,16).toString("hex")==="89504e470d0a1a0a0000000d49484452"&&
    bytes.readUInt32BE(16)===1600&&bytes.readUInt32BE(20)===1000&&
    bytes.subarray(-12).toString("hex")==="0000000049454e44ae426082","Unexpected or truncated PNG drawing buffer.");
  return bytes;
}

const filename=(role,angle,phase)=>[role,angle==="Hard cam"?"hard-cam":"ringside",phase].join("-")+".png";
export function pairFrames(original,updated){
  const count=angles.length*phases.length;
  check(original.length===count&&updated.length===count,"Missing phase or view.");
  for(const [role,frames] of [["baseline",original],["candidate",updated]]){
    for(const [i,row] of frames.entries()){
      const angle=angles[Math.floor(i/phases.length)],phase=phases[i%phases.length];
      check(row.angle===angle&&row.phase===phase&&row.path===filename(role,angle,phase)&&
        Number.isInteger(row.tick)&&row.tick<=420&&(phase==="opening"?row.tick===0:row.tick>frames[i-1].tick)&&
        ["sha256","authoritySha256","poseSha256","cameraSha256","lightingSha256"].every(k=>digest.test(row[k])),
        "Invalid frame identity or sequence.");
      const other=frames[i%phases.length];
      check(other.tick===row.tick&&other.authoritySha256===row.authoritySha256,"Changing camera changed authority.");
    }
    const impact=phases.indexOf("landing");
    check(frames[impact].cameraSha256!==frames[impact+phases.length].cameraSha256,"Missing independent ringside camera.");
  }
  return original.map((a,i)=>{
    const b=updated[i],{phase,tick,angle}=a;
    check(b.tick===tick,"Phase tick differs between revisions.");
    return {phase,tick,angle,baseline:a,candidate:b,sameAuthority:a.authoritySha256===b.authoritySha256,
      samePose:a.poseSha256===b.poseSha256,sameCamera:a.cameraSha256===b.cameraSha256,
      sameLighting:a.lightingSha256===b.lightingSha256,byteIdentical:a.sha256===b.sha256};
  });
}
export const controlsMatch=rows=>rows.length===angles.length*phases.length&&
  rows.every(row=>row.sameAuthority&&row.samePose&&row.sameCamera&&row.sameLighting);

async function bounded(task,ms){
  let timer;
  try{
    return await Promise.race([task,new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Error("Comparison page timed out.")),ms);
    })]);
  }finally{clearTimeout(timer);}
}

async function capture(browser,source,built,role,view,job){
  const context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1,
    serviceWorkers:"block",reducedMotion:"no-preference"});
  const assets=new Map(),problems=new Set();
  try{
    await context.route("**/*",async route=>{
      try{
        const request=route.request(),url=request.url();
        check(request.method()==="GET","Unexpected browser write.");
        if(url===origin+"/")return await route.fulfill({contentType:"text/html; charset=utf-8",body:html});
        if(url===origin+"/comparison.mjs")
          return await route.fulfill({contentType:"text/javascript",body:Buffer.from(built.bytes)});
        const path=assetPath(url),body=source.read(path);
        assets.set(path,hash(body));
        await route.fulfill({contentType:media[extname(path)],body});
      }catch{
        problems.add("request");
        await route.abort().catch(()=>{});
      }
    });
    const page=await context.newPage();
    page.on("pageerror",()=>problems.add("exception"));
    page.on("console",m=>{if(m.type()==="error")problems.add("browser error");});
    page.on("crash",()=>problems.add("page crash"));
    await page.goto(origin+"/",{waitUntil:"domcontentloaded"});
    const observed=await bounded(page.evaluate(input=>window.prepareComparison(input),
      {view,tape:job.take?.commands}),120_000);
    check(observed.three==="188"&&observed.options.rules===39&&observed.options.venue==="dome"&&
      observed.options.seed===17&&isDeepStrictEqual(observed.options.ids,["chad","dale"])&&
      observed.through===observed.commands.length&&observed.through<=420&&digest.test(observed.authoritySha256)&&
      isDeepStrictEqual(observed.plan.map(row=>row.phase),phases),"Invalid action, dependency or clock.");
    if(!job.take){
      check(role==="baseline"&&view===angles[0],"Capture the baseline first.");
      job.take=observed;
      const {commands,options,authoritySha256,through,renderer,antialias}=observed;
      const data=json({options,commands});
      await save(join(job.out,"commands.json"),data);
      job.report.tape={path:"commands.json",sha256:hash(data),through,authoritySha256};
      job.report.renderer=renderer;
      job.report.antialias=antialias;
    }else check(isDeepStrictEqual(observed,job.take),"Command, authority, frame plan or WebGL device drift.");
    const frames=[];
    for(const mark of observed.plan){
      const shot=await bounded(page.evaluate(()=>window.nextComparison()),300_000);
      check(!problems.size,"Browser failed during "+role+" capture.");
      const {angle,phase,tick,pose,lighting,camera,authoritySha256,modes,events}=shot;
      check(angle===view&&mark.tick===tick&&phase===mark.phase&&pose.length===2&&
        lighting.lights.length>=3&&camera.world.length===16&&camera.projection.length===16,
        "Mismatched capture controls.");
      const bytes=pngBytes(shot.png),path=filename(role,angle,phase);
      const measured=value=>hash(JSON.stringify(value,(_key,item)=>{
        check(typeof item!=="number"||Number.isFinite(item),"Non-finite control.");
        return item;
      })+"\n");
      const row={phase,tick,angle,path,sha256:hash(bytes),bytes:bytes.length,authoritySha256,
        poseSha256:measured(pose),lightingSha256:measured(lighting),cameraSha256:measured(camera),modes,events};
      await save(join(job.out,path),bytes);
      frames.push(row);
      job.controls.push({role,angle,phase,tick,pose,camera,lighting});
    }
    check(!problems.size&&assets.size>0&&["chad","dale"].every(id=>assets.has("public/portraits/"+id+".png")),
      "Missing original media or browser error.");
    const assetsSha256=manifest(assets);
    if(!job.report.assetsSha256)job.report.assetsSha256=assetsSha256;
    check(assetsSha256===job.report.assetsSha256,"Media changed between views or revisions.");
    job.report.passes.push({role,view,frames:frames.length,assets:assets.size,assetsSha256,authoritySha256:observed.authoritySha256});
    return frames;
  }finally{await context.close();}
}

export async function compareArenas(options){
  const sources={baseline:checkout(options.baseline,baseline),candidate:checkout(options.root,options.revision)};
  check(sources.baseline.root!==sources.candidate.root&&options.revision!==baseline,"Use two separate revisions.");
  const three=dependencies(),harnessSha256=harnessIdentity(sources.candidate);
  const out=await fresh(options.out);
  const software=process.env.FRWF_SWIFTSHADER==="1";
  const report={schema:1,kind:"renaissance-comparison",baseline,revision:options.revision,fixture:move,authorityHz:60,
    rules:39,profile:"cinema",backend:"WebGL2",viewport:[1280,800],drawingBuffer:[1600,1000],deviceScaleFactor:1,
    harnessSha256,versions,requestedSoftware:software,startedAt:now(),sources:{},passes:[],frames:[],complete:false};
  const job={report,out,controls:[]};
  let browser,stage="browser",failure;
  try{
    const {chromium}=await import("@playwright/test");
    const metal=process.platform==="darwin"&&process.arch==="arm64";
    const args=software?["--use-angle=swiftshader","--enable-unsafe-swiftshader"]:metal?["--enable-gpu","--use-angle=metal"]:["--enable-gpu"];
    browser=await chromium.launch({args,executablePath:process.env.FRWF_CHROMIUM||undefined,timeout:30_000});
    report.browser="Chromium "+browser.version();
    const captures={baseline:[],candidate:[]};
    for(const [role,source] of Object.entries(sources)){
      stage=role+" bundle";
      const built=await bundle(source,sources.candidate,three);
      report.sources[role]=built.identity;
      check(built.identity.threeSha256===report.sources.baseline.threeSha256,"Three.js input bytes changed.");
      for(const view of angles){
        stage=role+" "+view;
        captures[role].push(...await capture(browser,source,built,role,view,job));
      }
    }
    stage="pairing";
    report.frames=pairFrames(captures.baseline,captures.candidate);
    const controls=json(job.controls);
    report.controls={path:"controls.json",sha256:hash(controls)};
    await save(join(out,report.controls.path),controls);
    check(controlsMatch(report.frames),"Pose, camera, lighting or authority differs. Review controls.json.");
    stage="identity verification";
    for(const [role,source] of Object.entries(sources))Object.assign(report.sources[role],source.verify());
    check(harnessSha256===harnessIdentity(sources.candidate),"Comparison harness changed.");
    check(await privateJob(out)===out,"Output directory changed.");
    for(const {path,sha256} of [report.controls,report.tape,...captures.baseline,...captures.candidate]){
      check(hash(await limited(join(out,path),16*1024*1024,true))===sha256,"Saved evidence changed.");
    }
    stage="browser shutdown";
    await browser.close();browser=null;
    report.complete=true;
  }catch(error){
    failure=error;
    report.failedAt=stage;
  }finally{
    await browser?.close().catch(()=>{});
    report.completedAt=now();
    await privateJob(out);
    await save(join(out,"comparison.json"),JSON.stringify(report,null,2)+"\n");
  }
  if(failure)throw failure;
  return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const report=await compareArenas(comparisonOptions(process.argv.slice(2)));
    console.log(json({revision:report.revision,pairs:report.frames.length,complete:report.complete}).trim());
  }catch(error){
    console.error(String(error?.message??error).split("\n")[0].slice(0,240));
    process.exitCode=1;
  }
}
