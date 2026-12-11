import { defineConfig } from "@playwright/test";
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
        "--enable-unsafe-swiftshader",
        "--no-sandbox",
      ],
    },
  },
  webServer: {
    command:
      "npm run build && wrangler dev --env local --local --ip 127.0.0.1 --port 4187",
    url: "http://127.0.0.1:4187",
    reuseExistingServer: false,
  },
});
