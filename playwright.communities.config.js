import process from "node:process";
import { defineConfig } from "@playwright/test";
import matchday from "./playwright.config.js";

export default defineConfig({
  ...matchday,
  use: {
    ...matchday.use,
    ...(process.env.EARTH_CHROMIUM
      ? {
          launchOptions: {
            executablePath: process.env.EARTH_CHROMIUM,
            args: [
              "--disable-background-networking",
              "--host-resolver-rules=MAP * ~NOTFOUND,EXCLUDE localhost,EXCLUDE 127.0.0.1",
            ],
          },
        }
      : {}),
  },
  testDir: "./tests/communities-browser",
  fullyParallel: false,
  webServer: matchday.webServer.map((server, index) => ({
    ...server,
    reuseExistingServer: false,
    env: {
      ...server.env,
      ...(index === 0
        ? {
            V42_COMMUNITIES: "true",
            BALLERS_EARTH_REVIEWERS:
              "e2e-test:editor:65a000000000000000000002,e2e-test:viewer:65a000000000000000000003,e2e-test:viewer:65a000000000000000000700,e2e-test:viewer:65a000000000000000000701",
          }
        : { VITE_V42_COMMUNITIES: "true" }),
    },
  })),
});
