// playwright.config.js
import { defineConfig } from "@playwright/test";
// UI and rendering checks can use the built client on its own. Use the
// default Worker for every test that depends on rooms or the API.
const staticPreview=process.env.FRWF_STATIC_PREVIEW==="1";
export default defineConfig({
  testDir: "./tests/browser",
  workers: 1,
  timeout: 180_000,
  use: {
    baseURL: "http://127.0.0.1:4187",
    viewport: { width: 960, height: 540 },
    launchOptions: {
      executablePath: process.env.FRWF_CHROMIUM || undefined,
      args: [
        "--use-angle=swiftshader",
        // Headless Linux can keep WebGL on SwiftShader while compositing
        // screenshots in software when the GPU process is memory limited.
        ...(process.env.FRWF_SOFTWARE_COMPOSITOR==="1"
          ? ["--disable-gpu-compositing","--num-raster-threads=2","--disable-dev-shm-usage"] : []),
        "--enable-unsafe-swiftshader",
        "--no-sandbox",
      ],
    },
  },
  webServer: {
    command:staticPreview
      ? "npm run build && vite preview --host 127.0.0.1 --port 4187"
      : "npm run build && wrangler dev --env local --local --ip 127.0.0.1 --port 4187",
    url: "http://127.0.0.1:4187",
    reuseExistingServer: false,
  },
});
