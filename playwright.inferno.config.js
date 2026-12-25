import process from "node:process";
import { defineConfig, devices } from "@playwright/test";

const custom = process.env.INFERNO_TEST_CHROMIUM;
export default defineConfig({
  testDir: "./tests/companion-game-browser",
  fullyParallel: false,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: { baseURL: "http://127.0.0.1:4177", screenshot: "only-on-failure", trace: "retain-on-failure" },
  projects: [{ name: "chromium-mobile", use: { ...devices["Pixel 7"],
    ...(custom ? { launchOptions: { executablePath: custom, args: ["--no-sandbox", "--disable-gpu", "--no-zygote", "--single-process"] } } : {}) } }],
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 4177 --strictPort",
    url: "http://127.0.0.1:4177/tests/companion-game-browser/fixture.html",
    timeout: 60_000,
    reuseExistingServer: false,
    env: { VITE_API_URL: "http://127.0.0.1:4177/api", VITE_E2E_TEST_AUTH_SECRET: "inferno-local-test", VITE_E2E_TEST_ROLE: "viewer" },
  },
});
