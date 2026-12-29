// vite.config.js
import { defineConfig } from "vite";
import {pwaBuild} from "./tools/pwa-build.mjs";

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

export default defineConfig({
  plugins:[motionLab,pwaBuild()],
  build: {
    rolldownOptions: {
      input: ["index.html", "exhibition.html", "render-lab.html", "gpu-arena.html", "tools/dockyard/index.html"],
      output: {
        // Keep Three's shared math and asset readers cacheable across
        // updates to the ring, wardrobe and combat animation code.
        codeSplitting: {
          groups: [
            { name: "three-core", test: /node_modules[/\\]three[/\\]build[/\\]three\.core/ },
            { name: "three-addons", test: /node_modules[/\\]three[/\\]examples[/\\]jsm/ },
          ],
        },
      },
    },
  },
});
