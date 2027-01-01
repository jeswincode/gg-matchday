import { expect, test } from "@playwright/test";
import process from "node:process";
import { foundingCommunityId } from "../../shared/foundingCommunity.js";
import { COMMUNITY_WORLD_RELEASE_AT, communityWorldReleaseStatus } from "../../shared/communityWorldRelease.js";

test("Local Riverfront review", async ({ page, baseURL, isMobile }) => {
  expect(baseURL).toBe("http://127.0.0.1:4173");
  if (!isMobile) await page.setViewportSize({width:1280,height:720});
  // Simulate only the gift clock. World access, data and SSE still use the
  // isolated API and its test-only reviewer list.
  await page.route("**/api/community-world/status", (route) =>
    route.fulfill({ json: communityWorldReleaseStatus(COMMUNITY_WORLD_RELEASE_AT) }),
  );
  await page.goto("/?community="+foundingCommunityId+"&tab=home&e2eRole=editor&e2ePlayerId=65a000000000000000000002");
  await page.getByRole("button", { name: /Open Community World/ }).first().click({timeout:30000});
  const world = page.getByRole("dialog", { name: "Ballers Earth" });
  await expect(world.locator(".be-globe button").first()).toBeVisible({ timeout: 20000 });
  if (process.env.EARTH_REVIEW_SMOKE==="1"){
    await world.locator(".be-atlas footer button").click({timeout:10000});
    await expect(world.locator('[data-surface="Headquarters"]')).toBeVisible({timeout:15000});
    await world.getByRole("button", { name: "Close Ballers Earth" }).click({timeout:5000});
    return;
  }
  console.log("Riverfront is ready. Close the browser window to stop both local servers.");
  await page.waitForEvent("close",{timeout:0});
});
