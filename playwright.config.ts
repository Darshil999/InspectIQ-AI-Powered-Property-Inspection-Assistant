import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  use: { baseURL: "http://127.0.0.1:3100", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 3100",
    url: "http://127.0.0.1:3100",
    env: {
      INSPECTIQ_DATA_DIR: "tmp/e2e-data",
      GEMINI_API_KEY: "",
      GEMINI_MODEL: "gemini-3.5-flash-lite",
    },
    reuseExistingServer: false,
    timeout: 120000,
  },
});
