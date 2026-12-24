// playwright.config.js
import { defineConfig } from "@playwright/test";
import {fileURLToPath} from "node:url";
import {browserArtifactPaths} from "./tools/qualification-browser-artifacts.mjs";
const browserArtifacts=browserArtifactPaths(fileURLToPath(new URL(".",import.meta.url)),process.env.FRWF_QUALIFICATION_BROWSER_DIR);
// Render-only checks can use the exact build without a second Worker runtime
// competing with SwiftShader. Room/API checks keep the default Worker server.
const staticPreview=process.env.FRWF_STATIC_PREVIEW==="1";
// SwiftShader can skip entire contact windows on Apple Silicon.
const metal=process.platform==="darwin" && process.arch==="arm64" &&
  process.env.FRWF_SOFTWARE_COMPOSITOR!=="1" && process.env.FRWF_SWIFTSHADER!=="1";
export default defineConfig({
  testDir: "./tests/browser",
  workers: 1,
  outputDir: browserArtifacts.outputDir,
  reporter: [["list"],["json",{outputFile:browserArtifacts.reportFile}]],
  timeout: 180_000,
  use: {
    baseURL: "http://127.0.0.1:4187",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    viewport: { width: 960, height: 540 },
    launchOptions: {
      executablePath: process.env.FRWF_CHROMIUM || undefined,
      args: [
        ...(metal ? ["--enable-gpu","--use-angle=metal"]
          : ["--use-angle=swiftshader","--enable-unsafe-swiftshader"]),
        // Headless Linux can keep WebGL on SwiftShader while compositing
        // screenshots in software when the GPU process is memory limited.
        ...(process.env.FRWF_SOFTWARE_COMPOSITOR==="1"
          ? ["--disable-gpu-compositing","--num-raster-threads=2","--disable-dev-shm-usage"] : []),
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
