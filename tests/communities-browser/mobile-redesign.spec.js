import { test, expect } from "@playwright/test";
import localTestConfig from "../../playwright.config.js";

const localTestToken = localTestConfig.webServer[0].env.E2E_TEST_AUTH_SECRET;
const fixtureId = "651000000000000000000002";
const homeId = "651000000000000000000003";
const awayId = "651000000000000000000004";

test("the mobile match centre keeps calendar dates, fixed odds, rankings and honours reachable", async ({ page, request }, info) => {
  test.skip(info.project.name !== "chromium-mobile");
  test.slow();
  const identity = await request.patch("http://127.0.0.1:5000/api/communities/me", {
    headers: { "X-E2E-Test-Token": localTestToken, "X-E2E-Test-Role": "editor",
      "X-E2E-Test-Player-Id": "65a000000000000000000001" },
    data: { username: "mobile_recorder_test" },
  });
  expect(identity.ok()).toBe(true);
  await page.setViewportSize({ width: 320, height: 700 });
  const videoRequests = [];
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  page.on("request", request => {
    if (request.resourceType() === "media" || new URL(request.url()).pathname === "/ggmatchdaybg.mp4") videoRequests.push(request.url());
  });
  const fixtureDay = new Date(Date.now() + 864e5);
  await page.route(url => url.pathname.endsWith("/clubs/matches"), route => route.fulfill({ json: [{
    _id: fixtureId, clubAId: homeId, clubBId: awayId, status: "accepted",
    fixtureDate: fixtureDay.toISOString().slice(0, 10), scheduledAt: fixtureDay.toISOString(),
    prediction: { clubAPercent: 55, clubBPercent: 45 },
  }] }));
  await page.route(url => url.pathname.endsWith("/clubs"), route => route.fulfill({ json: [
    { _id: homeId, name: "Test Home", logoUrl: "/ballers-mark.png" },
    { _id: awayId, name: "Test Away" },
  ] }));
  await page.route(url => url.pathname.endsWith("/clubs/fixed-odds/" + fixtureId), route => route.fulfill({ json: {
    confirmedLineups: 0, history: [0, 0], playerGroups: [],
    selections: [
      { key: "home", name: "Test Home", market: "result", probability: .5, odds: 1.8 },
      { key: "draw", name: "Draw", market: "result", probability: .2, odds: 4.5 },
      { key: "away", name: "Test Away", market: "result", probability: .3, odds: 3 },
    ],
  } }));

  await page.goto("/?e2eRole=editor&tab=home");
  const dock = page.getByRole("navigation", { name: "Main navigation" });
  await expect(dock).toHaveCount(0);
  const details = page.getByRole("button", { name: "Match details", exact: true });
  await details.scrollIntoViewIfNeeded();
  await expect(details).toBeInViewport();
  await page.getByRole("button", { name: "Match details", exact: true }).click();
  await expect(page.getByRole("region", { name: "Final score" })).toBeVisible();
  await page.getByRole("button", { name: "Stats", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Player performances" })).toBeVisible();
  await page.getByRole("button", { name: "Lineups", exact: true }).click();
  await expect(page.getByRole("region", { name: "Recorded lineups" })).toBeVisible();
  await page.getByRole("button", { name: "← Back", exact: true }).click();
  await expect(page.getByRole("region", { name: "Matchday news" })).toBeVisible();

  await page.getByRole("button", { name: "Calendar", exact: true }).click();
  const quickDates = page.getByRole("group", { name: "Quick calendar dates" });
  await expect(quickDates).toBeVisible();
  await expect(page.locator(".calendar-grid")).toBeHidden();
  await page.locator(".ballers-matte-month").click();
  await expect(page.locator(".calendar-grid")).toBeVisible();
  if (fixtureDay.getUTCMonth() !== new Date().getUTCMonth()) await page.getByRole("button", { name: "Next month" }).click();
  await quickDates.getByRole("button", { name: new RegExp(" " + fixtureDay.getUTCDate() + "$") }).click();
  await page.getByRole("button", { name: /Upcoming fixture Test Home Test Away/ }).click();
  const preview = page.getByRole("dialog", { name: "Fixture preview" });
  await expect(preview.getByText("Draw", { exact: true })).toBeVisible();
  await expect(preview.locator('img[src="/ballers-mark.png"]')).toBeVisible();
  await preview.getByRole("button", { name: "Close dialog" }).click();
  await expect(quickDates.getByRole("button", { name: new RegExp(" " + fixtureDay.getUTCDate() + "$") })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /Upcoming fixture Test Home Test Away/ }).click();
  await preview.getByRole("button", { name: "Open fixed odds" }).click();
  await expect(page.getByLabel("Booked fixture")).toHaveValue(fixtureId);
  await expect(dock.getByRole("button", { name: "Clubs", exact: true })).toHaveAttribute("aria-current", "page");

  await dock.getByRole("button", { name: "Home", exact: true }).click();
  const squad = page.getByRole("region", { name: "Squad", exact: true });
  const rankings = page.getByRole("region", { name: "Rankings & season stats" });
  await expect(rankings.locator(".ballers-rank-list")).toBeVisible();
  const standings = await rankings.locator(".ballers-rank-list").boundingBox();
  expect(standings.y + standings.height).toBeLessThan((await squad.boundingBox()).y);
  const playerViews = squad.getByRole("group", { name: "Players views" });
  await playerViews.getByRole("button", { name: "Starting XI" }).click();
  await expect(page.getByRole("region", { name: "Starting XI" })).toBeVisible();
  await playerViews.getByRole("button", { name: "Roster" }).click();
  await page.getByRole("searchbox", { name: "Search players" }).fill("E2E Player One");
  await page.locator(".player-profile-row").filter({ hasText: "E2E Player One" }).click();
  await expect(page.getByRole("heading", { name: "E2E Player One", level: 2, exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Stats & history", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Recent match activity" })).toBeVisible();
  await page.getByRole("button", { name: /Back to (Players|Match centre)/ }).click();
  await expect(page.getByRole("searchbox", { name: "Search players" })).toHaveValue("E2E Player One");

  await expect(page.getByRole("heading", { name: "Rankings & season stats" })).toBeVisible();
  const categories = page.getByRole("group", { name: "Rankings views" });
  for (const [label, heading] of [["Attack", "Attack rankings"], ["Defense", "Defense rankings"], ["Overall", "Player rankings"]]) {
    await categories.getByRole("button", { name: label, exact: true }).click();
    await expect(page.getByRole("heading", { name: heading, level: 2, exact: true })).toBeVisible();
  }
  await page.getByRole("group", { name: "Rankings views" }).getByRole("button", { name: "Awards" }).click();
  const honours = page.locator(".ballers-squad-awards");
  await expect(honours.getByRole("heading", { name: "Player of the Month", exact: true })).toBeVisible();
  await expect(honours.getByRole("heading", { name: "Player of the Year", exact: true })).toBeVisible();
  await expect(honours.getByRole("heading", { name: "Past winners" })).toBeVisible();
  await honours.getByRole("button", { name: "View all-time records" }).click();
  await expect(honours.getByRole("heading", { name: "Historic seasons" })).toBeVisible();
  await page.getByRole("button", { name: "Clubs", exact: true }).click();
  await expect(page.getByRole("group", { name: "Club sections" }).getByRole("button", { name: "Market", exact: true })).toBeVisible();
  await expect(dock.getByRole("button")).toHaveCount(5);
  expect(videoRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});
