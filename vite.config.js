// vite.config.js
import { defineConfig } from "vite";
import {pwaBuild} from "./tools/pwa-build.mjs";

export default defineConfig({
  plugins:[pwaBuild()],
  build: {
    rolldownOptions: {
      input: ["index.html", "exhibition.html", "render-lab.html", "gpu-arena.html"],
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
