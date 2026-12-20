// playwright.config.js
import { defineConfig } from "@playwright/test";
// Render-only checks can use the exact build without a second Worker runtime
// competing with SwiftShader. Room/API checks keep the default Worker server.
const staticPreview=process.env.FRWF_STATIC_PREVIEW==="1";
export default defineConfig({
  testDir: "./tests/browser",
  workers: 1,
  reporter: [["list"],["json",{outputFile:"test-results/browser-report.json"}]],
  timeout: 180_000,
  use: {
    baseURL: "http://127.0.0.1:4187",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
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
    command: staticPreview
      ? "npm run build && vite preview --host 127.0.0.1 --port 4187"
      : "npm run build && wrangler dev --env local --local --ip 127.0.0.1 --port 4187 --inspector-port 0",
    url: "http://127.0.0.1:4187",
    reuseExistingServer: false,
  },
});
