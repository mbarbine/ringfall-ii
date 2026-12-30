// vite.config.js
import { defineConfig } from "vite";
import {execFileSync} from "node:child_process";
import {realpathSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {pwaBuild} from "./tools/pwa-build.mjs";
import {assertGraphicsIsolation} from "./tools/renaissance/graphics-entry.mjs";

// Compile the same viewer used by the offline server. Only the browser
// entry graph is bundled. No lab directory, jobs or local files are copied.
const motionLab = {
  name: "frwf-motion-lab",
  apply: "build",
  transformIndexHtml: {
    order: "pre",
    handler(html, {path}) {
      if (path !== "/tools/dockyard/index.html") return;
      return html.replace(/<script nonce="dockyard" type="importmap">.*?<\/script>/,
        `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src blob:; connect-src 'self' blob:; form-action 'none'; base-uri 'none'">`);
    },
  },
  generateBundle: {
    order: "post",
    handler(_, bundle) {
      const file = "tools/dockyard/index.html";
      const page = bundle[file];
      if (!page || page.source.includes("/node_modules/")) throw Error("Invalid Motion Lab build");
      this.emitFile({type:"asset",fileName:"motion-lab.html",source:page.source});
      delete bundle[file];
    },
  },
};

// An unpacked archive inside another repository must never inherit that
// repository's revision. Unpinned builds can still inspect an existing take.
function labRevision(){
  try{
    const cwd=realpathSync(fileURLToPath(new URL(".",import.meta.url)));
    const git=(...args)=>execFileSync("git",args,{cwd,encoding:"utf8",stdio:["ignore","pipe","ignore"]}).trim();
    if(realpathSync(git("rev-parse","--show-toplevel"))!==cwd||
       git("status","--porcelain","--untracked-files=all","--","src","public","tools/dockyard",
         "vite.config.js","package.json","package-lock.json","render-lab.html","gpu-arena.html"))return "";
    const revision=git("rev-parse","HEAD");
    return /^[a-f0-9]{40}$/.test(revision)?revision:"";
  }catch{return "";}
}
export default defineConfig({
  define:{__FRWF_LAB_REVISION__:JSON.stringify(labRevision())},
  plugins:[motionLab,{
    name:"frwf-graphics-isolation",
    apply:"build",
    generateBundle:{order:"post",handler(_,bundle){assertGraphicsIsolation(bundle);}},
  },pwaBuild()],
  build: {
    rolldownOptions: {
      input: ["index.html", "exhibition.html", "render-lab.html", "gpu-arena.html", "tools/dockyard/index.html"],
      output: {
        // Keep Three's shared math and asset readers cacheable across
        // updates to the ring, wardrobe and combat animation code.
        codeSplitting: {
          groups: [
            // Rolldown groups also capture transitive dependencies. Reserve
            // the shared math first so native effects cannot absorb it and
            // pull the WebGPU renderer into the ordinary desk's preload.
            { name: "three-core", priority: 20, test: /node_modules[/\\]three[/\\]build[/\\]three\.core/ },
            // The native-only lens depends on WebGPU. Keep it out of the
            // loader and geometry chunk shared with the regular match desk.
            { name: "three-film", priority: 10, test: /node_modules[/\\]three[/\\]examples[/\\]jsm[/\\](tsl[/\\]|utils[/\\]Reprojection\.js|math[/\\]Halton\.js)/ },
            { name: "three-addons", test: /node_modules[/\\]three[/\\]examples[/\\]jsm/ },
          ],
        },
      },
    },
  },
});
