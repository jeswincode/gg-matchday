import { test, expect } from "@playwright/test";

test("Ballers mobile connects the feed, match views, player tools, recorder and permanent Clubs tab", async ({ page, request }, info) => {
  test.skip(info.project.name !== "chromium-mobile");
  test.setTimeout(90_000);
  const identity = await request.patch("http://127.0.0.1:5000/api/communities/me", {
    headers: { "X-E2E-Test-Token": "gg-matchday-e2e-only-secret", "X-E2E-Test-Role": "editor",
      "X-E2E-Test-Player-Id": "65a000000000000000000001" },
    data: { username: "mobile_recorder_test" },
  });
  expect(identity.ok()).toBe(true);
  await page.setViewportSize({ width: 320, height: 700 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const videoRequests = [];
  page.on("request", request => {
    if (request.resourceType() === "media" || new URL(request.url()).pathname === "/ggmatchdaybg.mp4") {
      videoRequests.push(request.url());
    }
  });
  await page.goto("/?e2eRole=editor&tab=home");
  await page.getByRole("button", { name: "PRESS TO CONTINUE" }).click();
  const dock = page.getByRole("navigation", { name: "Matchday tabs" });
  await expect(dock.getByRole("button")).toHaveText(["Home", "Record", "Rankings", "Matches", "Players", "Clubs"]);
  const box = await dock.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  await expect(page.getByRole("heading", { name: "Recent matches" })).toBeVisible();
  await page.locator(".ballers-score-card").first().click();
  const match = page.getByRole("dialog");
  await expect(match.locator(".gg-match-score > b")).toBeVisible();
  await match.getByRole("button", { name: "Stats", exact: true }).click();
  await expect(match.getByRole("heading", { name: "Player performances" })).toBeVisible();
  await match.getByRole("button", { name: "Lineups", exact: true }).click();
  await expect(match.getByRole("region", { name: "Recorded lineups" })).toBeVisible();
  await match.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("button", { name: "Open calendar" }).click();
  await expect(page.locator(".calendar-grid")).toBeVisible();
  await dock.getByRole("button", { name: "Players", exact: true }).click();
  await expect(page.getByRole("region", { name: "Starting XI" })).toBeVisible();
  const pitch = page.getByRole("group", { name: "4-3-3 football formation" });
  await expect(pitch.locator(".gg-lineup-empty .gg-lineup-position").first()).toHaveCSS("border-radius", "50%");
  await page.getByRole("button", { name: "Directory", exact: true }).click();
  await page.getByRole("searchbox", { name: "Search players" }).fill("E2E Player One");
  await page.locator(".player-profile-row").filter({ hasText: "E2E Player One" }).click();
  await expect(page.getByRole("heading", { name: "How good is E2E Player One?" })).toBeVisible();
  await dock.getByRole("button", { name: "Rankings", exact: true }).click();
  const rankings = page.getByRole("region", { name: "Player rankings" });
  await expect(rankings).toBeVisible();
  await page.getByText("All ranking statistics", { exact: true }).click();
  await expect(page.getByRole("table", { name: "Player ranking statistics" })).toBeVisible();
  await rankings.getByRole("button", { name: /E2E Player One/ }).click();
  await expect(page.getByRole("heading", { name: "How good is E2E Player One?" })).toBeVisible();
  await dock.getByRole("button", { name: "Record", exact: true }).click();
  await page.getByRole("textbox", { name: "Match name" }).fill("Mobile recorder test");
  await page.getByRole("button", { name: "Continue to players" }).click();
  await page.getByRole("button", { name: "E2E Player One Side 1", exact: true }).click();
  await page.getByRole("button", { name: /^(E2E|Updated) Player Two Side 2$/ }).click();
  await page.getByRole("button", { name: "Review match" }).click();
  await expect(page.getByText("Mobile recorder test", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Save Match", exact: true }).click();
  await expect(page.getByText("Match recorded.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue to players" })).toBeVisible();
  const kick = page.locator(".ballers-kick-transition");
  await Promise.all([
    kick.waitFor({ state: "visible" }),
    dock.getByRole("button", { name: "Clubs", exact: true }).click(),
  ]);
  await expect(page.getByRole("heading", { name: "Club Hub", exact: true })).toBeVisible();
  const clubDock = page.getByRole("navigation", { name: "Clubs navigation" });
  await expect(clubDock.getByRole("button", { name: "Market", exact: true })).toBeVisible();
  await clubDock.getByRole("button", { name: "More" }).click();
  await expect(clubDock.getByRole("button", { name: "Betting", exact: true })).toBeVisible();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "← Matchday" }).click();
  await expect(dock.getByRole("button", { name: "Clubs", exact: true })).toBeVisible();
  await expect(kick).toHaveCount(0);
  expect(videoRequests).toEqual([]);
});
