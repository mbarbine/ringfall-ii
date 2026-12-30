// Audit final chunk membership. A shared chunk can acquire new dependencies
// without changing its name, even when the source imports are all dynamic.
import {entryAssets} from "../release-evidence.mjs";

const native=/(?:^|\/)three\/(?:build\/three\.(?:webgpu|nodes|tsl)\b|examples\/jsm\/(?:tsl\/|utils\/Reprojection\.js|math\/Halton\.js)|src\/(?:nodes|renderers\/webgpu)\/)|(?:^|\/)src\/gpu-arena-(?:film|nodes)\.js/;
const experimental=/(?:^|\/)src\/(?:gpu-arena|render-lab)(?:-|\.)/;
const renderer=/(?:^|\/)three\/build\/three\.webgpu\b/;

function reachable(bundle,page,followLazy){
  const document=bundle[page]?.source;
  if(!document)throw Error("Missing graphics entry "+page);
  const html=typeof document==="string"?document:new TextDecoder().decode(document);
  const pending=entryAssets(html,page).filter(path=>path.endsWith(".js")).map(path=>path.slice(1));
  const seen=new Set(),ids=new Set();
  while(pending.length){
    const file=pending.pop();
    if(seen.has(file))continue;
    seen.add(file);
    const chunk=bundle[file];
    if(chunk?.type!=="chunk"||!chunk.modules)throw Error("Missing emitted graphics dependency "+file);
    for(const id of Object.keys(chunk.modules))ids.add(id.replaceAll("\\","/"));
    pending.push(...chunk.imports);
    if(followLazy)pending.push(...chunk.dynamicImports);
  }
  return [...ids];
}

export function assertGraphicsIsolation(bundle){
  for(const page of ["index.html","exhibition.html","motion-lab.html"]){
    const leaked=reachable(bundle,page,true).find(id=>native.test(id)||experimental.test(id));
    if(leaked)throw Error("Experimental graphics reached "+page+" via "+leaked);
  }
  for(const page of ["gpu-arena.html","render-lab.html"]){
    const eager=reachable(bundle,page,false).find(id=>native.test(id));
    if(eager)throw Error("Native renderer preloaded by "+page+" via "+eager);
    if(!reachable(bundle,page,true).some(id=>renderer.test(id)))
      throw Error("Missing lazy WebGPU renderer for "+page);
  }
}
