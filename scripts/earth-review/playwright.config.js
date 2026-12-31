import { defineConfig } from "@playwright/test";
import { fileURLToPath } from "node:url";
import process from "node:process";
import base from "../../playwright.communities.config.js";

// Local interactive review only. Standard CI suites never discover this runner.
const root = fileURLToPath(new URL("../../", import.meta.url));
export default defineConfig({
  ...base,
  testDir: ".",
  testMatch: "preview.spec.js",
  timeout: 0,
  use: {
    ...base.use,
    headless: process.env.EARTH_REVIEW_SMOKE === "1",
    trace: "off",
  },
  webServer: base.webServer.map((service) => ({ ...service, cwd: root })),
});
